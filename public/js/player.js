const slug = decodeURIComponent(location.pathname.split('/')[2] || '');
const player = $('#player');
const stage = $('#stage');
const cover = $('#cover');
let frame = null;
let timer = null;
let game = null;
let counted = false;
let session = null;
let gameOrigin = '';
let me = undefined;
let beat = null;

// Avisa o servidor, a cada 20 s, que alguém está jogando (alimenta "Jogando agora" no Studio).
function visitorId() {
  try {
    let v = sessionStorage.getItem('obv_visitor');
    if (!v) {
      v = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
      sessionStorage.setItem('obv_visitor', v);
    }
    return v;
  } catch {
    return 'anon' + Math.random().toString(36).slice(2, 12);
  }
}

function ping() {
  if (document.hidden) return;
  api('/games/' + encodeURIComponent(slug) + '/ping', { method: 'POST', json: { visitor: visitorId() } }).catch(() => {});
}

function startBeat() {
  if (beat) return;
  ping();
  beat = setInterval(ping, 20000);
}

function showError(text) {
  clearTimeout(timer);
  $('#spin').hidden = true;
  $('#msg').textContent = text;
  const actions = $('#cover-actions');
  const retry = el('button', 'btn small', 'Tentar de novo');
  retry.type = 'button';
  retry.addEventListener('click', start);
  const back = el('a', 'bsec', 'Voltar');
  back.href = '/games/' + encodeURIComponent(slug);
  actions.replaceChildren(retry, back);
  cover.hidden = false;
}

function start() {
  if (!game) return;
  cover.hidden = false;
  $('#spin').hidden = false;
  $('#msg').textContent = 'Carregando jogo';
  $('#cover-actions').replaceChildren();
  if (frame) frame.remove();
  frame = document.createElement('iframe');
  frame.title = game.name;
  frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-pointer-lock');
  frame.setAttribute('allow', 'fullscreen; autoplay; gamepad; accelerometer; gyroscope');
  frame.setAttribute('referrerpolicy', 'no-referrer');
  frame.addEventListener('load', () => {
    clearTimeout(timer);
    cover.hidden = true;
    frame.focus();
    startBeat();
    if (!counted) {
      counted = true;
      api('/games/' + encodeURIComponent(slug) + '/play', { method: 'POST' }).catch(() => {});
    }
  });
  api('/games/' + encodeURIComponent(slug) + '/session', { method: 'POST' }).then((r) => { session = r.session; }).catch(() => { session = null; });
  frame.src = game.play_url;
  stage.append(frame);
  timer = setTimeout(() => showError('O jogo demorou demais para carregar. Verifique sua conexão.'), 25000);
}

function isFull() {
  return document.fullscreenElement === player || player.classList.contains('pseudo');
}

async function toggleFull() {
  if (isFull()) {
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
    player.classList.remove('pseudo');
    return;
  }
  if (document.fullscreenEnabled && player.requestFullscreen) {
    try {
      await player.requestFullscreen();
      if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
      return;
    } catch {
      player.classList.add('pseudo');
      return;
    }
  }
  player.classList.add('pseudo');
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && player.classList.contains('pseudo')) player.classList.remove('pseudo');
});

function buildBar() {
  const bar = $('#bar');
  const back = withIcon('back', 'Sair', 'bghost', true);
  back.href = '/games/' + encodeURIComponent(slug);
  const title = el('h1', '', game.name);
  const restart = withIcon('restart', 'Reiniciar', 'bghost');
  restart.addEventListener('click', start);
  const full = withIcon('maximize', 'Tela cheia', 'bghost');
  full.addEventListener('click', toggleFull);
  bar.append(back, title, restart, full);
  const exit = withIcon('back', 'Sair da tela cheia', 'bghost pexit');
  exit.addEventListener('click', toggleFull);
  stage.append(exit);
}

(async () => {
  try {
    game = await api('/games/' + encodeURIComponent(slug));
    gameOrigin = new URL(game.play_url).origin;
    document.title = game.name + ' — Obvilion Studio';
    buildBar();
    start();
    if (loadPrefs().autofull === 'on') toggleFull();
  } catch (err) {
    $('#bar').append(el('h1', '', 'Obvilion Studio'));
    showError(err.status === 404 ? 'Jogo não encontrado ou indisponível.' : err.message);
  }
})();

function loginHint() {
  if ($('#login-hint')) return;
  const hint = el('div', 'toast');
  hint.id = 'login-hint';
  const a = el('a', '', 'Entre na sua conta');
  a.href = '/login?next=' + encodeURIComponent(location.pathname);
  hint.append(a, document.createTextNode(' para registrar sua pontuação.'));
  document.body.append(hint);
  setTimeout(() => hint.remove(), 6000);
}

async function handle(type, p) {
  const base = '/games/' + encodeURIComponent(slug);
  if (type === 'init') {
    if (me === undefined) me = await api('/auth/me').catch(() => null);
    return { user: me ? { username: me.username } : null, game: { slug } };
  }
  if (type === 'submitScore') {
    return api(base + '/leaderboard', { method: 'POST', json: { score: p.score, meta: p.meta, session } });
  }
  if (type === 'getLeaderboard') return api(base + '/leaderboard?limit=' + encodeURIComponent(Number(p.limit) || 10));
  if (type === 'saveSet') return api(base + '/saves/' + encodeURIComponent(String(p.key)), { method: 'PUT', json: { value: p.value } });
  if (type === 'saveGet') return api(base + '/saves/' + encodeURIComponent(String(p.key)));
  throw new Error('Comando desconhecido.');
}

window.addEventListener('message', async (e) => {
  if (!frame || e.source !== frame.contentWindow || e.origin !== gameOrigin) return;
  const d = e.data;
  if (!d || d.obv !== 1 || typeof d.id !== 'number' || typeof d.type !== 'string') return;
  const reply = (ok, payload) => e.source.postMessage(ok ? { obv: 1, id: d.id, ok: true, data: payload } : { obv: 1, id: d.id, ok: false, error: payload }, e.origin);
  try {
    reply(true, await handle(d.type, d.payload || {}));
  } catch (err) {
    if (err.status === 401) loginHint();
    reply(false, err.message);
  }
});
