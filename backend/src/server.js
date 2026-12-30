const path = require('path');
const express = require('express');
const helmet = require('helmet');
const compression = require('compression');
const cookieParser = require('cookie-parser');
const cfg = require('./config');
const { loadUser, originGuard } = require('./middleware/auth');

// Captura erros síncronos/assíncronos que escapam do middleware de erro do Express
// (Express só trata erros passados para `next(err)`). No serverless, uma rejeição
// não tratada faz a Vercel responder com HTML 500/504, que o frontend interpreta
// como o erro genérico "Não foi possível concluir a ação.". Registrar aqui garante
// que o erro real apareça nos logs do Vercel para diagnóstico.
process.on('unhandledRejection', (reason) => {
  console.error('UNHANDLED_REJECTION:', reason && reason.stack ? reason.stack : reason);
});
process.on('uncaughtException', (err) => {
  console.error('UNCAUGHT_EXCEPTION:', err && err.stack ? err.stack : err);
});

const app = express();
app.set('trust proxy', Number(process.env.TRUST_PROXY) || 0);

app.disable('x-powered-by');
app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: false,
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:', 'https:'],
      frameSrc: [cfg.gamesFrameSrc()],
      connectSrc: ["'self'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      frameAncestors: ["'none'"]
    }
  }
}));
app.use(compression());
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use(originGuard);
app.use(loadUser);

app.use('/api/auth', require('./routes/auth'));
app.use('/api/games', require('./routes/games'));
app.use('/api/games', require('./routes/reviews'));
app.use('/api/games', require('./routes/gamedb').player);
app.use('/api/categories', require('./routes/categories'));
app.use('/api/studio/projects/:id/db', require('./routes/gamedb').studio);
app.use('/api/studio', require('./routes/studio'));
app.use('/api/me', require('./routes/me'));
app.use('/api/dm', require('./routes/dm'));
app.use('/api/social', require('./routes/social'));
app.use('/api/admin', require('./routes/admin'));
app.use('/media', require('./routes/media'));

// DIAGNÓSTICO TEMPORÁRIO (remova após o teste): testa o wrapper db.js
// com consultas representativas de cada área. Retorna 200 sempre.
app.get('/api/diag/db-probe', async (req, res) => {
  const pool = require('./db');
  const results = {};
  const tests = [
    ['select-simple', "SELECT id, username FROM users LIMIT 5", []],
    ['select-with-param', "SELECT id FROM users WHERE username = $1", ['Stryxx']],
    ['select-join', `SELECT g.id, g.name, c.name AS category FROM games g LEFT JOIN categories c ON c.id = g.category_id LIMIT 5`, []],
    ['select-count', "SELECT COUNT(*)::int AS n FROM users", []],
    ['update-returning', "UPDATE users SET verified = verified WHERE id = (SELECT id FROM users LIMIT 1) RETURNING id, verified", []],
    ['insert-returning', "INSERT INTO categories (name, slug) VALUES ('__probe__', '__probe__') RETURNING id, name, slug", []],
    ['delete-returning', "DELETE FROM categories WHERE slug = '__probe__' RETURNING id", []],
    ['insert-onconflict', "INSERT INTO user_follows (follower_id, followed_id) VALUES ((SELECT id FROM users LIMIT 1), (SELECT id FROM users LIMIT 1)) ON CONFLICT DO NOTHING RETURNING 1", []],
    ['delete-follow', "DELETE FROM user_follows WHERE follower_id = (SELECT id FROM users LIMIT 1) AND followed_id = (SELECT id FROM users LIMIT 1) RETURNING 1", []]
  ];
  for (const [name, sql, params] of tests) {
    try {
      const r = await pool.query(sql, params);
      results[name] = { ok: true, rowCount: r.rowCount, rows: r.rows.length };
    } catch (e) {
      results[name] = { ok: false, error: e.message.slice(0, 200) };
    }
  }
  res.json({ ok: true, results });
});

app.get('/api/health', async (req, res) => {
  const out = { ok: true, env: { publicUrl: cfg.publicUrl, dbSsl: process.env.DB_SSL }, checks: {} };
  try {
    const db = require('./suparest');
    out.checks.db = { ok: true };
    // Testa uma consulta real à tabela users (a que o loadUser usa)
    const n = await db.countUsers();
    out.checks.users = { ok: true, rows: n };
  } catch (e) {
    out.ok = false;
    out.checks.db = { ok: false, error: e.message, code: e.code };
  }
  // Auth: mostra se há cookie e se o usuário foi carregado
  out.checks.auth = { hasCookie: Boolean(req.cookies && req.cookies['obv_session']), user: req.user ? req.user.username : null };
  res.json(out);
});

app.use('/api', (req, res) => res.status(404).json({ error: 'Rota não encontrada.' }));

const pub = path.join(__dirname, '../../public');
const page = (file) => (req, res) => res.sendFile(path.join(pub, file));
app.get('/games/:slug', page('game.html'));
app.get('/play/:slug', page('player.html'));
app.get('/login', page('login.html'));
app.get('/studio', page('studio.html'));
app.get('/admin', page('admin.html'));
app.get('/library', page('library.html'));
app.get('/jogos', page('jogos.html'));
app.get('/buscar', page('buscar.html'));
app.get('/mensagens', page('dm.html'));
app.get('/seguindo', page('seguindo.html'));
app.get('/configuracoes', page('settings.html'));
app.get('/u/:username', page('perfil.html'));
app.get('/perfil/:username', page('perfil.html'));
app.use(express.static(pub, { maxAge: '1h' }));

app.use((err, req, res, next) => {
  if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'Arquivo maior que o limite permitido.' });
  // Erros do body-parser (JSON inválido, corpo grande demais) são do cliente, não do servidor.
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Corpo da requisição inválido.' });
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Requisição grande demais.' });
  console.error(err);
  res.status(500).json({ error: 'Erro interno do servidor.' });
});

if (require.main === module) {
  app.listen(cfg.port, () => console.log(`OBVILION em ${cfg.publicUrl}`));
}

module.exports = app;
