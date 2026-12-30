const router = require('express').Router();
const multer = require('multer');
const pool = require('../db');
const cfg = require('../config');
const storage = require('../services/storage');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const mime = require('mime-types');
const rateLimit = require('express-rate-limit');
const { extract, cleanPath, ALLOWED } = require('../services/zip');
const { requireAuth } = require('../middleware/auth');
const terminal = require('../services/terminal');
const assistant = require('../services/assistant');
const templates = require('../services/templates');
const notifications = require('../services/notifications');

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: cfg.limits.zipBytes, files: 1 } });
const MIN_ACCOUNT_AGE_MS = 2 * 24 * 3600 * 1000;
const QUOTA = 1024 * 1024 * 1024;
const EDIT_MAX = 1024 * 1024;
const TEXT = new Set(['html', 'htm', 'css', 'js', 'mjs', 'json', 'txt', 'md', 'xml']);
const writeLimiter = rateLimit({ windowMs: 60 * 1000, limit: 120, standardHeaders: true, legacyHeaders: false, message: { error: 'Muitas alterações seguidas. Aguarde um instante.' } });
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SEMVER = /^\d+\.\d+\.\d+$/;

router.use(requireAuth);

async function audit(db, userId, action, type, id, meta = {}) {
  await db.query('INSERT INTO audit_logs (user_id, action, target_type, target_id, meta) VALUES ($1,$2,$3,$4,$5)', [userId, action, type, String(id), meta]);
}

// ownerOnly: ações destrutivas ou públicas (publicar, despublicar, excluir) ficam só com o dono (ou admin);
// ajudantes podem editar, enviar versões e ver estatísticas.
async function ownedGame(req, res, ownerOnly = false) {
  const params = [req.params.id];
  let sql = 'SELECT g.* FROM games g WHERE g.id = $1';
  if (req.user.role !== 'admin') {
    params.push(req.user.id);
    // dono ou ajudante do projeto
    sql += ' AND (g.owner_id = $2 OR EXISTS (SELECT 1 FROM game_helpers h WHERE h.game_id = g.id AND h.user_id = $2))';
  }
  const { rows } = await pool.query(sql, params).catch(() => ({ rows: [] }));
  if (!rows[0]) {
    res.status(404).json({ error: 'Projeto não encontrado.' });
    return null;
  }
  if (ownerOnly && rows[0].owner_id !== req.user.id && req.user.role !== 'admin') {
    res.status(403).json({ error: 'Só o dono do projeto pode fazer isso.' });
    return null;
  }
  if (rows[0].owner_id !== req.user.id && req.user.role !== 'admin') {
    // ajudante: acesso permitido, sem log de admin
  } else if (rows[0].owner_id !== req.user.id) {
    await audit(pool, req.user.id, 'admin.access', 'game', rows[0].id, { route: req.method + ' ' + req.originalUrl.split('?')[0] });
  }
  return rows[0];
}

