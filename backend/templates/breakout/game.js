// Quebra-blocos: bolinha, blocos resistentes, power-ups e fases.
// Controles: arraste o dedo/mouse ou use as setas/AD. Toque ou espaço lança a bolinha.
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
const scoreEl = document.getElementById('score');
const infoEl = document.getElementById('info');

let W = 0;
let H = 0;
function resize() { W = canvas.width = innerWidth; H = canvas.height = innerHeight; }
addEventListener('resize', resize);
resize();

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const keys = {};
const COLS = 9;
const COLORS = ['#7cf0c0', '#6fd3ff', '#ffd24a', '#ff8a3d', '#ff4f7a'];
let state = 'menu';
let level = 1;
let score = 0;
let best = 0;
let lives = 3;
let paddle;
let balls = [];
let bricks = [];
let drops = [];
let parts = [];
let stuck = true;
let wideT = 0;
let slowT = 0;
let msg = '';
let msgT = 0;

async function sendScore(value) {
  try { if (typeof Obvilion !== 'undefined') await Obvilion.submitScore(value); }
  catch (err) { console.log('Pontuação não enviada:', err.message); }
}

const say = (t) => { msg = t; msgT = 1.6; };
const pattern = [
  (r, c) => true,
  (r, c) => (r + c) % 2 === 0,
  (r, c) => c % 2 === 0 || r === 0,
  (r, c) => Math.abs(c - 4) <= r,
  (r, c) => !(r === 2 && c > 1 && c < 7)
];

function buildBricks() {
  bricks = [];
  const rows = Math.min(8, 4 + Math.floor(level / 2));
  const bw = (W - 20) / COLS;
  const bh = 22;
  const p = pattern[(level - 1) % pattern.length];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < COLS; c++) {
      if (!p(r, c)) continue;
      const hp = r < Math.floor(level / 3) ? 3 : r < Math.floor(level / 2) + 1 ? 2 : 1;
      bricks.push({ x: 10 + c * bw, y: 80 + r * (bh + 4), w: bw - 4, h: bh, hp, max: hp, color: COLORS[r % COLORS.length] });
    }
  }
}

function resetBall() {
  stuck = true;
  balls = [{ x: paddle.x, y: paddle.y - 12, vx: 0, vy: 0, r: 7 }];
}

function newGame() {
  level = 1; score = 0; lives = 3; wideT = 0; slowT = 0; drops = []; parts = [];
  paddle = { x: W / 2, y: H - 70, w: 96, h: 14 };
  buildBricks();
  resetBall();
  state = 'play';
  scoreEl.textContent = 'Pontos: 0';
}

function launch() {
  if (!stuck) return;
  stuck = false;
  const a = -Math.PI / 2 + rand(-0.3, 0.3);
  const sp = 360 + level * 15;
  balls[0].vx = Math.cos(a) * sp;
  balls[0].vy = Math.sin(a) * sp;
}

function burst(x, y, color) {
  for (let i = 0; i < 8; i++) parts.push({ x, y, vx: rand(-140, 140), vy: rand(-160, 80), life: 0.5, color });
}

function hitBrick(b) {
  b.hp--;
  if (b.hp > 0) { score += 5; return; }
  score += 10 * b.max;
  burst(b.x + b.w / 2, b.y + b.h / 2, b.color);
  if (Math.random() < 0.16) drops.push({ x: b.x + b.w / 2, y: b.y, kind: ['wide', 'multi', 'slow', 'life'][Math.floor(Math.random() * 4)] });
}

function loseBall() {
  lives--;
  if (lives <= 0) { state = 'over'; best = Math.max(best, score); sendScore(score); return; }
  wideT = 0;
  resetBall();
  say('Vidas: ' + lives);
}

