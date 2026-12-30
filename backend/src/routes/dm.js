const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const pool = require('../db');
const { requireAuth } = require('../middleware/auth');

const MAX_BODY = 2000;
const MAX_GROUP = 50;
const MIN_GROUP_OTHERS = 2;
const REACTIONS = ['❤️', '😂', '😮', '😢', '👍', '🔥'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NUM = /^\d{1,18}$/;

const limit = (windowMs, max, message) => rateLimit({ windowMs, limit: max, standardHeaders: true, legacyHeaders: false, message: { error: message } });
const sendLimiter = limit(60 * 1000, 40, 'Você está enviando mensagens rápido demais. Espere um instante.');
const createLimiter = limit(10 * 60 * 1000, 20, 'Muitas conversas novas em pouco tempo. Tente de novo daqui a pouco.');
const editLimiter = limit(60 * 1000, 60, 'Muitas alterações seguidas. Espere um instante.');
const typingLimiter = limit(60 * 1000, 40, 'Devagar.');
const searchLimiter = limit(60 * 1000, 60, 'Muitas buscas seguidas. Espere um instante.');

const bad = (status, message) => Object.assign(new Error(message), { status });
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch((err) => (err.status ? res.status(err.status).json({ error: err.message }) : next(err)));
const clamp = (n, a, b) => Math.min(Math.max(n, a), b);

router.use(requireAuth);

// ---------- "digitando…" (em memória; some sozinho depois de poucos segundos) ----------
const typing = new Map(); // conversa -> Map(usuário -> { name, at })
const TYPING_MS = 5000;
setInterval(() => {
  const now = Date.now();
  for (const [conv, users] of typing) {
    for (const [uid, t] of users) if (now - t.at > TYPING_MS) users.delete(uid);
    if (!users.size) typing.delete(conv);
  }
}, 30 * 1000).unref();

function typingNames(convId, meId) {
  const users = typing.get(convId);
  if (!users) return [];
  const now = Date.now();
  return [...users].filter(([uid, t]) => uid !== meId && now - t.at <= TYPING_MS).map(([, t]) => t.name);
}

// ---------- ajudantes ----------
async function membership(db, convId, userId) {
  if (!UUID.test(String(convId))) throw bad(404, 'Conversa não encontrada.');
  const { rows } = await db.query(
    `SELECT c.id, c.kind, c.name, c.created_by, m.role, m.muted, m.last_read_id, m.visible_from_id
       FROM conversations c JOIN conversation_members m ON m.conversation_id = c.id AND m.user_id = $2
      WHERE c.id = $1`,
    [convId, userId]
  );
  if (!rows[0]) throw bad(404, 'Conversa não encontrada.');
  return rows[0];
}

async function isBlocked(db, a, b) {
  const { rowCount } = await db.query(
    'SELECT 1 FROM user_blocks WHERE (blocker_id = $1 AND blocked_id = $2) OR (blocker_id = $2 AND blocked_id = $1)',
    [a, b]
  );
  return rowCount > 0;
}

async function findUser(db, ref) {
  const v = String(ref || '').trim().replace(/^@/, '');
  if (!v) return null;
  const { rows } = UUID.test(v)
    ? await db.query('SELECT id, username, verified, avatar_url FROM users WHERE id = $1', [v])
    : await db.query('SELECT id, username, verified, avatar_url FROM users WHERE lower(username) = lower($1)', [v.slice(0, 40)]);
  return rows[0] || null;
}

function cleanBody(raw) {
  const body = String(raw || '').replace(/\r\n/g, '\n').trim();
  if (!body) throw bad(400, 'Escreva uma mensagem.');
  if (body.length > MAX_BODY) throw bad(400, `Mensagem longa demais (máximo ${MAX_BODY} caracteres).`);
  return body;
}

// $N = id de quem está lendo (para marcar "minha reação").
const msgSql = (me) => `SELECT m.id, m.conversation_id, m.kind, m.sender_id, su.username AS sender_name, COALESCE(su.verified, false) AS sender_verified, su.avatar_url AS sender_avatar,
    CASE WHEN m.deleted_at IS NULL THEN m.body ELSE NULL END AS body, (m.deleted_at IS NOT NULL) AS deleted,
    m.created_at, m.edited_at, m.game_id, gm.slug AS game_slug, gm.name AS game_name, gm.cover_url AS game_cover, gu.username AS game_owner,
    r.id AS reply_id, ru.username AS reply_name, (r.deleted_at IS NOT NULL) AS reply_deleted,
    CASE WHEN r.deleted_at IS NULL THEN COALESCE(NULLIF(left(r.body, 140), ''), CASE WHEN r.game_id IS NOT NULL THEN '🎮 Jogo' ELSE '' END) ELSE NULL END AS reply_body,
    COALESCE((SELECT json_agg(json_build_object('emoji', e.emoji, 'count', e.n, 'mine', e.mine) ORDER BY e.n DESC, e.emoji)
                FROM (SELECT emoji, COUNT(*)::int AS n, bool_or(user_id = $${me}::uuid) AS mine
                        FROM message_reactions WHERE message_id = m.id GROUP BY emoji) e), '[]'::json) AS reactions
  FROM messages m
  LEFT JOIN users su ON su.id = m.sender_id
  LEFT JOIN messages r ON r.id = m.reply_to_id
  LEFT JOIN users ru ON ru.id = r.sender_id
  LEFT JOIN games gm ON gm.id = m.game_id AND gm.status = 'published'
  LEFT JOIN users gu ON gu.id = gm.owner_id`;

function shape(r) {
  return {
    id: Number(r.id),
    kind: r.kind,
    sender: r.sender_id ? { id: r.sender_id, username: r.sender_name, verified: r.sender_verified, avatar_url: r.sender_avatar } : null,
    body: r.body,
    deleted: r.deleted,
    created_at: r.created_at,
    edited_at: r.edited_at,
    game: r.deleted || !r.game_id ? null : (r.game_slug ? { slug: r.game_slug, name: r.game_name, cover_url: r.game_cover, owner: r.game_owner } : { unavailable: true }),
    reply: r.reply_id ? { id: Number(r.reply_id), username: r.reply_name, body: r.reply_body, deleted: r.reply_deleted } : null,
    reactions: r.deleted ? [] : r.reactions
  };
}

async function oneMessage(db, id, meId) {
  const { rows } = await db.query(`${msgSql(1)} WHERE m.id = $2`, [meId, id]);
  return rows[0] ? shape(rows[0]) : null;
}

async function systemMessage(db, convId, userId, body) {
  await db.query("INSERT INTO messages (conversation_id, sender_id, kind, body) VALUES ($1,$2,'system',$3)", [convId, userId, body]);
  await db.query('UPDATE conversations SET last_message_at = now() WHERE id = $1', [convId]);
}

async function loadMessage(id, userId) {
  if (!NUM.test(String(id))) throw bad(404, 'Mensagem não encontrada.');
  const { rows } = await pool.query(
    `SELECT m.id, m.conversation_id, m.sender_id, m.kind, (m.deleted_at IS NOT NULL) AS deleted, c.kind AS conv_kind, cm.role
       FROM messages m
       JOIN conversations c ON c.id = m.conversation_id
       JOIN conversation_members cm ON cm.conversation_id = m.conversation_id AND cm.user_id = $2
      WHERE m.id = $1 AND m.id > cm.visible_from_id`,
    [id, userId]
  );
  if (!rows[0]) throw bad(404, 'Mensagem não encontrada.');
  return rows[0];
}

const canManage = (role) => role === 'owner' || role === 'admin';

// ---------- contagem de não lidas (selo da dock) ----------
router.get('/unread', wrap(async (req, res) => {
  const { rows } = await pool.query(
    `SELECT COUNT(*)::int AS n FROM (
       SELECT 1 FROM messages x
         JOIN conversation_members m ON m.conversation_id = x.conversation_id AND m.user_id = $1::uuid
        WHERE NOT m.muted AND NOT m.hidden AND x.id > GREATEST(m.last_read_id, m.visible_from_id)
          AND x.sender_id IS DISTINCT FROM $1::uuid AND x.kind = 'text' AND x.deleted_at IS NULL
        LIMIT 100) t`,
    [req.user.id]
  );
  res.json({ unread: rows[0].n });
}));

// ---------- busca de pessoas ----------
router.get('/users', searchLimiter, wrap(async (req, res) => {
  const q = String(req.query.q || '').trim().replace(/^@/, '').slice(0, 24);
  if (!q) {
    // sem texto: as pessoas com quem você falou por último
    const { rows } = await pool.query(
      `SELECT u.id, u.username, u.verified, u.avatar_url
         FROM conversation_members me
         JOIN conversations c ON c.id = me.conversation_id AND c.kind = 'direct'
         JOIN conversation_members o ON o.conversation_id = c.id AND o.user_id <> me.user_id
         JOIN users u ON u.id = o.user_id
        WHERE me.user_id = $1 AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE b.blocker_id = u.id AND b.blocked_id = $1)
        ORDER BY c.last_message_at DESC LIMIT 8`,
      [req.user.id]
    );
    return res.json(rows);
  }
  const esc = q.replace(/[%_\\]/g, '\\$&');
  const { rows } = await pool.query(
    `SELECT u.id, u.username, u.verified, u.avatar_url FROM users u
      WHERE u.id <> $1 AND u.username ILIKE $2
        AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE b.blocker_id = u.id AND b.blocked_id = $1)
      ORDER BY (u.username ILIKE $3) DESC, u.verified DESC, u.username ASC LIMIT 8`,
    [req.user.id, `%${esc}%`, `${esc}%`]
  );
  res.json(rows);
}));

// ---------- bloqueios ----------
router.get('/blocks', wrap(async (req, res) => {
  const { rows } = await pool.query(
    'SELECT u.id, u.username, u.verified FROM user_blocks b JOIN users u ON u.id = b.blocked_id WHERE b.blocker_id = $1 ORDER BY b.created_at DESC',
    [req.user.id]
  );
  res.json(rows);
}));

router.put('/blocks/:userId', editLimiter, wrap(async (req, res) => {
  if (!UUID.test(req.params.userId)) throw bad(404, 'Usuário não encontrado.');
  if (req.params.userId === req.user.id) throw bad(400, 'Você não pode bloquear a si mesmo.');
  const target = await findUser(pool, req.params.userId);
  if (!target) throw bad(404, 'Usuário não encontrado.');
  await pool.query('INSERT INTO user_blocks (blocker_id, blocked_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [req.user.id, target.id]);
  res.json({ blocked: true });
}));

router.delete('/blocks/:userId', editLimiter, wrap(async (req, res) => {
  if (!UUID.test(req.params.userId)) throw bad(404, 'Usuário não encontrado.');
  await pool.query('DELETE FROM user_blocks WHERE blocker_id = $1 AND blocked_id = $2', [req.user.id, req.params.userId]);
  res.json({ blocked: false });
}));

// ---------- lista de conversas ----------
router.get('/conversations', wrap(async (req, res) => {
  const { rows } = await pool.query(
    `SELECT c.id, c.kind, c.name, c.last_message_at, m.muted, m.role,
            (SELECT COUNT(*)::int FROM conversation_members WHERE conversation_id = c.id) AS member_count,
            o.id AS other_id, o.username AS other_name, COALESCE(o.verified, false) AS other_verified, o.avatar_url AS other_avatar,
            lm.id AS lm_id, lm.kind AS lm_kind, lm.sender_id AS lm_sender, lu.username AS lm_sender_name,
            (lm.deleted_at IS NOT NULL) AS lm_deleted, left(lm.body, 120) AS lm_body, (lm.game_id IS NOT NULL) AS lm_game, lm.created_at AS lm_at,
            (SELECT COUNT(*)::int FROM messages x
               WHERE x.conversation_id = c.id AND x.id > GREATEST(m.last_read_id, m.visible_from_id)
                 AND x.sender_id IS DISTINCT FROM $1::uuid AND x.kind = 'text' AND x.deleted_at IS NULL) AS unread
       FROM conversation_members m
       JOIN conversations c ON c.id = m.conversation_id
       LEFT JOIN LATERAL (
         SELECT u.id, u.username, u.verified, u.avatar_url FROM conversation_members cm JOIN users u ON u.id = cm.user_id
          WHERE c.kind = 'direct' AND cm.conversation_id = c.id AND cm.user_id <> $1::uuid LIMIT 1) o ON true
       LEFT JOIN LATERAL (
         SELECT x.* FROM messages x WHERE x.conversation_id = c.id AND x.id > m.visible_from_id ORDER BY x.id DESC LIMIT 1) lm ON true
       LEFT JOIN users lu ON lu.id = lm.sender_id
      WHERE m.user_id = $1::uuid AND NOT m.hidden AND (c.kind = 'group' OR lm.id IS NOT NULL)
      ORDER BY c.last_message_at DESC LIMIT 200`,
    [req.user.id]
  );
  res.json(rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    name: r.kind === 'group' ? r.name : r.other_name,
    other: r.kind === 'direct' ? { id: r.other_id, username: r.other_name, verified: r.other_verified, avatar_url: r.other_avatar } : null,
    member_count: r.member_count,
    muted: r.muted,
    unread: r.unread,
    last_message_at: r.last_message_at,
    last: r.lm_id ? {
      id: Number(r.lm_id), kind: r.lm_kind, mine: r.lm_sender === req.user.id,
      sender: r.lm_sender_name, deleted: r.lm_deleted, body: r.lm_body, game: r.lm_game, created_at: r.lm_at
    } : null
  })));
}));

