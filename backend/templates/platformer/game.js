// Salto Cósmico: plataforma com física, fases geradas por semente, moedas, espinhos e inimigos.
// Controles: setas/AD + espaço (pular), ou os botões na tela. Pise nos inimigos para derrotá-los.
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
const scoreEl = document.getElementById('score');
const infoEl = document.getElementById('info');

let W = 0;
let H = 0;
function resize() { W = canvas.width = innerWidth; H = canvas.height = innerHeight; }
addEventListener('resize', resize);
resize();

const TILE = 40;
const ROWS = 14;
const GRAV = 1900;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const keys = {};
const touch = { left: false, right: false, jump: false };
let state = 'menu';
let level = 0;
let lives = 3;
let score = 0;
let best = 0;
let grid = [];
let cols = 0;
let enemies = [];
let player;
let cam = 0;
let coinsLeft = 0;
let bannerT = 0;
let parts = [];

function makeRng(seed) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

async function sendScore(value) {
  try { if (typeof Obvilion !== 'undefined') await Obvilion.submitScore(value); }
  catch (err) { console.log('Pontuação não enviada:', err.message); }
}

// 0 vazio, 1 chão, 2 moeda, 3 espinho, 4 bandeira
function buildLevel(n) {
  const rng = makeRng(777 + n * 131);
  cols = 80 + n * 25;
  grid = Array.from({ length: ROWS }, () => new Uint8Array(cols));
  enemies = [];
  coinsLeft = 0;
  let ground = 10;
  let c = 0;
  const fillColumn = (x, top) => { for (let r = top; r < ROWS; r++) grid[r][x] = 1; };
  const putCoin = (x, r) => { if (r >= 0 && r < ROWS && grid[r][x] === 0) { grid[r][x] = 2; coinsLeft++; } };
  while (c < 8) { fillColumn(c, ground); c++; }
  while (c < cols - 10) {
    const kind = rng();
    const len = 3 + Math.floor(rng() * 5);
    if (kind < 0.22) {
      const gap = 2 + Math.floor(rng() * (n > 0 ? 2 : 1));
      for (let i = 0; i < gap; i++) { putCoin(c + i, ground - 3 + (i === 1 ? -1 : 0)); }
      c += gap;
      for (let i = 0; i < 4; i++) { fillColumn(c + i, ground); }
      c += 4;
    } else if (kind < 0.4) {
      const next = clamp(ground + (rng() < 0.5 ? -1 : 1), 8, 11);
      ground = next;
      for (let i = 0; i < len; i++) fillColumn(c + i, ground);
      const pl = 3 + Math.floor(rng() * 2);
      const pr = ground - 3;
      for (let i = 0; i < pl; i++) { grid[pr][c + 1 + i] = 1; putCoin(c + 1 + i, pr - 1); }
      c += len;
    } else if (kind < 0.55 && c > 14) {
      for (let i = 0; i < len; i++) fillColumn(c + i, ground);
      grid[ground - 1][c + Math.floor(len / 2)] = 3;
      c += len;
    } else {
      for (let i = 0; i < len; i++) { fillColumn(c + i, ground); if (rng() < 0.5) putCoin(c + i, ground - 1); }
      if (len >= 5 && rng() < 0.6 + n * 0.1) enemies.push({ x: (c + 2) * TILE, y: (ground - 1) * TILE + 12, w: 28, h: 28, vx: -50 - n * 12, dead: 0 });
      c += len;
    }
  }
  while (c < cols) { fillColumn(c, ground); c++; }
  grid[ground - 1][cols - 4] = 4;
  grid[ground - 2][cols - 4] = 4;
  player = { x: 2 * TILE, y: (10 - 1) * TILE - 34, w: 26, h: 34, vx: 0, vy: 0, on: false, coyote: 0, buffer: 0, face: 1, hurt: 0, cp: 2 * TILE };
  cam = 0;
  parts = [];
  bannerT = 2;
}

function tileAt(px, py) {
  const c = Math.floor(px / TILE);
  const r = Math.floor(py / TILE);
  if (c < 0 || c >= cols) return 1;
  if (r < 0) return 0;
  if (r >= ROWS) return 0;
  return grid[r][c];
}

function solidBox(x, y, w, h) {
  return tileAt(x, y) === 1 || tileAt(x + w, y) === 1 || tileAt(x, y + h) === 1 || tileAt(x + w, y + h) === 1
    || tileAt(x, y + h / 2) === 1 || tileAt(x + w, y + h / 2) === 1;
}

function newGame() {
  level = 0; lives = 3; score = 0;
  buildLevel(0);
  state = 'play';
}

function die() {
  lives--;
  parts.push(...Array.from({ length: 18 }, () => ({ x: player.x + 13, y: player.y + 17, vx: (Math.random() - 0.5) * 420, vy: -Math.random() * 400, life: 0.8 })));
  if (lives <= 0) { state = 'over'; best = Math.max(best, score); sendScore(score); return; }
  player.x = player.cp; player.y = 8 * TILE; player.vx = 0; player.vy = 0; player.hurt = 1.4;
}

