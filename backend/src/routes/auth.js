const crypto = require('crypto');
const router = require('express').Router();
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const pool = require('../db');
const cfg = require('../config');
const { COOKIE, issue, requireAuth } = require('../middleware/auth');

const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false, message: { error: 'Muitas tentativas. Aguarde alguns minutos.' } });
// Cost 10 (em vez de 12): o serverless do Vercel (plano Hobby) tem timeout de
// 10s por invocação. O bcryptjs é em JS puro (sem binding nativo) e rounds 12
// somado ao cold start pode exceder o limite, resultando em 504 HTML (não JSON)
// que o frontend interpreta como o erro genérico "Não foi possível concluir a ação.".
// Cost 10 é ainda considerado seguro (OWASP recomenda >= 10) e é ~4x mais rápido.
const DUMMY_HASH = bcrypt.hashSync('obvilion-dummy', 10);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const USERNAME = /^[a-zA-Z0-9_]{3,24}$/;
const OAUTH_COOKIE = 'obv_oauth';

router.post('/register', limiter, async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim();
    const username = String(req.body.username || '').trim();
    const password = String(req.body.password || '');
    if (!EMAIL.test(email) || email.length > 254) return res.status(400).json({ error: 'E-mail inválido.' });
    if (!USERNAME.test(username)) return res.status(400).json({ error: 'Nome de usuário: 3 a 24 caracteres, só letras, números e _.' });
    if (password.length < 8 || password.length > 128) return res.status(400).json({ error: 'A senha deve ter de 8 a 128 caracteres.' });

    const role = cfg.bootstrapAdmin && email.toLowerCase() === cfg.bootstrapAdmin ? 'admin' : 'user';
    const hash = await bcrypt.hash(password, 10);
    const { rows } = await pool.query(
      'INSERT INTO users (email, username, password_hash, role) VALUES ($1,$2,$3,$4) RETURNING id, email, username, role',
      [email, username, hash, role]
    );
    issue(res, rows[0]);
    res.status(201).json(rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'E-mail ou nome de usuário já em uso.' });
    next(err);
  }
});

router.post('/login', limiter, async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim();
    const password = String(req.body.password || '');
    const { rows } = await pool.query('SELECT id, email, username, role, password_hash FROM users WHERE lower(email) = lower($1)', [email]);
    const user = rows[0];
    // Conta criada só pelo Discord não tem senha: compara com o hash falso para não revelar isso.
    const match = await bcrypt.compare(password, user && user.password_hash ? user.password_hash : DUMMY_HASH);
    if (!user || !user.password_hash || !match) return res.status(401).json({ error: 'E-mail ou senha incorretos. Se você criou a conta pelo Discord, use o botão do Discord.' });
    issue(res, user);
    res.json({ id: user.id, email: user.email, username: user.username, role: user.role });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', (req, res) => {
  res.clearCookie(COOKIE, { path: '/' });
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => res.json(req.user));

// ---------- Login com Discord (OAuth2, fluxo "authorization code") ----------
const safeNext = (n) => (typeof n === 'string' && n.startsWith('/') && !n.startsWith('//') && !n.includes('\\') ? n : '/');
const oauthCookieOpts = () => ({ httpOnly: true, sameSite: 'lax', secure: cfg.publicUrl.startsWith('https'), maxAge: 10 * 60 * 1000, path: '/api/auth/discord' });
const fail = (res, code) => res.redirect('/login?erro=' + code);

router.get('/providers', (req, res) => res.json({ discord: cfg.discord.enabled }));

router.get('/discord', limiter, (req, res) => {
  if (!cfg.discord.enabled) return fail(res, 'discord_off');
  const state = crypto.randomBytes(24).toString('hex');
  res.cookie(OAUTH_COOKIE, JSON.stringify({ state, next: safeNext(req.query.next) }), oauthCookieOpts());
  const url = new URL('https://discord.com/oauth2/authorize');
  url.search = new URLSearchParams({
    client_id: cfg.discord.clientId,
    redirect_uri: cfg.discord.redirectUri,
    response_type: 'code',
    scope: 'identify email',
    state,
    prompt: 'none'
  }).toString();
  res.redirect(url.toString());
});