// ---------- criar conversa (direta ou grupo) ----------
async function resolveUsers(db, names) {
  const wanted = [...new Set((Array.isArray(names) ? names : []).map((n) => String(n || '').trim().replace(/^@/, '').toLowerCase()).filter(Boolean))].slice(0, MAX_GROUP);
  if (!wanted.length) return [];
  const { rows } = await db.query('SELECT id, username FROM users WHERE lower(username) = ANY($1::text[])', [wanted]);
  const found = new Set(rows.map((r) => r.username.toLowerCase()));
  const missing = wanted.find((w) => !found.has(w));
  if (missing) throw bad(404, `Não encontramos @${missing}.`);
  return rows;
}

async function assertNotBlocked(db, meId, users) {
  if (!users.length) return;
  const { rows } = await db.query(
    `SELECT u.username FROM users u
      WHERE u.id = ANY($2::uuid[]) AND EXISTS (
        SELECT 1 FROM user_blocks b WHERE (b.blocker_id = $1 AND b.blocked_id = u.id) OR (b.blocker_id = u.id AND b.blocked_id = $1))`,
    [meId, users.map((u) => u.id)]
  );
  if (rows[0]) throw bad(403, `Não foi possível adicionar @${rows[0].username}.`);
}

router.post('/conversations', createLimiter, wrap(async (req, res) => {
  if (req.body.kind === 'group') {
    const name = String(req.body.name || '').trim().slice(0, 50);
    if (!name) throw bad(400, 'Dê um nome ao grupo.');
    const others = (await resolveUsers(pool, req.body.users)).filter((u) => u.id !== req.user.id);
    if (others.length < MIN_GROUP_OTHERS) throw bad(400, `Escolha pelo menos ${MIN_GROUP_OTHERS} pessoas para o grupo.`);
    if (others.length + 1 > MAX_GROUP) throw bad(400, `Um grupo tem no máximo ${MAX_GROUP} pessoas.`);
    await assertNotBlocked(pool, req.user.id, others);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const c = await client.query("INSERT INTO conversations (kind, name, created_by) VALUES ('group',$1,$2) RETURNING id", [name, req.user.id]);
      const id = c.rows[0].id;
      await client.query("INSERT INTO conversation_members (conversation_id, user_id, role) VALUES ($1,$2,'owner')", [id, req.user.id]);
      for (const u of others) await client.query('INSERT INTO conversation_members (conversation_id, user_id) VALUES ($1,$2)', [id, u.id]);
      await systemMessage(client, id, req.user.id, `${req.user.username} criou o grupo "${name}"`);
      await client.query('COMMIT');
      return res.status(201).json({ id });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  const target = await findUser(pool, req.body.user);
  if (!target) throw bad(404, 'Usuário não encontrado.');
  if (target.id === req.user.id) throw bad(400, 'Você não pode conversar consigo mesmo.');
  if (await isBlocked(pool, req.user.id, target.id)) throw bad(403, 'Não é possível conversar com esta pessoa.');
  const key = [req.user.id, target.id].sort().join(':');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("INSERT INTO conversations (kind, direct_key, created_by) VALUES ('direct',$1,$2) ON CONFLICT (direct_key) DO NOTHING", [key, req.user.id]);
    const { rows } = await client.query('SELECT id FROM conversations WHERE direct_key = $1', [key]);
    const id = rows[0].id;
    await client.query('INSERT INTO conversation_members (conversation_id, user_id) VALUES ($1,$2),($1,$3) ON CONFLICT DO NOTHING', [id, req.user.id, target.id]);
    await client.query('UPDATE conversation_members SET hidden = false WHERE conversation_id = $1 AND user_id = $2', [id, req.user.id]);
    await client.query('COMMIT');
    res.json({ id });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}));

// ---------- detalhes da conversa ----------
router.get('/conversations/:id', wrap(async (req, res) => {
  const conv = await membership(pool, req.params.id, req.user.id);
  const { rows } = await pool.query(
    `SELECT u.id, u.username, u.verified, u.avatar_url, m.role, m.last_read_id
       FROM conversation_members m JOIN users u ON u.id = m.user_id
      WHERE m.conversation_id = $1
      ORDER BY (m.role = 'owner') DESC, (m.role = 'admin') DESC, m.joined_at ASC`,
    [conv.id]
  );
  const members = rows.map((r) => ({ id: r.id, username: r.username, verified: r.verified, avatar_url: r.avatar_url, role: r.role, last_read_id: Number(r.last_read_id) }));
  const out = { id: conv.id, kind: conv.kind, name: conv.name, muted: conv.muted, role: conv.role, me: req.user.id, members, can_send: true, blocked_by_me: false };
  if (conv.kind === 'direct') {
    const other = members.find((m) => m.id !== req.user.id);
    out.other = other || null;
    out.name = other ? other.username : 'Conversa';
    if (other) {
      const mine = await pool.query('SELECT 1 FROM user_blocks WHERE blocker_id = $1 AND blocked_id = $2', [req.user.id, other.id]);
      out.blocked_by_me = mine.rowCount > 0;
      out.can_send = !(await isBlocked(pool, req.user.id, other.id));
    }
  }
  res.json(out);
}));

router.patch('/conversations/:id', editLimiter, wrap(async (req, res) => {
  const conv = await membership(pool, req.params.id, req.user.id);
  if (typeof req.body.muted === 'boolean') {
    await pool.query('UPDATE conversation_members SET muted = $3 WHERE conversation_id = $1 AND user_id = $2', [conv.id, req.user.id, req.body.muted]);
  }
  if (typeof req.body.name === 'string') {
    if (conv.kind !== 'group') throw bad(400, 'Só grupos têm nome.');
    if (!canManage(conv.role)) throw bad(403, 'Só quem administra o grupo pode mudar o nome.');
    const name = req.body.name.trim().slice(0, 50);
    if (!name) throw bad(400, 'Dê um nome ao grupo.');
    if (name !== conv.name) {
      await pool.query('UPDATE conversations SET name = $2 WHERE id = $1', [conv.id, name]);
      await systemMessage(pool, conv.id, req.user.id, `${req.user.username} mudou o nome do grupo para "${name}"`);
    }
  }
  res.json({ ok: true });
}));

router.post('/conversations/:id/read', wrap(async (req, res) => {
  const conv = await membership(pool, req.params.id, req.user.id);
  await pool.query(
    `UPDATE conversation_members
        SET last_read_id = GREATEST(last_read_id, COALESCE((SELECT MAX(id) FROM messages WHERE conversation_id = $1), 0))
      WHERE conversation_id = $1 AND user_id = $2`,
    [conv.id, req.user.id]
  );
  res.json({ ok: true });
}));

router.post('/conversations/:id/typing', typingLimiter, wrap(async (req, res) => {
  const conv = await membership(pool, req.params.id, req.user.id);
  if (!typing.has(conv.id)) typing.set(conv.id, new Map());
  typing.get(conv.id).set(req.user.id, { name: req.user.username, at: Date.now() });
  res.json({ ok: true });
}));

// Apagar conversa: direta some só para você (e o histórico antigo também); grupo = sair do grupo.
router.delete('/conversations/:id', wrap(async (req, res) => {
  const conv = await membership(pool, req.params.id, req.user.id);
  if (conv.kind === 'group') {
    await leaveGroup(conv, req.user.id, req.user.username, null);
    return res.json({ ok: true });
  }
  await pool.query(
    `UPDATE conversation_members
        SET hidden = true,
            visible_from_id = GREATEST(visible_from_id, COALESCE((SELECT MAX(id) FROM messages WHERE conversation_id = $1), 0)),
            last_read_id = GREATEST(last_read_id, COALESCE((SELECT MAX(id) FROM messages WHERE conversation_id = $1), 0))
      WHERE conversation_id = $1 AND user_id = $2`,
    [conv.id, req.user.id]
  );
  res.json({ ok: true });
}));

// ---------- grupos: membros ----------
async function leaveGroup(conv, userId, actorName, removedName) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM conversation_members WHERE conversation_id = $1 AND user_id = $2', [conv.id, userId]);
    const left = await client.query('SELECT user_id, role FROM conversation_members WHERE conversation_id = $1 ORDER BY (role = \'admin\') DESC, joined_at ASC', [conv.id]);
    if (!left.rowCount) {
      await client.query('DELETE FROM conversations WHERE id = $1', [conv.id]);
    } else {
      if (!left.rows.some((m) => m.role === 'owner')) {
        await client.query("UPDATE conversation_members SET role = 'owner' WHERE conversation_id = $1 AND user_id = $2", [conv.id, left.rows[0].user_id]);
      }
      await systemMessage(client, conv.id, userId, removedName ? `${actorName} removeu ${removedName}` : `${actorName} saiu do grupo`);
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

router.post('/conversations/:id/members', editLimiter, wrap(async (req, res) => {
  const conv = await membership(pool, req.params.id, req.user.id);
  if (conv.kind !== 'group') throw bad(400, 'Só dá para adicionar pessoas em grupos.');
  if (!canManage(conv.role)) throw bad(403, 'Só quem administra o grupo pode adicionar pessoas.');
  const users = (await resolveUsers(pool, req.body.users)).filter((u) => u.id !== req.user.id);
  if (!users.length) throw bad(400, 'Escolha quem adicionar.');
  await assertNotBlocked(pool, req.user.id, users);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const have = await client.query('SELECT user_id FROM conversation_members WHERE conversation_id = $1', [conv.id]);
    const already = new Set(have.rows.map((r) => r.user_id));
    const fresh = users.filter((u) => !already.has(u.id));
    if (!fresh.length) throw bad(400, 'Essas pessoas já estão no grupo.');
    if (have.rowCount + fresh.length > MAX_GROUP) throw bad(400, `Um grupo tem no máximo ${MAX_GROUP} pessoas.`);
    const top = await client.query('SELECT COALESCE(MAX(id), 0) AS id FROM messages WHERE conversation_id = $1', [conv.id]);
    for (const u of fresh) {
      await client.query('INSERT INTO conversation_members (conversation_id, user_id, visible_from_id, last_read_id) VALUES ($1,$2,$3,$3)', [conv.id, u.id, top.rows[0].id]);
    }
    await systemMessage(client, conv.id, req.user.id, `${req.user.username} adicionou ${fresh.map((u) => u.username).join(', ')}`);
    await client.query('COMMIT');
    res.json({ added: fresh.length });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}));

router.delete('/conversations/:id/members/:userId', editLimiter, wrap(async (req, res) => {
  const conv = await membership(pool, req.params.id, req.user.id);
  if (conv.kind !== 'group') throw bad(400, 'Só dá para remover pessoas de grupos.');
  if (!UUID.test(req.params.userId)) throw bad(404, 'Essa pessoa não está no grupo.');
  if (req.params.userId === req.user.id) {
    await leaveGroup(conv, req.user.id, req.user.username, null);
    return res.json({ ok: true });
  }
  if (!canManage(conv.role)) throw bad(403, 'Só quem administra o grupo pode remover pessoas.');
  const t = await pool.query(
    'SELECT m.role, u.username FROM conversation_members m JOIN users u ON u.id = m.user_id WHERE m.conversation_id = $1 AND m.user_id = $2',
    [conv.id, req.params.userId]
  );
  if (!t.rows[0]) throw bad(404, 'Essa pessoa não está no grupo.');
  if (t.rows[0].role === 'owner' || (t.rows[0].role === 'admin' && conv.role !== 'owner')) throw bad(403, 'Você não pode remover essa pessoa.');
  await leaveGroup(conv, req.params.userId, req.user.username, t.rows[0].username);
  res.json({ ok: true });
}));

router.post('/conversations/:id/members/:userId/role', editLimiter, wrap(async (req, res) => {
  const conv = await membership(pool, req.params.id, req.user.id);
  if (conv.kind !== 'group') throw bad(400, 'Só grupos têm administradores.');
  if (conv.role !== 'owner') throw bad(403, 'Só o dono do grupo pode mudar administradores.');
  const role = req.body.role === 'admin' ? 'admin' : req.body.role === 'member' ? 'member' : null;
  if (!role) throw bad(400, 'Papel inválido.');
  if (!UUID.test(req.params.userId)) throw bad(404, 'Essa pessoa não está no grupo.');
  const { rowCount } = await pool.query(
    "UPDATE conversation_members SET role = $3 WHERE conversation_id = $1 AND user_id = $2 AND role <> 'owner'",
    [conv.id, req.params.userId, role]
  );
  if (!rowCount) throw bad(404, 'Essa pessoa não está no grupo.');
  res.json({ role });
}));

// ---------- mensagens ----------
router.get('/conversations/:id/messages', wrap(async (req, res) => {
  const conv = await membership(pool, req.params.id, req.user.id);
  const max = clamp(parseInt(req.query.limit, 10) || 40, 1, 100);
  const params = [conv.id, req.user.id, conv.visible_from_id];
  let sql = `${msgSql(2)} WHERE m.conversation_id = $1 AND m.id > $3`;
  const before = NUM.test(String(req.query.before || '')) ? req.query.before : null;
  if (before) {
    params.push(before);
    sql += ` AND m.id < $${params.length}`;
  }
  params.push(max + 1);
  sql += ` ORDER BY m.id DESC LIMIT $${params.length}`;
  const { rows } = await pool.query(sql, params);
  const hasMore = rows.length > max;
  const messages = rows.slice(0, max).reverse().map(shape);
  const reads = {};
  const rr = await pool.query('SELECT user_id, last_read_id FROM conversation_members WHERE conversation_id = $1', [conv.id]);
  for (const r of rr.rows) reads[r.user_id] = Number(r.last_read_id);
  res.json({ messages, has_more: hasMore, reads, typing: typingNames(conv.id, req.user.id) });
}));

router.post('/conversations/:id/messages', sendLimiter, wrap(async (req, res) => {
  const conv = await membership(pool, req.params.id, req.user.id);
  let gameId = null;
  if (req.body.game_slug) {
    const g = await pool.query("SELECT id FROM games WHERE slug = $1 AND status = 'published'", [String(req.body.game_slug).slice(0, 120)]);
    if (!g.rows[0]) throw bad(404, 'Jogo não encontrado.');
    gameId = g.rows[0].id;
  }
  // Compartilhando um jogo, o texto é opcional (o cartão do jogo já é a mensagem).
  const body = gameId && !String(req.body.body || '').trim() ? '' : cleanBody(req.body.body);
  if (conv.kind === 'direct') {
    const o = await pool.query('SELECT user_id FROM conversation_members WHERE conversation_id = $1 AND user_id <> $2 LIMIT 1', [conv.id, req.user.id]);
    if (o.rows[0] && (await isBlocked(pool, req.user.id, o.rows[0].user_id))) throw bad(403, 'Você não pode enviar mensagens nesta conversa.');
  }
  let replyTo = null;
  if (req.body.reply_to) {
    if (!NUM.test(String(req.body.reply_to))) throw bad(400, 'Mensagem respondida inválida.');
    const r = await pool.query('SELECT id FROM messages WHERE id = $1 AND conversation_id = $2 AND id > $3 AND kind = \'text\'', [req.body.reply_to, conv.id, conv.visible_from_id]);
    if (!r.rows[0]) throw bad(400, 'Mensagem respondida não encontrada.');
    replyTo = r.rows[0].id;
  }
  const ins = await pool.query(
    "INSERT INTO messages (conversation_id, sender_id, body, reply_to_id, game_id) VALUES ($1,$2,$3,$4,$5) RETURNING id",
    [conv.id, req.user.id, body, replyTo, gameId]
  );
  const id = ins.rows[0].id;
  await pool.query('UPDATE conversations SET last_message_at = now() WHERE id = $1', [conv.id]);
  await pool.query('UPDATE conversation_members SET hidden = false WHERE conversation_id = $1 AND hidden', [conv.id]);
  await pool.query('UPDATE conversation_members SET last_read_id = GREATEST(last_read_id, $3) WHERE conversation_id = $1 AND user_id = $2', [conv.id, req.user.id, id]);
  const t = typing.get(conv.id);
  if (t) t.delete(req.user.id);
  res.status(201).json(await oneMessage(pool, id, req.user.id));
}));

router.patch('/messages/:id', editLimiter, wrap(async (req, res) => {
  const m = await loadMessage(req.params.id, req.user.id);
  if (m.kind !== 'text' || m.sender_id !== req.user.id) throw bad(403, 'Você só pode editar as suas mensagens.');
  if (m.deleted) throw bad(400, 'Essa mensagem foi apagada.');
  const body = cleanBody(req.body.body);
  await pool.query('UPDATE messages SET body = $2, edited_at = now() WHERE id = $1', [m.id, body]);
  res.json(await oneMessage(pool, m.id, req.user.id));
}));

router.delete('/messages/:id', editLimiter, wrap(async (req, res) => {
  const m = await loadMessage(req.params.id, req.user.id);
  if (m.kind !== 'text') throw bad(400, 'Essa mensagem não pode ser apagada.');
  const mine = m.sender_id === req.user.id;
  if (!mine && !(m.conv_kind === 'group' && canManage(m.role))) throw bad(403, 'Você não pode apagar essa mensagem.');
  await pool.query("UPDATE messages SET deleted_at = COALESCE(deleted_at, now()), body = '' WHERE id = $1", [m.id]);
  await pool.query('DELETE FROM message_reactions WHERE message_id = $1', [m.id]);
  res.json({ ok: true });
}));

// Reagir: mandar o mesmo emoji de novo (ou emoji vazio) tira a reação.
router.put('/messages/:id/reaction', editLimiter, wrap(async (req, res) => {
  const m = await loadMessage(req.params.id, req.user.id);
  if (m.kind !== 'text' || m.deleted) throw bad(400, 'Não dá para reagir a essa mensagem.');
  const emoji = String(req.body.emoji || '');
  if (emoji && !REACTIONS.includes(emoji)) throw bad(400, 'Reação inválida.');
  const cur = await pool.query('SELECT emoji FROM message_reactions WHERE message_id = $1 AND user_id = $2', [m.id, req.user.id]);
  if (!emoji || (cur.rows[0] && cur.rows[0].emoji === emoji)) {
    await pool.query('DELETE FROM message_reactions WHERE message_id = $1 AND user_id = $2', [m.id, req.user.id]);
  } else {
    await pool.query(
      'INSERT INTO message_reactions (message_id, user_id, emoji) VALUES ($1,$2,$3) ON CONFLICT (message_id, user_id) DO UPDATE SET emoji = EXCLUDED.emoji, created_at = now()',
      [m.id, req.user.id, emoji]
    );
  }
  res.json(await oneMessage(pool, m.id, req.user.id));
}));

module.exports = router;
