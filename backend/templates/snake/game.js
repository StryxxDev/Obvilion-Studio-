// Cobrinha: use as setas do teclado ou deslize o dedo na tela.
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
const scoreEl = document.getElementById('score');
const COLS = 20;
const ROWS = 20;
let cell = 20;
let snake, dir, food, score, alive, acc;

function resize() {
  canvas.width = innerWidth;
  canvas.height = innerHeight;
  cell = Math.floor(Math.min(innerWidth, innerHeight - 80) / COLS);
}
addEventListener('resize', resize);
resize();

function reset() {
  snake = [{ x: 10, y: 10 }, { x: 9, y: 10 }, { x: 8, y: 10 }];
  dir = { x: 1, y: 0 };
  score = 0;
  alive = true;
  acc = 0;
  scoreEl.textContent = 'Pontos: 0';
  placeFood();
}

function placeFood() {
  do {
    food = { x: Math.floor(Math.random() * COLS), y: Math.floor(Math.random() * ROWS) };
  } while (snake.some((s) => s.x === food.x && s.y === food.y));
}

function turn(x, y) {
  if (!alive) return reset();
  if (x === -dir.x && y === -dir.y) return;
  dir = { x, y };
}

addEventListener('keydown', (e) => {
  const map = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
  if (map[e.key]) { e.preventDefault(); turn(...map[e.key]); }
});

let sx = 0;
let sy = 0;
addEventListener('pointerdown', (e) => { sx = e.clientX; sy = e.clientY; });
addEventListener('pointerup', (e) => {
  const dx = e.clientX - sx;
  const dy = e.clientY - sy;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return turn(dir.x, dir.y);
  if (Math.abs(dx) > Math.abs(dy)) turn(dx > 0 ? 1 : -1, 0);
  else turn(0, dy > 0 ? 1 : -1);
});

async function gameOver() {
  alive = false;
  try {
    await Obvilion.submitScore(score);
  } catch (err) {
    console.log('Pontuação não enviada:', err.message);
  }
}

function step() {
  const head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
  if (head.x < 0 || head.y < 0 || head.x >= COLS || head.y >= ROWS || snake.some((s) => s.x === head.x && s.y === head.y)) return gameOver();
  snake.unshift(head);
  if (head.x === food.x && head.y === food.y) {
    score += 10;
    scoreEl.textContent = 'Pontos: ' + score;
    placeFood();
  } else snake.pop();
}

function draw() {
  ctx.fillStyle = '#0b0a17';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const ox = Math.floor((canvas.width - cell * COLS) / 2);
  const oy = Math.floor((canvas.height - cell * ROWS) / 2) + 20;
  ctx.fillStyle = '#14122a';
  ctx.fillRect(ox, oy, cell * COLS, cell * ROWS);
  ctx.fillStyle = '#ff5d8f';
  ctx.fillRect(ox + food.x * cell + 2, oy + food.y * cell + 2, cell - 4, cell - 4);
  snake.forEach((s, i) => {
    ctx.fillStyle = i ? '#3de0b5' : '#ffffff';
    ctx.fillRect(ox + s.x * cell + 1, oy + s.y * cell + 1, cell - 2, cell - 2);
  });
  if (!alive) {
    ctx.fillStyle = 'rgba(11,10,23,.7)';
    ctx.fillRect(ox, oy, cell * COLS, cell * ROWS);
    ctx.fillStyle = '#f4f2ff';
    ctx.font = '700 26px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('Fim! ' + score + ' pontos', canvas.width / 2, canvas.height / 2);
    ctx.font = '16px system-ui';
    ctx.fillText('Toque para jogar de novo', canvas.width / 2, canvas.height / 2 + 30);
  }
}

reset();
let last = performance.now();
function loop(now) {
  const dt = (now - last) / 1000;
  last = now;
  acc += dt;
  while (acc > 0.11) { acc -= 0.11; if (alive) step(); }
  draw();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
