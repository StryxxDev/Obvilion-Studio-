const router = require('express').Router();
const pool = require('../db');
const { requireRole } = require('../middleware/auth');

const ROLES = ['user', 'developer', 'moderator', 'admin'];
const adminOnly = requireRole('admin');

router.use(requireRole('admin', 'moderator'));

async function audit(userId, action, type, id, meta = {}) {
  await pool.query('INSERT INTO audit_logs (user_id, action, target_type, target_id, meta) VALUES ($1,$2,$3,$4,$5)', [userId, action, type, String(id), meta]);
}

function slugify(s) {
  return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
}

router.get('/stats', adminOnly, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT (SELECT COUNT(*) FROM users)::int AS users,
              (SELECT COUNT(*) FROM users WHERE role = 'developer')::int AS developers,
              (SELECT COUNT(*) FROM games)::int AS games,
              (SELECT COUNT(*) FROM games WHERE status = 'published')::int AS published,
              (SELECT COUNT(*) FROM game_versions)::int AS versions,
              (SELECT COALESCE(SUM(size),0) FROM game_files)::bigint AS storage_bytes,
              (SELECT COALESCE(SUM(play_count),0) FROM games)::int AS plays,
              (SELECT COUNT(*) FROM game_reports WHERE status = 'open')::int AS open_reports,
              (SELECT COUNT(*) FROM game_reviews)::int AS reviews`
    );
    res.json({ ...rows[0], storage_bytes: Number(rows[0].storage_bytes) });
  } catch (err) {
    next(err);
  }
});

router.get('/games', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT g.id, g.slug, g.name, g.status, g.featured, g.play_count, g.suspended_reason, u.username AS owner
       FROM games g JOIN users u ON u.id = g.owner_id ORDER BY g.updated_at DESC LIMIT 200`
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

router.post('/games/:id/featured', adminOnly, async (req, res, next) => {
  try {
    const featured = req.body.featured === true;
    const { rowCount } = await pool.query('UPDATE games SET featured = $1 WHERE id = $2', [featured, req.params.id]).catch(() => ({ rowCount: 0 }));
    if (!rowCount) return res.status(404).json({ error: 'Jogo não encontrado.' });
    await audit(req.user.id, featured ? 'game.feature' : 'game.unfeature', 'game', req.params.id);
    res.json({ featured });
  } catch (err) {
    next(err);
  }
});

router.post('/games/:id/suspend', async (req, res, next) => {
  try {
    const reason = String(req.body.reason || '').trim().slice(0, 500);
    if (reason.length < 3) return res.status(400).json({ error: 'Informe o motivo da suspensão.' });
    const { rowCount } = await pool.query("UPDATE games SET status = 'suspended', suspended_reason = $1, updated_at = now() WHERE id = $2", [reason, req.params.id]).catch(() => ({ rowCount: 0 }));
    if (!rowCount) return res.status(404).json({ error: 'Jogo não encontrado.' });
    await audit(req.user.id, 'game.suspend', 'game', req.params.id, { reason });
    res.json({ status: 'suspended' });
  } catch (err) {
    next(err);
  }
});

router.post('/games/:id/unsuspend', async (req, res, next) => {
  try {
    const { rowCount } = await pool.query("UPDATE games SET status = 'unpublished', suspended_reason = NULL, updated_at = now() WHERE id = $1 AND status = 'suspended'", [req.params.id]).catch(() => ({ rowCount: 0 }));
    if (!rowCount) return res.status(404).json({ error: 'Jogo suspenso não encontrado.' });
    await audit(req.user.id, 'game.unsuspend', 'game', req.params.id);
    res.json({ status: 'unpublished' });
  } catch (err) {
    next(err);
  }
});

router.get('/users', adminOnly, async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim().slice(0, 60);
    const params = [];
    let where = '';
    if (q) {
      params.push(`%${q.replace(/[%_\\]/g, '\\$&')}%`);
      where = 'WHERE username ILIKE $1 OR email ILIKE $1';
    }
    const { rows } = await pool.query(`SELECT id, username, email, role, verified, created_at FROM users ${where} ORDER BY created_at DESC LIMIT 50`, params);
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

router.post('/users/:id/role', adminOnly, async (req, res, next) => {
  try {
    const role = String(req.body.role || '');
    if (!ROLES.includes(role)) return res.status(400).json({ error: 'Papel inválido.' });
    if (req.params.id === req.user.id) return res.status(400).json({ error: 'Você não pode alterar o próprio papel.' });
    const { rowCount } = await pool.query('UPDATE users SET role = $1 WHERE id = $2', [role, req.params.id]).catch(() => ({ rowCount: 0 }));
    if (!rowCount) return res.status(404).json({ error: 'Usuário não encontrado.' });
    await audit(req.user.id, 'user.role', 'user', req.params.id, { role });
    res.json({ role });
  } catch (err) {
    next(err);
  }
});

// Concede ou remove o selo na mão (ex.: tráfego falso). Remover trava o selo: não volta sozinho pelas visitas.
router.post('/users/:id/verified', adminOnly, async (req, res, next) => {
  try {
    const verified = req.body.verified === true;
    const { rowCount } = await pool.query(
      verified
        ? 'UPDATE users SET verified = true, verified_at = now(), verified_locked = false WHERE id = $1'
        : 'UPDATE users SET verified = false, verified_locked = true WHERE id = $1',
      [req.params.id]
    ).catch(() => ({ rowCount: 0 }));
    if (!rowCount) return res.status(404).json({ error: 'Usuário não encontrado.' });
    await audit(req.user.id, verified ? 'user.verify' : 'user.unverify', 'user', req.params.id);
    res.json({ verified });
  } catch (err) {
    next(err);
  }
});

router.post('/categories', adminOnly, async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    const slug = slugify(name);
    if (name.length < 2 || name.length > 40 || !slug) return res.status(400).json({ error: 'Nome de categoria inválido.' });
    const { rows } = await pool.query('INSERT INTO categories (name, slug) VALUES ($1,$2) RETURNING id, name, slug', [name, slug]);
    await audit(req.user.id, 'category.create', 'category', rows[0].id, { name });
    res.status(201).json(rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Essa categoria já existe.' });
    next(err);
  }
});

router.get('/reports', async (req, res, next) => {
  try {
    const status = ['open', 'resolved', 'dismissed'].includes(req.query.status) ? req.query.status : 'open';
    const { rows } = await pool.query(
      `SELECT r.id, r.reason, r.details, r.status, r.created_at, g.id AS game_id, g.slug, g.name AS game_name, g.status AS game_status, u.username AS reporter
       FROM game_reports r JOIN games g ON g.id = r.game_id JOIN users u ON u.id = r.user_id
       WHERE r.status = $1 ORDER BY r.created_at DESC LIMIT 100`,
      [status]
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

router.post('/reports/:id/close', async (req, res, next) => {
  try {
    const status = req.body.status === 'dismissed' ? 'dismissed' : 'resolved';
    const { rowCount } = await pool.query(
      "UPDATE game_reports SET status = $1, resolved_by = $2, resolved_at = now() WHERE id = $3 AND status = 'open'",
      [status, req.user.id, Number(req.params.id) || 0]
    );
    if (!rowCount) return res.status(404).json({ error: 'Denúncia não encontrada.' });
    await audit(req.user.id, 'report.' + status, 'report', req.params.id);
    res.json({ status });
  } catch (err) {
    next(err);
  }
});

router.get('/audit', adminOnly, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT a.id, a.action, a.target_type, a.target_id, a.meta, a.created_at, u.username
       FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id ORDER BY a.id DESC LIMIT 100`
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
