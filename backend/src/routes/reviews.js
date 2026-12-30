const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const pool = require('../db');
const { requireAuth } = require('../middleware/auth');

const limiter = (limit, message) => rateLimit({ windowMs: 60 * 1000, limit, standardHeaders: true, legacyHeaders: false, message: { error: message } });
const REASONS = ['inappropriate', 'broken', 'copyright', 'malicious', 'other'];

async function publishedGame(slug) {
  const { rows } = await pool.query("SELECT id FROM games WHERE slug = $1 AND status = 'published'", [slug]);
  return rows[0] ? rows[0].id : null;
}

router.get('/:slug/reviews', async (req, res, next) => {
  try {
    const gameId = await publishedGame(req.params.slug);
    if (!gameId) return res.status(404).json({ error: 'Jogo não encontrado.' });
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 50);
    const offset = Math.max(parseInt(req.query.offset, 10) || 0, 0);
    const summary = await pool.query(
      `SELECT rating, COUNT(*)::int AS n FROM game_reviews WHERE game_id = $1 GROUP BY rating`,
      [gameId]
    );
    const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let total = 0;
    let sum = 0;
    for (const r of summary.rows) {
      distribution[r.rating] = r.n;
      total += r.n;
      sum += r.rating * r.n;
    }
    const SORTS = {
      recent: 'r.updated_at DESC',
      helpful: 'helpful DESC, r.updated_at DESC',
      best: 'r.rating DESC, r.updated_at DESC',
      worst: 'r.rating ASC, r.updated_at DESC'
    };
    const sort = SORTS[req.query.sort] ? req.query.sort : 'recent';
    const stars = [1, 2, 3, 4, 5].includes(parseInt(req.query.stars, 10)) ? parseInt(req.query.stars, 10) : null;
    const me = req.user ? req.user.id : null;
    const params = [gameId, limit + 1, offset, me];
    let filter = '';
    if (stars) {
      params.push(stars);
      filter = ` AND r.rating = $${params.length}`;
    }
    const list = await pool.query(
      `SELECT u.username, u.verified, u.avatar_url, r.rating, r.body, r.created_at, r.updated_at,
              (SELECT COUNT(*)::int FROM review_votes v WHERE v.game_id = r.game_id AND v.review_user_id = r.user_id) AS helpful,
              EXISTS (SELECT 1 FROM review_votes v WHERE v.game_id = r.game_id AND v.review_user_id = r.user_id AND v.voter_id = $4::uuid) AS voted,
              (r.user_id = $4::uuid) AS is_mine
       FROM game_reviews r JOIN users u ON u.id = r.user_id
       WHERE r.game_id = $1 AND r.body <> ''${filter} ORDER BY ${SORTS[sort]} LIMIT $2 OFFSET $3`,
      params
    );
    const hasMore = list.rows.length > limit;
    list.rows = list.rows.slice(0, limit);
    let mine = null;
    if (req.user) {
      const m = await pool.query('SELECT rating, body FROM game_reviews WHERE game_id = $1 AND user_id = $2', [gameId, req.user.id]);
      mine = m.rows[0] || null;
    }
    res.json({ average: total ? Math.round((sum / total) * 10) / 10 : 0, count: total, distribution, reviews: list.rows, has_more: hasMore, mine });
  } catch (err) {
    next(err);
  }
});

router.put('/:slug/reviews', limiter(20, 'Muitas avaliações seguidas.'), requireAuth, async (req, res, next) => {
  try {
    const rating = Number(req.body.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) return res.status(400).json({ error: 'Escolha uma nota de 1 a 5.' });
    const body = String(req.body.body || '').trim();
    if (body.length > 1000) return res.status(400).json({ error: 'O comentário pode ter até 1000 caracteres.' });
    const gameId = await publishedGame(req.params.slug);
    if (!gameId) return res.status(404).json({ error: 'Jogo não encontrado.' });
    const owner = await pool.query('SELECT 1 FROM games WHERE id = $1 AND owner_id = $2', [gameId, req.user.id]);
    if (owner.rowCount) return res.status(403).json({ error: 'Você não pode avaliar o seu próprio jogo.' });
    await pool.query(
      `INSERT INTO game_reviews (game_id, user_id, rating, body) VALUES ($1,$2,$3,$4)
       ON CONFLICT (game_id, user_id) DO UPDATE SET rating = EXCLUDED.rating, body = EXCLUDED.body, updated_at = now()`,
      [gameId, req.user.id, rating, body]
    );
    res.json({ rating, body });
  } catch (err) {
    next(err);
  }
});

