const router = require('express').Router();
const pool = require('../db');
const cfg = require('../config');
const rateLimit = require('express-rate-limit');
const ratings = require('../services/ratings');
const verification = require('../services/verification');

const playLimiter = rateLimit({ windowMs: 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false });
const visitLimiter = rateLimit({ windowMs: 60 * 1000, limit: 60, standardHeaders: true, legacyHeaders: false });
const pingLimiter = rateLimit({ windowMs: 60 * 1000, limit: 60, standardHeaders: true, legacyHeaders: false });
const VISITOR = /^[A-Za-z0-9_-]{8,40}$/;

const SORTS = {
  recent: 'g.published_at DESC',
  popular: 'g.play_count DESC, g.published_at DESC',
  name: 'g.name ASC',
  rating: 'rating_avg DESC, rating_count DESC, g.play_count DESC'
};

const BASE = `SELECT g.id, g.slug, g.name, g.description, v.version, g.cover_url, g.banner_url,
  g.featured, g.play_count, g.published_at, c.name AS category, c.slug AS category_slug,
  ${ratings.COLUMNS}
  FROM games g
  JOIN game_versions v ON v.id = g.current_version_id
  LEFT JOIN categories c ON c.id = g.category_id
  WHERE g.status = 'published'`;

router.get('/', async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim().slice(0, 80);
    const category = String(req.query.category || '').trim();
    const sort = SORTS[req.query.sort] ? req.query.sort : 'recent';
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 60, 1), 100);
    const params = [];
    let sql = BASE;

    if (q) {
      params.push(`%${q.replace(/[%_\\]/g, '\\$&')}%`);
      sql += ` AND (g.name ILIKE $${params.length} OR g.description ILIKE $${params.length})`;
    }
    if (category) {
      params.push(category);
      sql += ` AND c.slug = $${params.length}`;
    }
    if (req.query.featured === 'true') sql += ' AND g.featured = true';

    params.push(limit);
    sql += ` ORDER BY ${SORTS[sort]} LIMIT $${params.length}`;

    const { rows } = await pool.query(sql, params);
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

router.get('/:slug', async (req, res, next) => {
  try {
    const { rows } = await pool.query(`${BASE} AND g.slug = $1`, [req.params.slug]);
    if (!rows[0]) return res.status(404).json({ error: 'Jogo não encontrado.' });
    const ver = await pool.query('SELECT id, entry_file FROM game_versions WHERE id = (SELECT current_version_id FROM games WHERE id = $1)', [rows[0].id]);
    const { id, entry_file } = ver.rows[0];
    const fav = req.user ? (await pool.query('SELECT 1 FROM favorites WHERE user_id = $1 AND game_id = $2', [req.user.id, rows[0].id])).rowCount > 0 : null;
    const owner = await pool.query(
      `SELECT u.username, u.verified, u.avatar_url,
              (SELECT COUNT(*)::int FROM user_follows f WHERE f.followed_id = u.id) AS followers,
              (u.id = $2::uuid) AS is_me,
              EXISTS (SELECT 1 FROM user_follows f WHERE f.followed_id = u.id AND f.follower_id = $2::uuid) AS following
         FROM games g JOIN users u ON u.id = g.owner_id WHERE g.id = $1`,
      [rows[0].id, req.user ? req.user.id : null]
    );
    res.json({ ...rows[0], owner: owner.rows[0] || null, favorited: fav, play_url: `${cfg.gameOrigin(rows[0].id)}/v/${id}/${entry_file.split('/').map(encodeURIComponent).join('/')}` });
  } catch (err) {
    next(err);
  }
});

