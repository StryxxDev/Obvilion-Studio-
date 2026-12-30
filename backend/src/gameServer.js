const express = require('express');
const jwt = require('jsonwebtoken');
const mime = require('mime-types');
const pool = require('./db');
const cfg = require('./config');
const storage = require('./services/storage');
const sdk = require('./services/sdk');

const app = express();
app.disable('x-powered-by');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const baseHostname = cfg.gamesBaseHost.split(':')[0].toLowerCase();

const CSP = [
  "default-src 'self' data: blob:",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:",
  "style-src 'self' 'unsafe-inline'",
  "connect-src 'self' data: blob:",
  "object-src 'none'",
  "base-uri 'self'",
  `frame-ancestors ${cfg.publicUrl}`
].join('; ');

function hostGameId(req) {
  const host = req.hostname.toLowerCase();
  if (!host.endsWith('.' + baseHostname)) return null;
  const id = host.slice(0, -(baseHostname.length + 1));
  return UUID.test(id) ? id : null;
}

function safeRel(rel) {
  return rel && !rel.split('/').some((s) => s === '' || s === '..' || s === '.' || s.includes('\\') || s.includes('\0'));
}

async function send(res, gameId, versionId, rel, preview) {
  const { rows } = await pool.query(
    `SELECT f.content_type FROM game_files f
     JOIN game_versions v ON v.id = f.version_id
     JOIN games g ON g.id = v.game_id
     WHERE v.id = $1 AND g.id = $2 AND f.path = $3
       AND ($4 OR (v.status IN ('published','archived') AND g.status = 'published'))`,
    [versionId, gameId, rel, preview]
  );
  if (!rows[0]) return res.status(404).send('Arquivo não encontrado.');
  const body = await storage.get(`games/${gameId}/versions/${versionId}/${rel}`);
  res.set({
    'Content-Type': rows[0].content_type || mime.lookup(rel) || 'application/octet-stream',
    'Content-Security-Policy': CSP,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Cache-Control': preview ? 'no-store' : 'public, max-age=31536000, immutable',
    'Cross-Origin-Resource-Policy': 'cross-origin'
  });
  res.send(body);
}

app.get('/obvilion.js', (req, res) => {
  res.set({ 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'public, max-age=3600', 'X-Content-Type-Options': 'nosniff' });
  res.send(sdk.source(cfg.publicUrl));
});

app.get('/v/:versionId/*', async (req, res) => {
  const gameId = hostGameId(req);
  const rel = req.params[0];
  if (!gameId || !UUID.test(req.params.versionId) || !safeRel(rel)) return res.status(404).send('Não encontrado.');
  try {
    await send(res, gameId, req.params.versionId, rel, false);
  } catch (err) {
    console.error(err);
    res.status(500).send('Erro ao carregar o arquivo.');
  }
});

app.get('/p/:token/*', async (req, res) => {
  const gameId = hostGameId(req);
  const rel = req.params[0];
  if (!gameId || !safeRel(rel)) return res.status(404).send('Não encontrado.');
  let claims;
  try {
    claims = jwt.verify(req.params.token, cfg.jwtSecret);
  } catch {
    return res.status(403).send('Link de pré-visualização inválido ou expirado.');
  }
  if (claims.typ !== 'preview' || claims.g !== gameId) return res.status(403).send('Link de pré-visualização inválido.');
  try {
    await send(res, gameId, claims.v, rel, true);
  } catch (err) {
    console.error(err);
    res.status(500).send('Erro ao carregar o arquivo.');
  }
});

app.use((req, res) => res.status(404).send('Não encontrado.'));
app.listen(cfg.gamesPort, () => console.log(`Servidor de jogos em *.${cfg.gamesBaseHost}`));