// "Útil": uma pessoa marca a avaliação de outra; não vale na própria avaliação.
async function reviewAuthor(slug, username) {
  const { rows } = await pool.query(
    `SELECT r.game_id, r.user_id FROM game_reviews r
       JOIN games g ON g.id = r.game_id AND g.status = 'published'
       JOIN users u ON u.id = r.user_id
      WHERE g.slug = $1 AND lower(u.username) = lower($2)`,
    [slug, String(username || '').slice(0, 40)]
  );
  return rows[0] || null;
}

router.put('/:slug/reviews/:username/helpful', limiter(60, 'Muitos votos seguidos.'), requireAuth, async (req, res, next) => {
  try {
    const r = await reviewAuthor(req.params.slug, req.params.username);
    if (!r) return res.status(404).json({ error: 'Avaliação não encontrada.' });
    if (r.user_id === req.user.id) return res.status(403).json({ error: 'Você não pode votar na sua própria avaliação.' });
    await pool.query('INSERT INTO review_votes (game_id, review_user_id, voter_id) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [r.game_id, r.user_id, req.user.id]);
    const n = await pool.query('SELECT COUNT(*)::int AS n FROM review_votes WHERE game_id = $1 AND review_user_id = $2', [r.game_id, r.user_id]);
    res.json({ voted: true, helpful: n.rows[0].n });
  } catch (err) {
    next(err);
  }
});

router.delete('/:slug/reviews/:username/helpful', limiter(60, 'Muitos votos seguidos.'), requireAuth, async (req, res, next) => {
  try {
    const r = await reviewAuthor(req.params.slug, req.params.username);
    if (!r) return res.status(404).json({ error: 'Avaliação não encontrada.' });
    await pool.query('DELETE FROM review_votes WHERE game_id = $1 AND review_user_id = $2 AND voter_id = $3', [r.game_id, r.user_id, req.user.id]);
    const n = await pool.query('SELECT COUNT(*)::int AS n FROM review_votes WHERE game_id = $1 AND review_user_id = $2', [r.game_id, r.user_id]);
    res.json({ voted: false, helpful: n.rows[0].n });
  } catch (err) {
    next(err);
  }
});

router.delete('/:slug/reviews', requireAuth, async (req, res, next) => {
  try {
    await pool.query('DELETE FROM game_reviews WHERE user_id = $1 AND game_id = (SELECT id FROM games WHERE slug = $2)', [req.user.id, req.params.slug]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post('/:slug/report', limiter(5, 'Muitas denúncias seguidas.'), requireAuth, async (req, res, next) => {
  try {
    const reason = String(req.body.reason || '');
    if (!REASONS.includes(reason)) return res.status(400).json({ error: 'Escolha um motivo para a denúncia.' });
    const details = String(req.body.details || '').trim().slice(0, 1000);
    const gameId = await publishedGame(req.params.slug);
    if (!gameId) return res.status(404).json({ error: 'Jogo não encontrado.' });
    const done = await pool.query(
      `INSERT INTO game_reports (game_id, user_id, reason, details) VALUES ($1,$2,$3,$4)
       ON CONFLICT (game_id, user_id) WHERE status = 'open' DO NOTHING`,
      [gameId, req.user.id, reason, details]
    );
    if (!done.rowCount) return res.status(409).json({ error: 'Você já denunciou este jogo. A moderação vai analisar.' });
    res.status(201).json({ ok: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
