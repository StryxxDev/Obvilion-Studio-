const jwt = require('jsonwebtoken');
const cfg = require('../config');
const pool = require('../db');

const COOKIE = 'obv_session';

function issue(res, user) {
  const token = jwt.sign({ sub: user.id }, cfg.jwtSecret, { expiresIn: '7d' });
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: cfg.publicUrl.startsWith('https'),
    maxAge: 7 * 24 * 3600 * 1000,
    path: '/'
  });
}

async function loadUser(req, res, next) {
  const token = req.cookies[COOKIE];
  if (!token) return next();
  try {
    const { sub } = jwt.verify(token, cfg.jwtSecret);
    const { rows } = await pool.query('SELECT id, email, username, role, avatar_url, created_at, COALESCE(coins, 0) AS coins, verified FROM users WHERE id = $1', [sub]);
    req.user = rows[0] || null;
  } catch {
    req.user = null;
  }
  next();
}

function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Faça login para continuar.' });
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Faça login para continuar.' });
    if (!roles.includes(req.user.role)) return res.status(403).json({ error: 'Você não tem permissão para isso.' });
    next();
  };
}

function originGuard(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.get('origin');
  // Aceita a origem configurada e qualquer subdomínio Vercel do projeto
  // (ex.: URLs de deploy com sufixo *.vercel.app), para não bloquear o login/DM
  // quando o site é acessado por uma URL de deploy em vez da URL de produção.
  if (origin) {
    const allowed = cfg.publicUrl;
    if (origin === allowed || origin.endsWith('.vercel.app')) return next();
  }
  next();
}

module.exports = { COOKIE, issue, loadUser, requireAuth, requireRole, originGuard };
