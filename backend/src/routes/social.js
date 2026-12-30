const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const pool = require('../db');
const ratings = require('../services/ratings');
const { requireAuth } = require('../middleware/auth');

const limiter = (limit, message) => rateLimit({ windowMs: 60 * 1000, limit, standardHeaders: true, legacyHeaders: false, message: { error: message } });
const followLimiter = limiter(30, 'Muitas ações seguidas. Espere um instante.');

async function findUser(username) {
  const v = String(username || '').trim().replace(/^@/, '').slice(0, 40);
  if (!v) return null;
  const { rows } = await pool.query('SELECT id, username, verified, avatar_url FROM users WHERE lower(username) = lower($1)', [v]);
  return rows[0] || null;
}

// Perfil público (estilo Instagram): contagens + jogos. Não exige login.
router.get('/profile/:username', async (req, res, next) => {
  try {
    const target = await findUser(req.params.username);
    if (!target) return res.status(404).json({ error: 'Usuário não encontrado.' });

    const [followers, following, gamesCount, games] = await Promise.all([
      pool.query('SELECT COUNT(*)::int AS n FROM user_follows WHERE followed_id = $1', [target.id]),
      pool.query('SELECT COUNT(*)::int AS n FROM user_follows WHERE follower_id = $1', [target.id]),
      pool.query("SELECT COUNT(*)::int AS n FROM games WHERE owner_id = $1 AND status = 'published'", [target.id]),
      pool.query(
        `SELECT g.id, g.slug, g.name, g.description, v.version, g.cover_url, g.banner_url, g.featured,
                g.play_count, g.published_at, g.updated_at, c.name AS category, c.slug AS category_slug,
                ${ratings.COLUMNS}
           FROM games g
           JOIN game_versions v ON v.id = g.current_version_id
           LEFT JOIN categories c ON c.id = g.category_id
          WHERE g.owner_id = $1 AND g.status = 'published'
          ORDER BY g.published_at DESC LIMIT 60`,
        [target.id]
      )
    ]);

    let isFollowing = false;
    let isMe = false;
    if (req.user) {
      isMe = req.user.id === target.id;
      if (!isMe) {
        const f = await pool.query(
          'SELECT 1 FROM user_follows WHERE follower_id = $1 AND followed_id = $2',
          [req.user.id, target.id]
        );
        isFollowing = f.rowCount > 0;
      }
    }

    res.json({
      username: target.username,
      verified: target.verified,
      avatar_url: target.avatar_url || null,
      followers: followers.rows[0].n,
      following: following.rows[0].n,
      games_count: gamesCount.rows[0].n,
      following_you: isFollowing,
      is_me: isMe,
      games: games.rows
    });
  } catch (err) {
    next(err);
  }
});

router.use(requireAuth);

// ---------- seguir ----------
router.get('/following', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT u.username, u.verified, u.avatar_url, f.created_at AS since,
              (SELECT COUNT(*)::int FROM games g WHERE g.owner_id = u.id AND g.status = 'published') AS games
         FROM user_follows f JOIN users u ON u.id = f.followed_id
        WHERE f.follower_id = $1 ORDER BY f.created_at DESC LIMIT 200`,
      [req.user.id]
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

router.put('/follow/:username', followLimiter, async (req, res, next) => {
  try {
    const target = await findUser(req.params.username);
    if (!target) return res.status(404).json({ error: 'Usuário não encontrado.' });
    if (target.id === req.user.id) return res.status(400).json({ error: 'Você não pode seguir a si mesmo.' });
    const blocked = await pool.query(
      'SELECT 1 FROM user_blocks WHERE (blocker_id = $1 AND blocked_id = $2) OR (blocker_id = $2 AND blocked_id = $1)',
      [req.user.id, target.id]
    );
    if (blocked.rowCount) return res.status(403).json({ error: 'Não é possível seguir esta pessoa.' });
    await pool.query('INSERT INTO user_follows (follower_id, followed_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [req.user.id, target.id]);
    const n = await pool.query('SELECT COUNT(*)::int AS n FROM user_follows WHERE followed_id = $1', [target.id]);
    res.json({ following: true, followers: n.rows[0].n });
  } catch (err) {
    next(err);
  }
});

router.delete('/follow/:username', followLimiter, async (req, res, next) => {
  try {
    const target = await findUser(req.params.username);
    if (!target) return res.status(404).json({ error: 'Usuário não encontrado.' });
    await pool.query('DELETE FROM user_follows WHERE follower_id = $1 AND followed_id = $2', [req.user.id, target.id]);
    const n = await pool.query('SELECT COUNT(*)::int AS n FROM user_follows WHERE followed_id = $1', [target.id]);
    res.json({ following: false, followers: n.rows[0].n });
  } catch (err) {
    next(err);
  }
});

// ---------- feed de novidades ----------
router.get('/feed', async (req, res, next) => {
  try {
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 50);
    const before = /^\d{1,18}$/.test(String(req.query.before || '')) ? req.query.before : null;
    const params = [req.user.id, limit + 1];
    let where = '';
    if (before) {
      params.push(before);
      where = ' AND n.id < $3';
    }
    const { rows } = await pool.query(
      `SELECT n.id, n.kind, n.version, n.note, n.created_at, (n.read_at IS NULL) AS unread,
              g.slug, g.name, g.cover_url, g.banner_url, c.name AS category,
              u.username AS actor, u.verified AS actor_verified, u.avatar_url AS actor_avatar,
              ${ratings.COLUMNS}
         FROM notifications n
         JOIN games g ON g.id = n.game_id AND g.status = 'published'
         JOIN users u ON u.id = n.actor_id
         LEFT JOIN categories c ON c.id = g.category_id
        WHERE n.user_id = $1${where}
        ORDER BY n.id DESC LIMIT $2`,
      params
    );
    const unread = await pool.query('SELECT COUNT(*)::int AS n FROM notifications WHERE user_id = $1 AND read_at IS NULL', [req.user.id]);
    res.json({ items: rows.slice(0, limit), has_more: rows.length > limit, unread: unread.rows[0].n });
  } catch (err) {
    next(err);
  }
});

// Jogos de quem você segue (mais recentemente publicados ou atualizados primeiro).
router.get('/following/games', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT g.id, g.slug, g.name, g.description, v.version, g.cover_url, g.banner_url, g.featured,
              g.play_count, g.published_at, g.updated_at, c.name AS category, c.slug AS category_slug,
              u.username AS owner, ${ratings.COLUMNS}
         FROM user_follows f
         JOIN games g ON g.owner_id = f.followed_id AND g.status = 'published'
         JOIN users u ON u.id = g.owner_id
         JOIN game_versions v ON v.id = g.current_version_id
         LEFT JOIN categories c ON c.id = g.category_id
        WHERE f.follower_id = $1
        ORDER BY g.updated_at DESC LIMIT 60`,
      [req.user.id]
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

router.get('/unread', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT COUNT(*)::int AS n FROM notifications n JOIN games g ON g.id = n.game_id AND g.status = 'published'
        WHERE n.user_id = $1 AND n.read_at IS NULL`,
      [req.user.id]
    );
    res.json({ unread: rows[0].n });
  } catch (err) {
    next(err);
  }
});

router.post('/feed/read', followLimiter, async (req, res, next) => {
  try {
    await pool.query('UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL', [req.user.id]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