router.get('/projects', async (req, res, next) => {
  try {
    let sql;
    let params;
    if (req.user.role === 'admin') {
      sql = `SELECT g.id, g.slug, g.name, g.description, g.category_id, g.cover_url, g.banner_url, g.status, g.updated_at, g.play_count, g.published_at, v.version AS current_version,
                true AS is_owner
             FROM games g LEFT JOIN game_versions v ON v.id = g.current_version_id
             ORDER BY g.updated_at DESC`;
      params = [];
    } else {
      sql = `SELECT g.id, g.slug, g.name, g.description, g.category_id, g.cover_url, g.banner_url, g.status, g.updated_at, g.play_count, g.published_at, v.version AS current_version,
                (g.owner_id = $1) AS is_owner
             FROM games g LEFT JOIN game_versions v ON v.id = g.current_version_id
             WHERE g.owner_id = $1
                OR EXISTS (SELECT 1 FROM game_helpers h WHERE h.game_id = g.id AND h.user_id = $1)
             ORDER BY g.updated_at DESC`;
      params = [req.user.id];
    }
    const { rows } = await pool.query(sql, params);
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// Estatísticas do jogo: visitas, partidas, jogando agora, favoritos, ranking e avaliações.
router.get('/projects/:id/stats', async (req, res, next) => {
  try {
    const game = await ownedGame(req, res);
    if (!game) return;
    const days = Math.min(Math.max(parseInt(req.query.days, 10) || 14, 7), 90);
    const one = await pool.query(
      `SELECT
         (SELECT COUNT(*) FROM game_presence WHERE game_id = $1 AND last_seen > now() - interval '45 seconds')::int AS live,
         (SELECT COUNT(*) FROM play_history WHERE game_id = $1)::int AS players,
         (SELECT COUNT(*) FROM favorites WHERE game_id = $1)::int AS favorites,
         (SELECT COUNT(*) FROM leaderboard_scores WHERE game_id = $1 AND hidden = false)::int AS ranked,
         (SELECT COUNT(*) FROM game_reviews WHERE game_id = $1)::int AS reviews,
         COALESCE((SELECT ROUND(AVG(rating)::numeric, 1) FROM game_reviews WHERE game_id = $1), 0)::float AS rating_avg,
         COALESCE((SELECT SUM(visits) FROM game_daily_stats WHERE game_id = $1 AND day > CURRENT_DATE - 7), 0)::int AS visits_7d,
         COALESCE((SELECT SUM(plays) FROM game_daily_stats WHERE game_id = $1 AND day > CURRENT_DATE - 7), 0)::int AS plays_7d,
         COALESCE((SELECT SUM(visits) FROM game_daily_stats WHERE game_id = $1 AND day = CURRENT_DATE), 0)::int AS visits_today,
         COALESCE((SELECT SUM(plays) FROM game_daily_stats WHERE game_id = $1 AND day = CURRENT_DATE), 0)::int AS plays_today`,
      [game.id]
    );
    const series = await pool.query(
      `SELECT to_char(CURRENT_DATE - i, 'YYYY-MM-DD') AS day, COALESCE(s.visits, 0)::int AS visits, COALESCE(s.plays, 0)::int AS plays
       FROM generate_series($2::int - 1, 0, -1) AS i
       LEFT JOIN game_daily_stats s ON s.game_id = $1 AND s.day = CURRENT_DATE - i
       ORDER BY i DESC`,
      [game.id, days]
    );
    const dist = await pool.query('SELECT rating, COUNT(*)::int AS n FROM game_reviews WHERE game_id = $1 GROUP BY rating', [game.id]);
    const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const r of dist.rows) distribution[r.rating] = r.n;
    const recent = await pool.query(
      `SELECT u.username, r.rating, r.body, r.updated_at
       FROM game_reviews r JOIN users u ON u.id = r.user_id
       WHERE r.game_id = $1 AND r.body <> '' ORDER BY r.updated_at DESC LIMIT 5`,
      [game.id]
    );
    res.json({
      published: game.status === 'published',
      visits: game.visit_count,
      plays: game.play_count,
      ...one.rows[0],
      daily: series.rows,
      distribution,
      recent_reviews: recent.rows
    });
  } catch (err) {
    next(err);
  }
});

router.post('/projects', async (req, res, next) => {
  try {
    if (req.user.role !== 'admin') {
      const age = await pool.query('SELECT created_at FROM users WHERE id = $1', [req.user.id]);
      const left = MIN_ACCOUNT_AGE_MS - (Date.now() - new Date(age.rows[0].created_at).getTime());
      if (left > 0) return res.status(403).json({ error: `Sua conta precisa ter pelo menos 2 dias para criar um jogo. Faltam ${Math.ceil(left / 3600000)} hora(s).` });
    }
    const name = String(req.body.name || '').trim();
    const slug = String(req.body.slug || '').trim().toLowerCase();
    const description = String(req.body.description || '').trim().slice(0, 2000);
    const categoryId = req.body.category_id ? Number(req.body.category_id) : null;
    if (categoryId !== null && !Number.isInteger(categoryId)) return res.status(400).json({ error: 'Categoria inválida.' });
    if (name.length < 2 || name.length > 80) return res.status(400).json({ error: 'O nome deve ter de 2 a 80 caracteres.' });
    if (!SLUG.test(slug) || slug.length > 60) return res.status(400).json({ error: 'Identificador inválido. Use letras minúsculas, números e hífens.' });
    const { rows } = await pool.query(
      'INSERT INTO games (owner_id, slug, name, description, category_id) VALUES ($1,$2,$3,$4,$5) RETURNING *',
      [req.user.id, slug, name, description, categoryId]
    );
    if (req.user.role === 'user') {
      await pool.query("UPDATE users SET role = 'developer' WHERE id = $1 AND role = 'user'", [req.user.id]);
      await audit(pool, req.user.id, 'role.promote', 'user', req.user.id, { to: 'developer' });
    }
    const templateId = templates.TEMPLATES[req.body.template] ? req.body.template : null;
    let versionId = null;
    if (templateId) {
      try {
        versionId = await scaffold(rows[0], req.user, templateId);
      } catch (err) {
        await storage.removePrefix(`games/${rows[0].id}`).catch(() => {});
        await pool.query('DELETE FROM games WHERE id = $1', [rows[0].id]).catch(() => {});
        throw err;
      }
    }
    await audit(pool, req.user.id, 'project.create', 'game', rows[0].id, { template: templateId });
    res.status(201).json({ ...rows[0], version_id: versionId });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Esse identificador já está em uso.' });
    if (err.code === '23503') return res.status(400).json({ error: 'Categoria inexistente.' });
    next(err);
  }
});

async function scaffold(game, user, templateId) {
  const t = templates.TEMPLATES[templateId];
  const created = await pool.query(
    'INSERT INTO game_versions (game_id, version, entry_file, changelog, created_by) VALUES ($1,$2,$3,$4,$5) RETURNING id',
    [game.id, '1.0.0', 'index.html', `Criada com o modelo "${t.name}".`, user.id]
  );
  const v = { id: created.rows[0].id, game_id: game.id, owner_id: game.owner_id, version: '1.0.0' };
  for (const [file, content] of Object.entries(t.files)) await writeFile(v, user, file, content);
  return v.id;
}

router.get('/templates', (req, res) => res.json(templates.list()));

// Versão + papel do usuário no jogo. Dono, admin e ajudantes acessam; ownerOnly exclui os ajudantes.
async function findVersion(req, versionId, ownerOnly = false) {
  const { rows } = await pool.query(
    `SELECT v.id, v.game_id, v.version, v.status, v.entry_file, g.owner_id, g.current_version_id, g.status AS game_status,
            EXISTS (SELECT 1 FROM game_helpers h WHERE h.game_id = g.id AND h.user_id = $2) AS is_helper
     FROM game_versions v JOIN games g ON g.id = v.game_id WHERE v.id = $1`,
    [versionId, req.user.id]
  ).catch(() => ({ rows: [] }));
  const v = rows[0];
  if (!v) return { error: [404, 'Versão não encontrada.'] };
  const owner = v.owner_id === req.user.id;
  const admin = req.user.role === 'admin';
  if (!owner && !admin && (ownerOnly || !v.is_helper)) return { error: [ownerOnly && v.is_helper ? 403 : 404, ownerOnly && v.is_helper ? 'Só o dono do projeto pode fazer isso.' : 'Versão não encontrada.'] };
  return { v, adminAccess: !owner && admin && !v.is_helper };
}

const LOG_GROUPS = {
  files: ['file.write', 'file.delete', 'file.rename'],
  versions: ['version.upload', 'version.clone', 'version.delete', 'version.publish'],
  terminal: ['terminal.exec'],
  project: ['project.create', 'project.update', 'project.media', 'project.unpublish', 'admin.access']
};

router.get('/projects/:id/logs', async (req, res, next) => {
  try {
    const game = await ownedGame(req, res);
    if (!game) return;
    const group = LOG_GROUPS[req.query.group];
    const params = [game.id, game.id];
    let sql = `SELECT a.id, a.action, a.target_type, a.meta, a.created_at, u.username
      FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id
      WHERE ((a.target_type = 'game' AND a.target_id = $1::text)
         OR (a.target_type = 'game_version' AND (a.target_id IN (SELECT id::text FROM game_versions WHERE game_id = $2::uuid) OR a.meta->>'game' = $1::text)))`;
    if (group) {
      params.push(group);
      sql += ` AND a.action = ANY($3::text[])`;
    }
    sql += ' ORDER BY a.id DESC LIMIT 200';
    const { rows } = await pool.query(sql, params);
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

router.get('/projects/:id/versions', async (req, res, next) => {
  try {
    const game = await ownedGame(req, res);
    if (!game) return;
    const { rows } = await pool.query(
      `SELECT v.id, v.version, v.status, v.entry_file, v.changelog, v.created_at, v.published_at,
              (SELECT COUNT(*)::int FROM game_files f WHERE f.version_id = v.id) AS file_count
       FROM game_versions v WHERE v.game_id = $1 ORDER BY v.created_at DESC`,
      [game.id]
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

router.post('/projects/:id/versions', upload.single('zip'), async (req, res, next) => {
  const stored = [];
  try {
    const game = await ownedGame(req, res);
    if (!game) return;
    if (!req.file) return res.status(400).json({ error: 'Envie o arquivo ZIP no campo "zip".' });
    const version = String(req.body.version || '').trim();
    if (!SEMVER.test(version)) return res.status(400).json({ error: 'Versão inválida. Use o formato 1.0.0.' });
    const changelog = String(req.body.changelog || '').trim().slice(0, 2000);

    const files = extract(req.file.buffer);
    const incoming = files.reduce((n, f) => n + f.size, 0);
    if ((await usedBytes(game.owner_id)) + incoming > QUOTA) return res.status(413).json({ error: 'Limite de armazenamento do desenvolvedor atingido.' });
    const wanted = String(req.body.entry_file || '').trim();
    const entry = wanted || (files.some((f) => f.path === 'index.html') ? 'index.html' : null);
    if (wanted && !files.some((f) => f.path === wanted)) return res.status(400).json({ error: 'O arquivo inicial informado não existe no ZIP.' });

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const v = await client.query(
        'INSERT INTO game_versions (game_id, version, entry_file, changelog, created_by) VALUES ($1,$2,$3,$4,$5) RETURNING id',
        [game.id, version, entry, changelog, req.user.id]
      );
      const versionId = v.rows[0].id;
      for (const f of files) {
        const key = `games/${game.id}/versions/${versionId}/${f.path}`;
        await storage.put(key, f.data, f.contentType);
        stored.push(key);
        await client.query(
          'INSERT INTO game_files (version_id, path, size, content_type, sha256) VALUES ($1,$2,$3,$4,$5)',
          [versionId, f.path, f.size, f.contentType, f.sha256]
        );
      }
      await audit(client, req.user.id, 'version.upload', 'game_version', versionId, { game: game.id, version, files: files.length });
      await client.query('COMMIT');
      res.status(201).json({ id: versionId, version, status: 'draft', entry_file: entry, file_count: files.length, files: files.map((f) => ({ path: f.path, size: f.size })) });
    } catch (err) {
      await client.query('ROLLBACK');
      await storage.removePrefix(`games/${game.id}/versions/${stored.length ? stored[0].split('/')[3] : 'none'}`).catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Essa versão já existe neste projeto.' });
    if (err.status) return res.status(err.status).json({ error: err.message });
    next(err);
  }
});

router.get('/versions/:versionId/files', async (req, res, next) => {
  try {
    const { v, error } = await findVersion(req, req.params.versionId);
    if (error) return res.status(error[0]).json({ error: error[1] });
    const files = await pool.query('SELECT path, size, content_type FROM game_files WHERE version_id = $1 ORDER BY path', [v.id]);
    res.json(files.rows);
  } catch (err) {
    next(err);
  }
});

router.patch('/versions/:versionId/entry', async (req, res, next) => {
  try {
    const entry = String(req.body.entry_file || '').trim();
    const { v, error } = await findVersion(req, req.params.versionId);
    if (error) return res.status(error[0]).json({ error: error[1] });
    if (v.status !== 'draft') return res.status(409).json({ error: 'Só é possível alterar versões em rascunho.' });
    const file = await pool.query('SELECT 1 FROM game_files WHERE version_id = $1 AND path = $2', [v.id, entry]);
    if (!file.rowCount) return res.status(400).json({ error: 'Arquivo inicial não encontrado nesta versão.' });
    await pool.query('UPDATE game_versions SET entry_file = $1 WHERE id = $2', [entry, v.id]);
    res.json({ id: v.id, entry_file: entry });
  } catch (err) {
    next(err);
  }
});

router.post('/versions/:versionId/publish', async (req, res, next) => {
  const client = await pool.connect();
  try {
    const { v, error } = await findVersion(req, req.params.versionId, true);
    if (error) return res.status(error[0]).json({ error: error[1] });
    if (v.game_status === 'suspended') return res.status(409).json({ error: 'Este jogo foi suspenso pela moderação e não pode ser publicado.' });
    if (!v.entry_file) return res.status(400).json({ error: 'Defina o arquivo inicial antes de publicar.' });
    const entryOk = await client.query('SELECT 1 FROM game_files WHERE version_id = $1 AND path = $2', [v.id, v.entry_file]);
    if (!entryOk.rowCount) return res.status(400).json({ error: 'O arquivo inicial não existe nesta versão.' });

    const prev = (await client.query('SELECT status, published_at FROM games WHERE id = $1', [v.game_id])).rows[0] || {};
    const firstTime = prev.status !== 'published' && !prev.published_at;
    const cl = (await client.query('SELECT changelog FROM game_versions WHERE id = $1', [v.id])).rows[0];

    await client.query('BEGIN');
    await client.query("UPDATE game_versions SET status = 'archived' WHERE game_id = $1 AND status = 'published'", [v.game_id]);
    await client.query("UPDATE game_versions SET status = 'published', published_at = now() WHERE id = $1", [v.id]);
    await client.query(
      "UPDATE games SET current_version_id = $1, status = 'published', published_at = COALESCE(published_at, now()), updated_at = now() WHERE id = $2 AND status <> 'suspended'",
      [v.id, v.game_id]
    );
    await audit(client, req.user.id, 'version.publish', 'game_version', v.id, { game: v.game_id });
    await client.query('COMMIT');
    // Avisa os seguidores do dono; uma falha aqui não pode desfazer a publicação.
    await notifications.notifyFollowers(pool, {
      ownerId: v.owner_id, gameId: v.game_id, version: v.version, kind: firstTime ? 'game_published' : 'game_updated', note: cl && cl.changelog
    }).catch((e) => console.error('notificar seguidores:', e.message));
    res.json({ id: v.id, status: 'published' });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    next(err);
  } finally {
    client.release();
  }
});

const extOf = (p) => p.split('.').pop().toLowerCase();
const keyOf = (v, p) => `games/${v.game_id}/versions/${v.id}/${p}`;

async function usedBytes(ownerId) {
  const { rows } = await pool.query(
    'SELECT COALESCE(SUM(f.size),0)::bigint AS n FROM game_files f JOIN game_versions v ON v.id = f.version_id JOIN games g ON g.id = v.game_id WHERE g.owner_id = $1',
    [ownerId]
  );
  return Number(rows[0].n);
}

async function loadVersion(req, res, draftOnly) {
  const { v, error, adminAccess } = await findVersion(req, req.params.versionId);
  if (error) {
    res.status(error[0]).json({ error: error[1] });
    return null;
  }
  if (adminAccess) await audit(pool, req.user.id, 'admin.access', 'game_version', v.id, { route: req.method + ' ' + req.originalUrl.split('?')[0] });
  if (draftOnly && v.status !== 'draft') {
    res.status(409).json({ error: 'Só versões em rascunho podem ser alteradas. Crie um rascunho a partir desta versão.' });
    return null;
  }
  return v;
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function sendErr(res, err, next) {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  return next(err);
}

function checkPath(raw, textOnly) {
  let p;
  try {
    p = cleanPath(String(raw || ''));
  } catch (err) {
    throw new HttpError(400, err.message);
  }
  if (!p || !p.includes('.') || !ALLOWED.has(extOf(p)) || (textOnly && !TEXT.has(extOf(p)))) {
    throw new HttpError(400, textOnly ? 'Use um arquivo de texto (html, css, js, json, txt, md, xml).' : 'Caminho ou tipo de arquivo não permitido.');
  }
  return p;
}

async function writeFile(v, user, rawPath, content) {
  const p = checkPath(rawPath, true);
  const data = Buffer.from(String(content ?? ''), 'utf8');
  if (data.length > EDIT_MAX) throw new HttpError(413, 'Arquivo grande demais para o editor.');
  const prev = await pool.query('SELECT size FROM game_files WHERE version_id = $1 AND path = $2', [v.id, p]);
  const delta = data.length - (prev.rows[0] ? prev.rows[0].size : 0);
  if (delta > 0 && (await usedBytes(v.owner_id)) + delta > QUOTA) throw new HttpError(413, 'Limite de armazenamento atingido.');
  const type = mime.lookup(p) || 'text/plain';
  await storage.put(keyOf(v, p), data, type);
  await pool.query(
    `INSERT INTO game_files (version_id, path, size, content_type, sha256) VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (version_id, path) DO UPDATE SET size = EXCLUDED.size, content_type = EXCLUDED.content_type, sha256 = EXCLUDED.sha256`,
    [v.id, p, data.length, type, crypto.createHash('sha256').update(data).digest('hex')]
  );
  await audit(pool, user.id, 'file.write', 'game_version', v.id, { path: p, game: v.game_id, version: v.version });
  return { path: p, size: data.length };
}

async function deleteFile(v, user, p) {
  const { rowCount } = await pool.query('DELETE FROM game_files WHERE version_id = $1 AND path = $2', [v.id, p]);
  if (!rowCount) throw new HttpError(404, 'Arquivo não encontrado.');
  await storage.remove(keyOf(v, p));
  if (v.entry_file === p) {
    await pool.query('UPDATE game_versions SET entry_file = NULL WHERE id = $1', [v.id]);
    v.entry_file = null;
  }
  await audit(pool, user.id, 'file.delete', 'game_version', v.id, { path: p, game: v.game_id, version: v.version });
}

async function renameFile(v, user, from, rawTo) {
  const to = checkPath(rawTo, false);
  const meta = await pool.query('SELECT content_type FROM game_files WHERE version_id = $1 AND path = $2', [v.id, from]);
  if (!meta.rowCount) throw new HttpError(404, 'Arquivo não encontrado.');
  const dup = await pool.query('SELECT 1 FROM game_files WHERE version_id = $1 AND lower(path) = lower($2)', [v.id, to]);
  if (dup.rowCount) throw new HttpError(409, 'Já existe um arquivo com esse caminho.');
  await storage.put(keyOf(v, to), await storage.get(keyOf(v, from)), meta.rows[0].content_type);
  await pool.query('UPDATE game_files SET path = $1 WHERE version_id = $2 AND path = $3', [to, v.id, from]);
  await storage.remove(keyOf(v, from));
  if (v.entry_file === from) {
    await pool.query('UPDATE game_versions SET entry_file = $1 WHERE id = $2', [to, v.id]);
    v.entry_file = to;
  }
  await audit(pool, user.id, 'file.rename', 'game_version', v.id, { from, to, game: v.game_id, version: v.version });
  return to;
}

router.get('/versions/:versionId/file', async (req, res, next) => {
  try {
    const v = await loadVersion(req, res, false);
    if (!v) return;
    const p = String(req.query.path || '');
    const f = await pool.query('SELECT size FROM game_files WHERE version_id = $1 AND path = $2', [v.id, p]);
    if (!f.rowCount) return res.status(404).json({ error: 'Arquivo não encontrado.' });
    if (!TEXT.has(extOf(p))) return res.status(415).json({ error: 'Este arquivo não pode ser aberto como texto.' });
    if (f.rows[0].size > EDIT_MAX) return res.status(413).json({ error: 'Arquivo grande demais para o editor.' });
    res.json({ path: p, content: (await storage.get(keyOf(v, p))).toString('utf8') });
  } catch (err) {
    next(err);
  }
});

router.put('/versions/:versionId/file', writeLimiter, async (req, res, next) => {
  try {
    const v = await loadVersion(req, res, true);
    if (!v) return;
    res.json(await writeFile(v, req.user, req.body.path, req.body.content));
  } catch (err) {
    sendErr(res, err, next);
  }
});

router.delete('/versions/:versionId/file', writeLimiter, async (req, res, next) => {
  try {
    const v = await loadVersion(req, res, true);
    if (!v) return;
    await deleteFile(v, req.user, String(req.query.path || ''));
    res.json({ ok: true });
  } catch (err) {
    sendErr(res, err, next);
  }
});

router.post('/versions/:versionId/rename', writeLimiter, async (req, res, next) => {
  try {
    const v = await loadVersion(req, res, true);
    if (!v) return;
    res.json({ path: await renameFile(v, req.user, String(req.body.from || ''), req.body.to) });
  } catch (err) {
    sendErr(res, err, next);
  }
});

const termLimiter = rateLimit({ windowMs: 60 * 1000, limit: 90, standardHeaders: true, legacyHeaders: false, message: { output: 'erro: muitos comandos seguidos. Aguarde um instante.' } });

router.post('/versions/:versionId/terminal', termLimiter, async (req, res, next) => {
  let v = null;
  try {
    v = await loadVersion(req, res, false);
    if (!v) return;
    const files = (await pool.query('SELECT path, size FROM game_files WHERE version_id = $1 ORDER BY path', [v.id])).rows;
    const ctx = {
      version: v.version,
      editable: v.status === 'draft',
      entry: v.entry_file,
      files,
      read: async (p) => {
        if (!TEXT.has(extOf(p))) throw new HttpError(415, 'este arquivo não é de texto.');
        return (await storage.get(keyOf(v, p))).toString('utf8');
      },
      write: (p, data) => writeFile(v, req.user, p, data),
      del: (p) => deleteFile(v, req.user, p),
      move: (a, b) => renameFile(v, req.user, a, b),
      setEntry: async (p) => {
        await pool.query('UPDATE game_versions SET entry_file = $1 WHERE id = $2', [p, v.id]);
        v.entry_file = p;
      }
    };
    const line = String(req.body.command || '').slice(0, 500);
    const output = await terminal.exec(line, ctx);
    await audit(pool, req.user.id, 'terminal.exec', 'game_version', v.id, { command: line.slice(0, 200), game: v.game_id, version: v.version, ok: true }).catch(() => {});
    res.json({ output });
  } catch (err) {
    if (err.terminal || err instanceof HttpError) {
      if (v) await audit(pool, req.user.id, 'terminal.exec', 'game_version', v.id, { command: String(req.body.command || '').slice(0, 200), game: v.game_id, version: v.version, ok: false, error: err.message }).catch(() => {});
      return res.json({ output: 'erro: ' + err.message });
    }
    next(err);
  }
});

router.post('/versions/:versionId/preview', async (req, res, next) => {
  try {
    const v = await loadVersion(req, res, false);
    if (!v) return;
    if (!v.entry_file) return res.status(400).json({ error: 'Defina o arquivo inicial antes de pré-visualizar.' });
    const token = jwt.sign({ typ: 'preview', v: v.id, g: v.game_id }, cfg.jwtSecret, { expiresIn: '2h' });
    res.json({ url: `${cfg.gameOrigin(v.game_id)}/p/${token}/${v.entry_file.split('/').map(encodeURIComponent).join('/')}` });
  } catch (err) {
    next(err);
  }
});

router.post('/versions/:versionId/clone', writeLimiter, async (req, res, next) => {
  let newId = null;
  let gameId = null;
  try {
    const src = await loadVersion(req, res, false);
    if (!src) return;
    gameId = src.game_id;
    const version = String(req.body.version || '').trim();
    if (!SEMVER.test(version)) return res.status(400).json({ error: 'Versão inválida. Use o formato 1.0.1.' });
    const files = (await pool.query('SELECT path, size, content_type, sha256 FROM game_files WHERE version_id = $1', [src.id])).rows;
    const total = files.reduce((n, f) => n + f.size, 0);
    if ((await usedBytes(src.owner_id)) + total > QUOTA) return res.status(413).json({ error: 'Limite de armazenamento atingido.' });
    const created = await pool.query(
      'INSERT INTO game_versions (game_id, version, entry_file, changelog, created_by) VALUES ($1,$2,$3,$4,$5) RETURNING id',
      [src.game_id, version, src.entry_file, String(req.body.changelog || '').slice(0, 2000), req.user.id]
    );
    newId = created.rows[0].id;
    for (const f of files) {
      await storage.put(`games/${src.game_id}/versions/${newId}/${f.path}`, await storage.get(keyOf(src, f.path)), f.content_type);
      await pool.query('INSERT INTO game_files (version_id, path, size, content_type, sha256) VALUES ($1,$2,$3,$4,$5)', [newId, f.path, f.size, f.content_type, f.sha256]);
    }
    await audit(pool, req.user.id, 'version.clone', 'game_version', newId, { from: src.id, version, game: src.game_id });
    res.status(201).json({ id: newId, version });
  } catch (err) {
    if (newId) {
      await storage.removePrefix(`games/${gameId}/versions/${newId}`).catch(() => {});
      await pool.query('DELETE FROM game_versions WHERE id = $1', [newId]).catch(() => {});
    }
    if (err.code === '23505') return res.status(409).json({ error: 'Essa versão já existe neste projeto.' });
    next(err);
  }
});

router.delete('/versions/:versionId', async (req, res, next) => {
  try {
    const v = await loadVersion(req, res, true);
    if (!v) return;
    await storage.removePrefix(`games/${v.game_id}/versions/${v.id}`);
    await pool.query('DELETE FROM game_versions WHERE id = $1', [v.id]);
    await audit(pool, req.user.id, 'version.delete', 'game_version', v.id, { version: v.version, game: v.game_id });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post('/projects/:id/unpublish', async (req, res, next) => {
  try {
    const game = await ownedGame(req, res, true);
    if (!game) return;
    if (game.status === 'suspended') return res.status(409).json({ error: 'Este jogo foi suspenso pela moderação.' });
    await pool.query("UPDATE games SET status = 'unpublished', updated_at = now() WHERE id = $1", [game.id]);
    await audit(pool, req.user.id, 'project.unpublish', 'game', game.id);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.delete('/projects/:id', async (req, res, next) => {
  try {
    const game = await ownedGame(req, res, true);
    if (!game) return;
    await audit(pool, req.user.id, 'project.delete', 'game', game.id, { slug: game.slug });
    await storage.removePrefix(`games/${game.id}`);
    await pool.query('DELETE FROM games WHERE id = $1', [game.id]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

const imageUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 3 * 1024 * 1024, files: 1 } });
const IMAGE_TYPES = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };

function sniffImage(buf) {
  if (buf.length < 12) return null;
  if (buf[0] === 0x89 && buf.toString('ascii', 1, 4) === 'PNG') return 'png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return null;
}

router.patch('/projects/:id', writeLimiter, async (req, res, next) => {
  try {
    const game = await ownedGame(req, res);
    if (!game) return;
    const name = String(req.body.name ?? game.name).trim();
    const description = String(req.body.description ?? game.description).trim().slice(0, 2000);
    // Number(null) é 0 (categoria inexistente): jogo sem categoria e campo omitido têm de continuar como null.
    const rawCat = req.body.category_id === undefined ? game.category_id : req.body.category_id;
    const categoryId = rawCat === '' || rawCat === null ? null : Number(rawCat);
    if (categoryId !== null && !Number.isInteger(categoryId)) return res.status(400).json({ error: 'Categoria inválida.' });
    if (name.length < 2 || name.length > 80) return res.status(400).json({ error: 'O nome deve ter de 2 a 80 caracteres.' });
    const { rows } = await pool.query(
      'UPDATE games SET name = $1, description = $2, category_id = $3, updated_at = now() WHERE id = $4 RETURNING id, name, description, category_id',
      [name, description, categoryId, game.id]
    );
    await audit(pool, req.user.id, 'project.update', 'game', game.id);
    res.json(rows[0]);
  } catch (err) {
    if (err.code === '23503') return res.status(400).json({ error: 'Categoria inexistente.' });
    next(err);
  }
});

router.post('/projects/:id/media', writeLimiter, imageUpload.single('image'), async (req, res, next) => {
  try {
    const game = await ownedGame(req, res);
    if (!game) return;
    const kind = req.body.kind;
    if (kind !== 'cover' && kind !== 'banner') return res.status(400).json({ error: 'Tipo de imagem inválido.' });
    if (!req.file) return res.status(400).json({ error: 'Envie a imagem no campo "image".' });
    const ext = sniffImage(req.file.buffer);
    if (!ext) return res.status(400).json({ error: 'Use uma imagem PNG, JPG ou WEBP.' });
    const hash = crypto.createHash('sha256').update(req.file.buffer).digest('hex').slice(0, 16);
    const file = `${kind}-${hash}.${ext}`;
    const url = `/media/${game.id}/${file}`;
    const column = kind === 'cover' ? 'cover_url' : 'banner_url';
    await storage.put(`media/${game.id}/${file}`, req.file.buffer, IMAGE_TYPES[ext]);
    const previous = game[column];
    await pool.query(`UPDATE games SET ${column} = $1, updated_at = now() WHERE id = $2`, [url, game.id]);
    if (previous && previous !== url && previous.startsWith(`/media/${game.id}/`)) await storage.remove(previous.slice(1)).catch(() => {});
    await audit(pool, req.user.id, 'project.media', 'game', game.id, { kind });
    res.json({ url });
  } catch (err) {
    next(err);
  }
});

const assistLimiter = rateLimit({ windowMs: 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false, message: { error: 'Muitas perguntas seguidas. Aguarde um instante.' } });

router.get('/assistant/status', async (req, res, next) => {
  try {
    const on = assistant.enabled() && req.user.role !== 'user';
    res.json({ enabled: on, remaining: on ? await assistant.remaining(pool, req.user.id) : 0 });
  } catch (err) {
    next(err);
  }
});

router.post('/assistant', assistLimiter, async (req, res, next) => {
  try {
    if (!assistant.enabled()) return res.status(503).json({ error: 'O assistente não está configurado neste servidor.' });
    if (req.user.role === 'user') return res.status(403).json({ error: 'O assistente é liberado depois de criar seu primeiro jogo.' });
    const question = String(req.body.question || '').trim().slice(0, 1000);
    if (question.length < 3) return res.status(400).json({ error: 'Escreva sua pergunta.' });
    const answer = await assistant.ask(pool, req.user, {
      question,
      path: String(req.body.path || 'arquivo').slice(0, 200),
      content: String(req.body.content || '').slice(0, 40000)
    });
    res.json({ answer, remaining: await assistant.remaining(pool, req.user.id) });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    next(err);
  }
});

/* ------------------------------------------------------------------ */
/* Ajudantes e pedidos                                                 */
/* ------------------------------------------------------------------ */

async function findUserByNick(nick) {
  const n = String(nick || '').trim();
  if (!n || n.length < 2 || n.length > 32) return null;
  const { rows } = await pool.query(
    'SELECT id, username, avatar_url FROM users WHERE lower(username) = lower($1)',
    [n]
  );
  return rows[0] || null;
}

// Lista ajudantes do projeto
router.get('/projects/:id/helpers', async (req, res, next) => {
  try {
    const game = await ownedGame(req, res);
    if (!game) return;
    const { rows } = await pool.query(
      `SELECT u.id, u.username, u.avatar_url, h.role, h.created_at, inv.username AS invited_by_name
       FROM game_helpers h
       JOIN users u ON u.id = h.user_id
       LEFT JOIN users inv ON inv.id = h.invited_by
       WHERE h.game_id = $1
       ORDER BY h.created_at`,
      [game.id]
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// Convidar ajudante pelo Nick
router.post('/projects/:id/helpers/invite', async (req, res, next) => {
  try {
    const game = await ownedGame(req, res);
    if (!game) return;
    if (game.owner_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Só o dono do projeto pode convidar ajudantes.' });
    }
    const target = await findUserByNick(req.body.nick || req.body.username);
    if (!target) return res.status(404).json({ error: 'Usuário não encontrado. Confira o Nick.' });
    if (target.id === req.user.id) return res.status(400).json({ error: 'Você já é o dono deste projeto.' });
    if (target.id === game.owner_id) return res.status(400).json({ error: 'Este usuário já é o dono.' });

    const already = await pool.query(
      'SELECT 1 FROM game_helpers WHERE game_id = $1 AND user_id = $2',
      [game.id, target.id]
    );
    if (already.rowCount) return res.status(400).json({ error: 'Este usuário já é ajudante deste projeto.' });

    const pending = await pool.query(
      `SELECT id FROM helper_requests
       WHERE game_id = $1 AND status = 'pending'
         AND ((from_user_id = $2 AND to_user_id = $3) OR (from_user_id = $3 AND to_user_id = $2))`,
      [game.id, req.user.id, target.id]
    );
    if (pending.rowCount) return res.status(400).json({ error: 'Já existe um pedido pendente com este usuário neste projeto.' });

    const { rows } = await pool.query(
      `INSERT INTO helper_requests (game_id, from_user_id, to_user_id, direction, message)
       VALUES ($1, $2, $3, 'invite', $4)
       RETURNING id, status, created_at`,
      [game.id, req.user.id, target.id, String(req.body.message || '').slice(0, 200)]
    );
    await audit(pool, req.user.id, 'helper.invite', 'game', game.id, { to: target.username });
    res.status(201).json({
      id: rows[0].id,
      status: rows[0].status,
      created_at: rows[0].created_at,
      to: { id: target.id, username: target.username }
    });
  } catch (err) {
    next(err);
  }
});

// Remover ajudante
router.delete('/projects/:id/helpers/:userId', async (req, res, next) => {
  try {
    const game = await ownedGame(req, res);
    if (!game) return;
    if (game.owner_id !== req.user.id && req.user.role !== 'admin' && req.params.userId !== req.user.id) {
      return res.status(403).json({ error: 'Sem permissão para remover este ajudante.' });
    }
    await pool.query('DELETE FROM game_helpers WHERE game_id = $1 AND user_id = $2', [game.id, req.params.userId]);
    await audit(pool, req.user.id, 'helper.remove', 'game', game.id, { user: req.params.userId });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Pedidos do usuário atual (enviados e recebidos)
router.get('/pedidos', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT r.id, r.game_id, r.direction, r.status, r.message, r.created_at, r.resolved_at,
              g.name AS game_name, g.slug AS game_slug,
              fu.id AS from_id, fu.username AS from_username,
              tu.id AS to_id, tu.username AS to_username
       FROM helper_requests r
       JOIN games g ON g.id = r.game_id
       JOIN users fu ON fu.id = r.from_user_id
       JOIN users tu ON tu.id = r.to_user_id
       WHERE r.from_user_id = $1 OR r.to_user_id = $1
       ORDER BY
         CASE WHEN r.status = 'pending' THEN 0 ELSE 1 END,
         r.created_at DESC
       LIMIT 100`,
      [req.user.id]
    );
    const incoming = [];
    const outgoing = [];
    for (const r of rows) {
      const item = {
        id: r.id,
        game_id: r.game_id,
        game_name: r.game_name,
        game_slug: r.game_slug,
        direction: r.direction,
        status: r.status,
        message: r.message,
        created_at: r.created_at,
        resolved_at: r.resolved_at,
        from: { id: r.from_id, username: r.from_username },
        to: { id: r.to_id, username: r.to_username }
      };
      if (r.to_id === req.user.id) incoming.push(item);
      else outgoing.push(item);
    }
    res.json({ incoming, outgoing });
  } catch (err) {
    next(err);
  }
});

// Aceitar ou rejeitar pedido (só o destinatário)
router.post('/pedidos/:id/respond', async (req, res, next) => {
  try {
    const action = String(req.body.action || '').toLowerCase();
    if (action !== 'accept' && action !== 'reject') {
      return res.status(400).json({ error: 'Ação inválida. Use accept ou reject.' });
    }
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query(
        `SELECT * FROM helper_requests WHERE id = $1 FOR UPDATE`,
        [req.params.id]
      );
      const r = rows[0];
      if (!r) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Pedido não encontrado.' });
      }
      if (r.to_user_id !== req.user.id) {
        await client.query('ROLLBACK');
        return res.status(403).json({ error: 'Só quem recebeu o pedido pode responder.' });
      }
      if (r.status !== 'pending') {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'Este pedido já foi resolvido.' });
      }
      const status = action === 'accept' ? 'accepted' : 'rejected';
      await client.query(
        `UPDATE helper_requests SET status = $2, resolved_at = now() WHERE id = $1`,
        [r.id, status]
      );
      if (action === 'accept') {
        const helperId = r.direction === 'invite' ? r.to_user_id : r.from_user_id;
        const inviter = r.direction === 'invite' ? r.from_user_id : r.to_user_id;
        await client.query(
          `INSERT INTO game_helpers (game_id, user_id, role, invited_by)
           VALUES ($1, $2, 'helper', $3)
           ON CONFLICT DO NOTHING`,
          [r.game_id, helperId, inviter]
        );
      }
      await client.query('COMMIT');
      await audit(pool, req.user.id, 'helper.' + action, 'helper_request', r.id, { game_id: r.game_id });
      res.json({ ok: true, status });
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  } catch (err) {
    next(err);
  }
});

// Cancelar pedido enviado
router.post('/pedidos/:id/cancel', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `UPDATE helper_requests SET status = 'cancelled', resolved_at = now()
       WHERE id = $1 AND from_user_id = $2 AND status = 'pending'
       RETURNING id`,
      [req.params.id, req.user.id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Pedido pendente não encontrado.' });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Solicitar ser ajudante em um jogo (apply) — útil se o dono listar o projeto
router.post('/projects/:id/helpers/apply', async (req, res, next) => {
  try {
    const { rows: games } = await pool.query('SELECT * FROM games WHERE id = $1', [req.params.id]);
    const game = games[0];
    if (!game) return res.status(404).json({ error: 'Projeto não encontrado.' });
    if (game.owner_id === req.user.id) return res.status(400).json({ error: 'Você já é o dono.' });
    const already = await pool.query(
      'SELECT 1 FROM game_helpers WHERE game_id = $1 AND user_id = $2',
      [game.id, req.user.id]
    );
    if (already.rowCount) return res.status(400).json({ error: 'Você já é ajudante deste projeto.' });
    const pending = await pool.query(
      `SELECT id FROM helper_requests
       WHERE game_id = $1 AND status = 'pending'
         AND ((from_user_id = $2 AND to_user_id = $3) OR (from_user_id = $3 AND to_user_id = $2))`,
      [game.id, req.user.id, game.owner_id]
    );
    if (pending.rowCount) return res.status(400).json({ error: 'Já existe um pedido pendente.' });
    const { rows } = await pool.query(
      `INSERT INTO helper_requests (game_id, from_user_id, to_user_id, direction, message)
       VALUES ($1, $2, $3, 'apply', $4)
       RETURNING id, status, created_at`,
      [game.id, req.user.id, game.owner_id, String(req.body.message || '').slice(0, 200)]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
