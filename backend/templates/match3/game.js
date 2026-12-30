// Combo de Gemas: troque duas gemas vizinhas para alinhar 3 ou mais. Combos em cascata valem mais.
// Bata a meta de pontos de cada fase antes de acabarem os movimentos. Toque em duas gemas ou deslize.
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
const scoreEl = document.getElementById('score');
const infoEl = document.getElementById('info');

let W = 0;
let H = 0;
let cell = 44;
let ox = 0;
let oy = 100;
function resize() {
  W = canvas.width = innerWidth; H = canvas.height = innerHeight;
  cell = Math.floor(Math.min((W - 16) / N, (H - 190) / N));
  ox = Math.floor((W - cell * N) / 2);
  oy = Math.floor(Math.max(90, (H - cell * N) / 2));
}

const N = 8;
const COLORS = ['#ff4f7a', '#ffb23d', '#ffe34d', '#4de08c', '#4db8ff', '#b06cff'];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (t) => 1 - Math.pow(1 - t, 3);

let state = 'menu';
let phase = 'idle';
let board = [];
let level = 1;
let score = 0;
let best = 0;
let levelScore = 0;
let moves = 0;
let goal = 0;
let sel = null;
let combo = 0;
let idle = 0;
let hint = null;
let parts = [];
let pops = [];
let swapA = null;
let swapB = null;
let swapT = 0;
let swapBack = false;
let clearT = 0;
let fallT = 0;
let down = null;

async function sendScore(value) {
  try { if (typeof Obvilion !== 'undefined') await Obvilion.submitScore(value); }
  catch (err) { console.log('Pontuação não enviada:', err.message); }
}

const rnd = (n) => Math.floor(Math.random() * n);
const gem = (gx, gy, color) => ({ color, gx, gy, x: gx, y: gy, ty: gy, clear: false, special: false });

function matchesAt(grid, x, y) {
  const c = grid[y][x] && grid[y][x].color;
  if (c === undefined) return false;
  const h = (x >= 2 && grid[y][x - 1] && grid[y][x - 2] && grid[y][x - 1].color === c && grid[y][x - 2].color === c);
  const v = (y >= 2 && grid[y - 1][x] && grid[y - 2][x] && grid[y - 1][x].color === c && grid[y - 2][x].color === c);
  return h || v;
}

function fillBoard() {
  const colors = Math.min(6, 4 + level);
  board = Array.from({ length: N }, () => new Array(N).fill(null));
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      let g;
      do { g = gem(x, y, rnd(colors)); board[y][x] = g; } while (matchesAt(board, x, y));
    }
  }
  if (!findMove()) fillBoard();
}

function findMove() {
  const test = (x1, y1, x2, y2) => {
    const a = board[y1][x1];
    const b = board[y2][x2];
    board[y1][x1] = b; board[y2][x2] = a;
    const ok = matchesAnywhere();
    board[y1][x1] = a; board[y2][x2] = b;
    return ok;
  };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (x + 1 < N && test(x, y, x + 1, y)) return [[x, y], [x + 1, y]];
    if (y + 1 < N && test(x, y, x, y + 1)) return [[x, y], [x, y + 1]];
  }
  return null;
}

function matchesAnywhere() {
  return findGroups().length > 0;
}

function findGroups() {
  const marked = new Set();
  for (let y = 0; y < N; y++) {
    let run = 1;
    for (let x = 1; x <= N; x++) {
      if (x < N && board[y][x] && board[y][x - 1] && board[y][x].color === board[y][x - 1].color) run++;
      else { if (run >= 3) for (let k = 1; k <= run; k++) marked.add(y * N + (x - k)); run = 1; }
    }
  }
  for (let x = 0; x < N; x++) {
    let run = 1;
    for (let y = 1; y <= N; y++) {
      if (y < N && board[y][x] && board[y - 1][x] && board[y][x].color === board[y - 1][x].color) run++;
      else { if (run >= 3) for (let k = 1; k <= run; k++) marked.add((y - k) * N + x); run = 1; }
    }
  }
  return [...marked];
}

function startLevel() {
  goal = 400 + level * 350;
  moves = 20 + Math.min(10, level * 2);
  levelScore = 0; combo = 0; sel = null; phase = 'idle'; idle = 0; hint = null;
  fillBoard();
}

function newGame() {
  level = 1; score = 0;
  startLevel();
  state = 'play';
  scoreEl.textContent = 'Pontos: 0';
}

function trySwap(a, b) {
  if (phase !== 'idle') return;
  if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) !== 1) return;
  swapA = a; swapB = b; swapT = 0; swapBack = false; phase = 'swap'; sel = null; hint = null;
  const ga = board[a.y][a.x];
  const gb = board[b.y][b.x];
  board[a.y][a.x] = gb; board[b.y][b.x] = ga;
  ga.gx = b.x; ga.gy = b.y; gb.gx = a.x; gb.gy = a.y;
}