function update(dt) {
  parts.forEach((p) => { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 900 * dt; p.life -= dt; });
  parts = parts.filter((p) => p.life > 0);
  bannerT = Math.max(0, bannerT - dt);
  if (state !== 'play') return;
  const p = player;
  const dir = (keys.ArrowRight || keys.d || touch.right ? 1 : 0) - (keys.ArrowLeft || keys.a || touch.left ? 1 : 0);
  const jumpHeld = keys[' '] || keys.ArrowUp || keys.w || touch.jump;
  p.vx += (dir * 250 - p.vx) * Math.min(1, dt * (p.on ? 14 : 7));
  if (dir) p.face = dir;
  p.coyote = p.on ? 0.1 : p.coyote - dt;
  p.buffer = jumpHeld ? (p.buffer > 0 ? p.buffer - dt : (p.wasHeld ? 0 : 0.12)) : 0;
  p.wasHeld = jumpHeld;
  if (p.buffer > 0 && p.coyote > 0) { p.vy = -760; p.on = false; p.coyote = 0; p.buffer = 0; }
  if (!jumpHeld && p.vy < -260) p.vy = -260;
  p.vy = Math.min(900, p.vy + GRAV * dt);
  p.hurt = Math.max(0, p.hurt - dt);

  let nx = p.x + p.vx * dt;
  if (!solidBox(nx, p.y, p.w, p.h)) p.x = nx; else p.vx = 0;
  p.x = Math.max(0, p.x);
  let ny = p.y + p.vy * dt;
  p.on = false;
  if (!solidBox(p.x, ny, p.w, p.h)) p.y = ny;
  else {
    if (p.vy > 0) { p.y = Math.floor((ny + p.h) / TILE) * TILE - p.h - 0.01; p.on = true; }
    else p.y = (Math.floor(ny / TILE) + 1) * TILE + 0.01;
    p.vy = 0;
  }
  if (p.on && Math.floor(p.x / TILE) > Math.floor(p.cp / TILE) + 12 && tileAt(p.x, p.y + p.h + 2) === 1) p.cp = p.x;

  // moedas, espinhos e bandeira
  for (const [ox, oy] of [[0, 0], [p.w, 0], [0, p.h], [p.w, p.h], [p.w / 2, p.h / 2]]) {
    const c = Math.floor((p.x + ox) / TILE);
    const r = Math.floor((p.y + oy) / TILE);
    if (c < 0 || c >= cols || r < 0 || r >= ROWS) continue;
    const t = grid[r][c];
    if (t === 2) { grid[r][c] = 0; score += 10; coinsLeft--; scoreEl.textContent = 'Pontos: ' + score; }
    else if (t === 3 && p.hurt <= 0) { die(); return; }
    else if (t === 4) { score += 100 + lives * 25; level++; scoreEl.textContent = 'Pontos: ' + score; if (level >= 3) { state = 'won'; best = Math.max(best, score); sendScore(score); return; } buildLevel(level); return; }
  }
  if (p.y > ROWS * TILE + 80) die();

  for (const e of enemies) {
    if (e.dead) { e.dead -= dt; continue; }
    e.x += e.vx * dt;
    const ahead = e.vx < 0 ? e.x - 2 : e.x + e.w + 2;
    if (tileAt(ahead, e.y + e.h / 2) === 1 || tileAt(ahead, e.y + e.h + 6) !== 1) e.vx *= -1;
    if (p.x < e.x + e.w && p.x + p.w > e.x && p.y < e.y + e.h && p.y + p.h > e.y) {
      if (p.vy > 120 && p.y + p.h - e.y < 22) { e.dead = 0.4; p.vy = -420; score += 50; scoreEl.textContent = 'Pontos: ' + score; }
      else if (p.hurt <= 0) { die(); return; }
    }
  }
  enemies = enemies.filter((e) => e.dead >= 0);
  cam = clamp(p.x - W * 0.35, 0, Math.max(0, cols * TILE - W));
  infoEl.textContent = 'Fase ' + (level + 1) + '/3  ' + '♥'.repeat(Math.max(0, lives));
}