router.post('/:slug/play', playLimiter, async (req, res, next) => {
  try {
    const { rows } = await pool.query("UPDATE games SET play_count = play_count + 1 WHERE slug = $1 AND status = 'published' RETURNING id, owner_id", [req.params.slug]);
    if (!rows[0]) return res.status(404).json({ error: 'Jogo não encontrado.' });
    await pool.query(
      `INSERT INTO game_daily_stats (game_id, day, plays) VALUES ($1, CURRENT_DATE, 1)
       ON CONFLICT (game_id, day) DO UPDATE SET plays = game_daily_stats.plays + 1`,
      [rows[0].id]
    );
    if (req.user) {
      await pool.query(
        `INSERT INTO play_history (user_id, game_id) VALUES ($1,$2)
         ON CONFLICT (user_id, game_id) DO UPDATE SET play_count = play_history.play_count + 1, last_played_at = now()`,
        [req.user.id, rows[0].id]
      );
      // Missões diárias: só vale jogo de outra pessoa (nem o dono nem ajudantes do projeto), e no máximo
      // uma partida por jogo a cada 60 s, para não dar para fabricar partidas recarregando a página.
      if (rows[0].owner_id !== req.user.id) {
        await pool.query(
          `INSERT INTO daily_plays (user_id, game_id, day)
           SELECT $1::uuid, $2::uuid, (now() AT TIME ZONE $3::text)::date
            WHERE NOT EXISTS (SELECT 1 FROM game_helpers h WHERE h.game_id = $2::uuid AND h.user_id = $1::uuid)
           ON CONFLICT (user_id, game_id, day) DO UPDATE SET plays = daily_plays.plays + 1, last_at = now()
             WHERE daily_plays.last_at < now() - interval '60 seconds'`,
          [req.user.id, rows[0].id, cfg.missionsTz]
        );
      }
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Visita à página do jogo (conta uma vez por abertura da página).
// Visitas do próprio dono e dos ajudantes do projeto não contam: senão dava para fabricar o selo de verificado
// recarregando a página. Ao chegar no mínimo (VERIFY_VISITS), o dono ganha o selo na hora.
router.post('/:slug/visit', visitLimiter, async (req, res, next) => {
  try {
    const uid = req.user ? req.user.id : null;
    const { rows } = await pool.query(
      `UPDATE games g SET visit_count = g.visit_count + 1
        WHERE g.slug = $1 AND g.status = 'published'
          AND ($2::uuid IS NULL OR (g.owner_id <> $2::uuid
               AND NOT EXISTS (SELECT 1 FROM game_helpers h WHERE h.game_id = g.id AND h.user_id = $2::uuid)))
        RETURNING g.id, g.owner_id, g.visit_count`,
      [req.params.slug, uid]
    );
    if (!rows[0]) {
      const exists = await pool.query("SELECT 1 FROM games WHERE slug = $1 AND status = 'published'", [req.params.slug]);
      if (!exists.rowCount) return res.status(404).json({ error: 'Jogo não encontrado.' });
      return res.json({ ok: true });
    }
    await pool.query(
      `INSERT INTO game_daily_stats (game_id, day, visits) VALUES ($1, CURRENT_DATE, 1)
       ON CONFLICT (game_id, day) DO UPDATE SET visits = game_daily_stats.visits + 1`,
      [rows[0].id]
    );
    await verification.grantIfEligible(pool, rows[0].owner_id, rows[0].id, rows[0].visit_count)
      .catch((err) => console.error('verificação:', err.message));
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Batimento do player (a cada ~20 s): quem bateu nos últimos 45 s está "jogando agora".
router.post('/:slug/ping', pingLimiter, async (req, res, next) => {
  try {
    const raw = String((req.body && req.body.visitor) || '');
    const visitor = req.user ? 'u:' + req.user.id : VISITOR.test(raw) ? 'a:' + raw : null;
    if (!visitor) return res.status(400).json({ error: 'Visitante inválido.' });
    const g = await pool.query("SELECT id FROM games WHERE slug = $1 AND status = 'published'", [req.params.slug]);
    if (!g.rowCount) return res.status(404).json({ error: 'Jogo não encontrado.' });
    await pool.query(
      `INSERT INTO game_presence (game_id, visitor) VALUES ($1,$2)
       ON CONFLICT (game_id, visitor) DO UPDATE SET last_seen = now()`,
      [g.rows[0].id, visitor]
    );
    if (Math.random() < 0.02) await pool.query("DELETE FROM game_presence WHERE last_seen < now() - interval '1 day'");
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