function resolve() {
  const groups = findGroups();
  if (!groups.length) {
    combo = 0;
    if (levelScore >= goal) { phase = 'won'; score += 200 + moves * 30; best = Math.max(best, score); scoreEl.textContent = 'Pontos: ' + score; return; }
    if (moves <= 0) { phase = 'lost'; best = Math.max(best, score); sendScore(score); return; }
    if (!findMove()) { fillBoard(); }
    phase = 'idle'; idle = 0;
    return;
  }
  combo++;
  const gain = groups.length * 10 * combo;
  score += gain; levelScore += gain;
  scoreEl.textContent = 'Pontos: ' + score;
  let sx = 0; let sy = 0;
  for (const id of groups) {
    const g = board[Math.floor(id / N)][id % N];
    g.clear = true; sx += g.x; sy += g.y;
    for (let i = 0; i < 4; i++) parts.push({ x: ox + (g.x + 0.5) * cell, y: oy + (g.y + 0.5) * cell, vx: (Math.random() - 0.5) * 260, vy: (Math.random() - 0.7) * 260, life: 0.5, color: COLORS[g.color] });
  }
  pops.push({ x: ox + (sx / groups.length + 0.5) * cell, y: oy + (sy / groups.length + 0.5) * cell, t: 0.9, text: '+' + gain + (combo > 1 ? ' x' + combo : '') });
  phase = 'clear'; clearT = 0;
}

function collapse() {
  const colors = Math.min(6, 4 + level);
  for (let x = 0; x < N; x++) {
    let write = N - 1;
    for (let y = N - 1; y >= 0; y--) {
      const g = board[y][x];
      if (g && !g.clear) { board[write][x] = g; g.gx = x; g.gy = write; if (write !== y) g.ty = write; write--; }
    }
    let spawn = -1;
    for (let y = write; y >= 0; y--) { const g = gem(x, y, rnd(colors)); g.y = spawn--; g.ty = y; board[y][x] = g; }
  }
  phase = 'fall'; fallT = 0;
}

function update(dt) {
  parts.forEach((p) => { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 600 * dt; p.life -= dt; });
  parts = parts.filter((p) => p.life > 0);
  pops.forEach((p) => { p.t -= dt; p.y -= 26 * dt; });
  pops = pops.filter((p) => p.t > 0);
  if (state !== 'play') return;
  if (phase === 'swap') {
    swapT += dt / 0.18;
    const ga = board[swapB.y][swapB.x];
    const gb = board[swapA.y][swapA.x];
    const k = ease(Math.min(1, swapT));
    ga.x = swapA.x + (swapB.x - swapA.x) * k; ga.y = swapA.y + (swapB.y - swapA.y) * k;
    gb.x = swapB.x + (swapA.x - swapB.x) * k; gb.y = swapB.y + (swapA.y - swapB.y) * k;
    if (swapT >= 1) {
      ga.x = ga.gx; ga.y = ga.gy; gb.x = gb.gx; gb.y = gb.gy; ga.ty = ga.gy; gb.ty = gb.gy;
      if (!swapBack) {
        if (findGroups().length) { moves--; resolve(); }
        else {
          swapBack = true; swapT = 0;
          const a = board[swapA.y][swapA.x]; const b = board[swapB.y][swapB.x];
          board[swapA.y][swapA.x] = b; board[swapB.y][swapB.x] = a;
          a.gx = swapB.x; a.gy = swapB.y; b.gx = swapA.x; b.gy = swapA.y;
          const t = swapA; swapA = swapB; swapB = t;
        }
      } else phase = 'idle';
    }
  } else if (phase === 'clear') {
    clearT += dt / 0.22;
    if (clearT >= 1) { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (board[y][x] && board[y][x].clear) board[y][x] = null; collapse(); }
  } else if (phase === 'fall') {
    let moving = false;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const g = board[y][x];
      if (!g) continue;
      if (g.y < g.gy) { g.y = Math.min(g.gy, g.y + dt * 14); moving = true; }
    }
    if (!moving) resolve();
  } else if (phase === 'idle') {
    idle += dt;
    if (idle > 6 && !hint) hint = findMove();
  }
  infoEl.textContent = 'Fase ' + level + '  Mov ' + moves + '  Meta ' + Math.min(levelScore, goal) + '/' + goal;
}

