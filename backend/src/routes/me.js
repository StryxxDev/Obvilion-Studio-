const router = require('express').Router();
const crypto = require('crypto');
const multer = require('multer');
const rateLimit = require('express-rate-limit');
const storage = require('../services/storage');
const pool = require('../db');
const db = require('../suparest');
const { requireAuth } = require('../middleware/auth');
const ratings = require('../services/ratings');
const achievements = require('../services/achievements');
const missions = require('../services/missions');

const LIST = `SELECT g.id, g.slug, g.name, g.description, v.version, g.cover_url, g.banner_url, g.featured,
  g.play_count, g.published_at, c.name AS category, c.slug AS category_slug,
  ${ratings.COLUMNS}
  FROM games g JOIN game_versions v ON v.id = g.current_version_id
  LEFT JOIN categories c ON c.id = g.category_id`;

router.use(requireAuth);

router.get('/favorites', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `${LIST} JOIN favorites f ON f.game_id = g.id WHERE f.user_id = $1 AND g.status = 'published' ORDER BY f.created_at DESC LIMIT 100`,
      [req.user.id]
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

router.put('/favorites/:slug', async (req, res, next) => {
  try {
    const g = await pool.query("SELECT id FROM games WHERE slug = $1 AND status = 'published'", [req.params.slug]);
    if (!g.rowCount) return res.status(404).json({ error: 'Jogo não encontrado.' });
    await pool.query('INSERT INTO favorites (user_id, game_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [req.user.id, g.rows[0].id]);
    res.json({ favorited: true });
  } catch (err) {
    next(err);
  }
});

router.delete('/favorites/:slug', async (req, res, next) => {
  try {
    await pool.query('DELETE FROM favorites WHERE user_id = $1 AND game_id = (SELECT id FROM games WHERE slug = $2)', [req.user.id, req.params.slug]);
    res.json({ favorited: false });
  } catch (err) {
    next(err);
  }
});

router.get('/history', async (req, res, next) => {
  try {
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 30, 1), 100);
    const { rows } = await pool.query(
      `${LIST} JOIN play_history h ON h.game_id = g.id WHERE h.user_id = $1 AND g.status = 'published' ORDER BY h.last_played_at DESC LIMIT $2`,
      [req.user.id, limit]
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

router.get('/achievements', async (req, res, next) => {
  try {
    res.json(await achievements.compute(pool, req.user.id));
  } catch (err) {
    next(err);
  }
});

router.get('/missions', async (req, res, next) => {
  try {
    const list = await missions.list(pool, req.user.id);
    const daily = await missions.listDaily(pool, req.user.id);
    const { rows } = await pool.query('SELECT coins FROM users WHERE id = $1', [req.user.id]);
    res.json({ coins: rows[0] ? rows[0].coins : 0, missions: list, daily: daily.missions, daily_resets_at: daily.resets_at });
  } catch (err) {
    next(err);
  }
});

router.post('/missions/:id/claim', async (req, res, next) => {
  try {
    const result = await missions.claim(pool, req.user.id, req.params.id);
    res.json(result);
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    next(err);
  }
});

router.get('/coins', async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT coins FROM users WHERE id = $1', [req.user.id]);
    res.json({ coins: rows[0] ? rows[0].coins : 0 });
  } catch (err) {
    next(err);
  }
});

// ---------- perfil: foto e nome de usuário ----------
const avatarUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024, files: 1 } });
const IMAGE_TYPES = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };
const USERNAME = /^[a-zA-Z0-9_]{3,24}$/;
const profileLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false, message: { error: 'Muitas alterações de perfil. Tente de novo mais tarde.' } });
const nameLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 5, standardHeaders: true, legacyHeaders: false, message: { error: 'Você mudou o nome muitas vezes. Tente de novo mais tarde.' } });

// Confere o conteúdo do arquivo (não confia na extensão nem no tipo enviado).
function sniffImage(buf) {
  if (buf.length < 12) return null;
  if (buf[0] === 0x89 && buf.toString('ascii', 1, 4) === 'PNG') return 'png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return null;
}

router.post('/avatar', profileLimiter, avatarUpload.single('image'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Envie a imagem no campo "image".' });
    const ext = sniffImage(req.file.buffer);
    if (!ext) return res.status(400).json({ error: 'Use uma imagem PNG, JPG ou WEBP.' });
    const hash = crypto.createHash('sha256').update(req.file.buffer).digest('hex').slice(0, 16);
    const file = `avatar-${hash}.${ext}`;
    const url = `/media/avatar/${req.user.id}/${file}`;
    await storage.put(`avatars/${req.user.id}/${file}`, req.file.buffer, IMAGE_TYPES[ext]);
    const previous = req.user.avatar_url;
    await db.updateUser(req.user.id, { avatar_url: url });
    if (previous && previous !== url && previous.startsWith(`/media/avatar/${req.user.id}/`)) {
      await storage.remove(previous.replace('/media/avatar/', 'avatars/')).catch(() => {});
    }
    res.json({ avatar_url: url });
  } catch (err) {
    next(err);
  }
});

router.delete('/avatar', profileLimiter, async (req, res, next) => {
  try {
    const previous = req.user.avatar_url;
    await db.updateUser(req.user.id, { avatar_url: null });
    if (previous && previous.startsWith(`/media/avatar/${req.user.id}/`)) {
      await storage.remove(previous.replace('/media/avatar/', 'avatars/')).catch(() => {});
    }
    res.json({ avatar_url: null });
  } catch (err) {
    next(err);
  }
});

router.patch('/profile', nameLimiter, async (req, res, next) => {
  try {
    const username = String(req.body.username || '').trim();
    if (!USERNAME.test(username)) return res.status(400).json({ error: 'Nome de usuário: 3 a 24 caracteres, só letras, números e _.' });
    if (username === req.user.username) return res.json({ username });
    const existing = await db.getUsers({ username: username });
    if (existing[0] && existing[0].id !== req.user.id) {
      return res.status(409).json({ error: 'Esse nome de usuário já está em uso.' });
    }
    await db.updateUser(req.user.id, { username });
    res.json({ username });
  } catch (err) {
    if (err.status === 409) return res.status(409).json({ error: 'Esse nome de usuário já está em uso.' });
    next(err);
  }
});

module.exports = router;