function draw() {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#0b0a2a'); g.addColorStop(1, '#2a1250');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 40; i++) { ctx.fillStyle = 'rgba(255,255,255,' + (0.2 + (i % 5) * 0.1) + ')'; ctx.fillRect(((i * 97) % W + W - cam * 0.05 % W) % W, (i * 53) % (H * 0.6), 2, 2); }
  const oy = Math.max(0, H - ROWS * TILE) / 2 + 0;
  ctx.save();
  ctx.translate(-Math.floor(cam), oy);
  const c0 = Math.max(0, Math.floor(cam / TILE));
  const c1 = Math.min(cols - 1, c0 + Math.ceil(W / TILE) + 1);
  for (let r = 0; r < ROWS; r++) {
    for (let c = c0; c <= c1; c++) {
      const t = grid[r][c];
      if (!t) continue;
      const x = c * TILE;
      const y = r * TILE;
      if (t === 1) {
        ctx.fillStyle = r > 0 && grid[r - 1][c] === 1 ? '#3a2a6e' : '#5b43b8';
        ctx.fillRect(x, y, TILE, TILE);
        if (!(r > 0 && grid[r - 1][c] === 1)) { ctx.fillStyle = '#7cf0c0'; ctx.fillRect(x, y, TILE, 6); }
      } else if (t === 2) { ctx.fillStyle = '#ffd24a'; ctx.beginPath(); ctx.arc(x + 20, y + 20 + Math.sin(performance.now() / 200 + c) * 3, 8, 0, Math.PI * 2); ctx.fill(); }
      else if (t === 3) { ctx.fillStyle = '#ff5d6c'; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(x + i * 13, y + TILE); ctx.lineTo(x + i * 13 + 7, y + 14); ctx.lineTo(x + i * 13 + 14, y + TILE); ctx.fill(); } }
      else if (t === 4) { ctx.fillStyle = '#fff'; ctx.fillRect(x + 18, y, 4, TILE); if (grid[r - 1] && grid[r - 1][c] !== 4) { ctx.fillStyle = '#7cf0c0'; ctx.fillRect(x + 22, y + 2, 20, 14); } }
    }
  }
  for (const e of enemies) {
    const squash = e.dead ? 0.35 : 1;
    ctx.fillStyle = '#ff7ac8'; ctx.fillRect(e.x, e.y + e.h * (1 - squash), e.w, e.h * squash);
    if (!e.dead) { ctx.fillStyle = '#0b0a17'; ctx.fillRect(e.x + 6, e.y + 8, 5, 6); ctx.fillRect(e.x + 17, e.y + 8, 5, 6); }
  }
  if (player && state !== 'menu' && (player.hurt <= 0 || Math.floor(player.hurt * 12) % 2 === 0)) {
    ctx.fillStyle = '#7c5cff'; ctx.fillRect(player.x, player.y, player.w, player.h);
    ctx.fillStyle = '#fff'; ctx.fillRect(player.x + (player.face > 0 ? 15 : 4), player.y + 8, 7, 7);
  }
  ctx.fillStyle = '#ffd24a';
  for (const q of parts) ctx.fillRect(q.x, q.y, 4, 4);
  ctx.restore();

  if (state === 'play') {
    ctx.fillStyle = 'rgba(255,255,255,.14)';
    const by = H - 70;
    for (const [x, label] of [[50, '◀'], [130, '▶'], [W - 60, '▲']]) { ctx.beginPath(); ctx.arc(x, by, 32, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#f4f2ff'; ctx.font = '700 24px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('◀', 50, by + 8); ctx.fillText('▶', 130, by + 8); ctx.fillText('▲', W - 60, by + 8);
    if (bannerT > 0) { ctx.font = '800 30px system-ui'; ctx.fillText('Fase ' + (level + 1), W / 2, H * 0.3); }
  } else {
    ctx.fillStyle = 'rgba(11,10,23,.74)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#f4f2ff'; ctx.textAlign = 'center';
    ctx.font = '800 34px system-ui';
    ctx.fillText(state === 'menu' ? 'Salto Cósmico' : state === 'won' ? 'Você venceu!' : 'Fim de jogo', W / 2, H / 2 - 30);
    ctx.font = '18px system-ui';
    if (state !== 'menu') ctx.fillText(score + ' pontos  ·  melhor ' + best, W / 2, H / 2 + 4);
    ctx.fillText('Toque ou pressione espaço para ' + (state === 'menu' ? 'começar' : 'jogar de novo'), W / 2, H / 2 + 36);
  }
}

function hitButtons(e, down) {
  const by = H - 70;
  const d = (x) => Math.hypot(e.clientX - x, e.clientY - by) < 44;
  if (d(50)) touch.left = down;
  else if (d(130)) touch.right = down;
  else if (d(W - 60)) touch.jump = down;
}
canvas.addEventListener('pointerdown', (e) => { if (state !== 'play') return newGame(); hitButtons(e, true); });
addEventListener('pointerup', () => { touch.left = touch.right = touch.jump = false; });
addEventListener('pointercancel', () => { touch.left = touch.right = touch.jump = false; });
addEventListener('keydown', (e) => {
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  keys[k] = true;
  if ((k === ' ' || k === 'Enter') && state !== 'play') newGame();
  if (k === ' ' || k.startsWith('Arrow')) e.preventDefault();
});
addEventListener('keyup', (e) => { keys[e.key.length === 1 ? e.key.toLowerCase() : e.key] = false; });

buildLevel(0);
let last = performance.now();
function loop(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