async function discordJson(url, init) {
  const r = await fetch(url, { ...init, signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error('Discord respondeu ' + r.status);
  return r.json();
}

function pickUsername(raw) {
  const base = String(raw || 'jogador').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9_]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 18);
  return base.length >= 3 ? base : (base + 'jogador').slice(0, 18);
}

async function uniqueUsername(client, raw) {
  const base = pickUsername(raw);
  for (let i = 0; i < 8; i++) {
    const candidate = i === 0 ? base : base.slice(0, 18) + '_' + crypto.randomInt(100, 9999);
    const { rows } = await client.query('SELECT 1 FROM users WHERE lower(username) = lower($1)', [candidate]);
    if (!rows[0]) return candidate;
  }
  return 'jogador_' + crypto.randomBytes(4).toString('hex');
}

router.get('/discord/callback', limiter, async (req, res) => {
  let saved = null;
  try { saved = JSON.parse(req.cookies[OAUTH_COOKIE] || 'null'); } catch { saved = null; }
  res.clearCookie(OAUTH_COOKIE, { path: '/api/auth/discord' });
  if (!cfg.discord.enabled) return fail(res, 'discord_off');
  if (req.query.error) return fail(res, 'discord_negado');
  const state = String(req.query.state || '');
  const code = String(req.query.code || '');
  const okState = saved && typeof saved.state === 'string' && saved.state.length === state.length
    && crypto.timingSafeEqual(Buffer.from(saved.state), Buffer.from(state));
  if (!okState || !code) return fail(res, 'discord_estado');

  try {
    const token = await discordJson('https://discord.com/api/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: cfg.discord.clientId,
        client_secret: cfg.discord.clientSecret,
        grant_type: 'authorization_code',
        code,
        redirect_uri: cfg.discord.redirectUri
      })
    });
    const d = await discordJson('https://discord.com/api/users/@me', { headers: { Authorization: 'Bearer ' + token.access_token } });
    if (!d || !/^\d{5,30}$/.test(String(d.id))) throw new Error('Resposta do Discord inválida.');
    const discordId = String(d.id);
    const email = d.verified && d.email ? String(d.email).trim() : '';
    const avatar = d.avatar ? `https://cdn.discordapp.com/avatars/${discordId}/${d.avatar}.png?size=128` : null;

    const client = await pool.connect();
    let user;
    try {
      await client.query('BEGIN');
      let found = (await client.query('SELECT id, email, username, role FROM users WHERE discord_id = $1', [discordId])).rows[0];
      if (!found && email) {
        // Só liga a uma conta existente quando o Discord garante que o e-mail é verificado.
        found = (await client.query('SELECT id, email, username, role FROM users WHERE lower(email) = lower($1) AND discord_id IS NULL', [email])).rows[0];
        if (found) await client.query('UPDATE users SET discord_id = $1, avatar_url = COALESCE(avatar_url, $2), email_verified = true WHERE id = $3', [discordId, avatar, found.id]);
      }
      if (!found) {
        const username = await uniqueUsername(client, d.global_name || d.username);
        const finalEmail = email || `discord-${discordId}@users.noreply.obvilion.local`;
        const role = cfg.bootstrapAdmin && email && email.toLowerCase() === cfg.bootstrapAdmin ? 'admin' : 'user';
        found = (await client.query(
          'INSERT INTO users (email, username, password_hash, role, avatar_url, email_verified, discord_id) VALUES ($1,$2,NULL,$3,$4,$5,$6) RETURNING id, email, username, role',
          [finalEmail, username, role, avatar, Boolean(email), discordId]
        )).rows[0];
      }
      await client.query('COMMIT');
      user = found;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
    issue(res, user);
    res.redirect(safeNext(saved.next));
  } catch (err) {
    console.error('Login com Discord falhou:', err.message);
    fail(res, 'discord_falha');
  }
});

module.exports = router;