function update(dt) {
  parts.forEach((p) => { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 400 * dt; p.life -= dt; });
  parts = parts.filter((p) => p.life > 0);
  msgT = Math.max(0, msgT - dt);
  if (state !== 'play') return;
  const dir = (keys.ArrowRight || keys.d ? 1 : 0) - (keys.ArrowLeft || keys.a ? 1 : 0);
  paddle.x = clamp(paddle.x + dir * 560 * dt, paddle.w / 2, W - paddle.w / 2);
  wideT = Math.max(0, wideT - dt);
  slowT = Math.max(0, slowT - dt);
  paddle.w = wideT > 0 ? 150 : 96;
  paddle.x = clamp(paddle.x, paddle.w / 2, W - paddle.w / 2);

  if (stuck) { balls[0].x = paddle.x; balls[0].y = paddle.y - 12; }
  const k = slowT > 0 ? 0.65 : 1;
  for (const b of balls) {
    if (stuck) break;
    b.x += b.vx * dt * k; b.y += b.vy * dt * k;
    if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx); }
    if (b.x > W - b.r) { b.x = W - b.r; b.vx = -Math.abs(b.vx); }
    if (b.y < 60 + b.r) { b.y = 60 + b.r; b.vy = Math.abs(b.vy); }
    if (b.vy > 0 && b.y + b.r >= paddle.y && b.y - b.r <= paddle.y + paddle.h && b.x > paddle.x - paddle.w / 2 - 4 && b.x < paddle.x + paddle.w / 2 + 4) {
      const off = clamp((b.x - paddle.x) / (paddle.w / 2), -1, 1);
      const sp = Math.min(760, Math.hypot(b.vx, b.vy) * 1.015);
      const a = -Math.PI / 2 + off * 1.05;
      b.vx = Math.cos(a) * sp; b.vy = Math.sin(a) * sp; b.y = paddle.y - b.r;
    }
    for (const br of bricks) {
      if (br.hp <= 0) continue;
      const nx = clamp(b.x, br.x, br.x + br.w);
      const ny = clamp(b.y, br.y, br.y + br.h);
      const dx = b.x - nx;
      const dy = b.y - ny;
      if (dx * dx + dy * dy > b.r * b.r) continue;
      if (Math.abs(dx) > Math.abs(dy)) b.vx = dx > 0 ? Math.abs(b.vx) : -Math.abs(b.vx);
      else b.vy = dy > 0 ? Math.abs(b.vy) : -Math.abs(b.vy);
      hitBrick(br);
      break;
    }
  }
  bricks = bricks.filter((b) => b.hp > 0);
  if (!stuck) {
    balls = balls.filter((b) => b.y < H + 20);
    if (!balls.length) loseBall();
  }

  for (const d of drops) {
    d.y += 150 * dt;
    if (d.y > paddle.y - 6 && d.y < paddle.y + paddle.h + 14 && Math.abs(d.x - paddle.x) < paddle.w / 2 + 10) {
      d.got = true;
      if (d.kind === 'wide') { wideT = 12; say('Raquete larga!'); }
      if (d.kind === 'slow') { slowT = 10; say('Câmera lenta!'); }
      if (d.kind === 'life') { lives = Math.min(5, lives + 1); say('+1 vida'); }
      if (d.kind === 'multi' && balls.length < 6) {
        const src = balls[0];
        for (const a of [-0.5, 0.5]) { const sp = Math.hypot(src.vx, src.vy) || 400; const ang = Math.atan2(src.vy, src.vx) + a; balls.push({ x: src.x, y: src.y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, r: 7 }); }
        say('Bolas extras!');
      }
      score += 20;
    }
  }
  drops = drops.filter((d) => !d.got && d.y < H + 20);

  if (!bricks.length) {
    level++; score += 100 + lives * 25; drops = [];
    buildBricks(); resetBall(); say('Fase ' + level);
  }
  scoreEl.textContent = 'Pontos: ' + score;
  infoEl.textContent = 'Fase ' + level + '  ' + '♥'.repeat(Math.max(0, lives));
}

const DROP_STYLE = { wide: ['#6fd3ff', '↔'], multi: ['#ffd24a', '●'], slow: ['#b06cff', '⏱'], life: ['#5dff9a', '+'] };

function draw() {
  ctx.fillStyle = '#0b0a17'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255,255,255,.05)'; ctx.fillRect(0, 58, W, 2);
  for (const b of bricks) {
    ctx.globalAlpha = 0.45 + 0.55 * (b.hp / b.max);
    ctx.fillStyle = b.color; ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 5); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const d of drops) {
    const [col, ch] = DROP_STYLE[d.kind];
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(d.x, d.y, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#0b0a17'; ctx.font = '700 13px system-ui'; ctx.textAlign = 'center'; ctx.fillText(ch, d.x, d.y + 5);
  }
  for (const p of parts) { ctx.globalAlpha = Math.max(0, p.life * 2); ctx.fillStyle = p.color; ctx.fillRect(p.x, p.y, 4, 4); }
  ctx.globalAlpha = 1;
  if (paddle) { ctx.fillStyle = wideT > 0 ? '#6fd3ff' : '#7c5cff'; ctx.beginPath(); ctx.roundRect(paddle.x - paddle.w / 2, paddle.y, paddle.w, paddle.h, 7); ctx.fill(); }
  ctx.fillStyle = '#fff';
  for (const b of balls) { ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill(); }
  if (state === 'play' && stuck) { ctx.fillStyle = '#f4f2ff'; ctx.font = '700 18px system-ui'; ctx.textAlign = 'center'; ctx.fillText('Toque para lançar', W / 2, H / 2 + 80); }
  if (msgT > 0 && state === 'play') { ctx.fillStyle = '#ffd24a'; ctx.font = '800 22px system-ui'; ctx.textAlign = 'center'; ctx.fillText(msg, W / 2, H / 2 + 40); }
  if (state !== 'play') {
    ctx.fillStyle = 'rgba(11,10,23,.78)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#f4f2ff'; ctx.textAlign = 'center'; ctx.font = '800 34px system-ui';
    ctx.fillText(state === 'menu' ? 'Quebra-blocos' : 'Fim de jogo', W / 2, H / 2 - 30);
    ctx.font = '18px system-ui';
    if (state === 'over') ctx.fillText(score + ' pontos  ·  melhor ' + best + '  ·  fase ' + level, W / 2, H / 2 + 4);
    ctx.fillText('Toque ou pressione espaço para ' + (state === 'menu' ? 'jogar' : 'jogar de novo'), W / 2, H / 2 + 36);
  }
}

canvas.addEventListener('pointerdown', (e) => {
  if (state !== 'play') return newGame();
  paddle.x = clamp(e.clientX, paddle.w / 2, W - paddle.w / 2);
  launch();
});
canvas.addEventListener('pointermove', (e) => { if (state === 'play' && (e.buttons || e.pointerType === 'mouse')) paddle.x = clamp(e.clientX, paddle.w / 2, W - paddle.w / 2); });
addEventListener('keydown', (e) => {
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  keys[k] = true;
  if (k === ' ' || k === 'Enter') { e.preventDefault(); if (state !== 'play') newGame(); else launch(); }
  if (k.startsWith('Arrow')) e.preventDefault();
});
addEventListener('keyup', (e) => { keys[e.key.length === 1 ? e.key.toLowerCase() : e.key] = false; });

paddle = { x: W / 2, y: H - 70, w: 96, h: 14 };
buildBricks();
resetBall();
let last = performance.now();
function loop(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