function draw() {
  ctx.fillStyle = '#0b0a17'; ctx.fillRect(0, 0, W, H);
  if (!board.length) return;
  ctx.fillStyle = 'rgba(255,255,255,.06)'; ctx.beginPath(); ctx.roundRect(ox - 6, oy - 6, cell * N + 12, cell * N + 12, 14); ctx.fill();
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if ((x + y) % 2) { ctx.fillStyle = 'rgba(255,255,255,.035)'; ctx.fillRect(ox + x * cell, oy + y * cell, cell, cell); }
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const g = board[y][x];
    if (!g) continue;
    const px = ox + (g.x + 0.5) * cell;
    const py = oy + (g.y + 0.5) * cell;
    const s = g.clear ? 1 - clamp(clearT, 0, 1) : 1;
    const isHint = hint && ((hint[0][0] === x && hint[0][1] === y) || (hint[1][0] === x && hint[1][1] === y));
    ctx.save();
    ctx.translate(px, py);
    ctx.scale(s * (isHint ? 1 + Math.sin(performance.now() / 120) * 0.08 : 1), s * (isHint ? 1 + Math.sin(performance.now() / 120) * 0.08 : 1));
    ctx.fillStyle = COLORS[g.color];
    ctx.beginPath(); ctx.roundRect(-cell * 0.38, -cell * 0.38, cell * 0.76, cell * 0.76, cell * 0.22); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.roundRect(-cell * 0.28, -cell * 0.3, cell * 0.3, cell * 0.14, 6); ctx.fill();
    ctx.restore();
  }
  if (sel) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect(ox + sel.x * cell + 3, oy + sel.y * cell + 3, cell - 6, cell - 6, 10); ctx.stroke(); }
  for (const p of parts) { ctx.globalAlpha = Math.max(0, p.life * 2); ctx.fillStyle = p.color; ctx.fillRect(p.x, p.y, 4, 4); }
  ctx.globalAlpha = 1;
  for (const p of pops) { ctx.globalAlpha = clamp(p.t * 1.5, 0, 1); ctx.fillStyle = '#fff'; ctx.font = '800 20px system-ui'; ctx.textAlign = 'center'; ctx.fillText(p.text, p.x, p.y); }
  ctx.globalAlpha = 1;
  const by = oy + cell * N + 24;
  ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(ox, by, cell * N, 10);
  ctx.fillStyle = '#7cf0c0'; ctx.fillRect(ox, by, cell * N * clamp(levelScore / goal, 0, 1), 10);
  ctx.fillStyle = '#f4f2ff'; ctx.font = '700 14px system-ui'; ctx.textAlign = 'center';
  ctx.fillText('Movimentos: ' + moves + '   Meta: ' + goal, W / 2, by + 34);

  const overlay = state !== 'play' ? state : phase === 'won' || phase === 'lost' ? phase : '';
  if (overlay) {
    ctx.fillStyle = 'rgba(11,10,23,.8)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#f4f2ff'; ctx.textAlign = 'center'; ctx.font = '800 32px system-ui';
    ctx.fillText(overlay === 'menu' ? 'Combo de Gemas' : overlay === 'won' ? 'Fase ' + level + ' completa!' : 'Sem movimentos', W / 2, H / 2 - 30);
    ctx.font = '18px system-ui';
    if (overlay !== 'menu') ctx.fillText(score + ' pontos  ·  melhor ' + best, W / 2, H / 2 + 4);
    ctx.fillText('Toque para ' + (overlay === 'menu' ? 'jogar' : overlay === 'won' ? 'a próxima fase' : 'jogar de novo'), W / 2, H / 2 + 36);
  }
}

function cellAt(e) {
  const x = Math.floor((e.clientX - ox) / cell);
  const y = Math.floor((e.clientY - oy) / cell);
  return x >= 0 && y >= 0 && x < N && y < N ? { x, y } : null;
}

canvas.addEventListener('pointerdown', (e) => {
  if (state !== 'play') return newGame();
  if (phase === 'lost') return newGame();
  if (phase === 'won') { level++; startLevel(); return; }
  if (phase !== 'idle') return;
  const c = cellAt(e);
  if (!c) return;
  down = { c, x: e.clientX, y: e.clientY };
  if (sel && Math.abs(sel.x - c.x) + Math.abs(sel.y - c.y) === 1) { trySwap(sel, c); down = null; }
  else sel = c;
});
canvas.addEventListener('pointermove', (e) => {
  if (!down || phase !== 'idle') return;
  const dx = e.clientX - down.x;
  const dy = e.clientY - down.y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < cell * 0.45) return;
  const t = Math.abs(dx) > Math.abs(dy) ? { x: down.c.x + Math.sign(dx), y: down.c.y } : { x: down.c.x, y: down.c.y + Math.sign(dy) };
  const from = down.c;
  down = null;
  if (t.x >= 0 && t.y >= 0 && t.x < N && t.y < N) trySwap(from, t);
});
addEventListener('pointerup', () => { down = null; });
addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && state !== 'play') { e.preventDefault(); newGame(); } });

addEventListener('resize', resize);
resize();
fillBoard();
levelScore = 0; goal = 750; moves = 22;
let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
