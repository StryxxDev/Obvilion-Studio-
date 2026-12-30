// Sobe a plataforma (3000) e o servidor de jogos (3001) juntos, para uso local.
require('dotenv').config();
const { spawn } = require('child_process');
const path = require('path');

const children = ['server.js', 'gameServer.js'].map((file) =>
  spawn(process.execPath, [path.join(__dirname, file)], {
    stdio: 'inherit',
    cwd: path.join(__dirname, '..'),
    env: process.env
  })
);

const stop = () => children.forEach((c) => {
  try { c.kill('SIGTERM'); } catch { /* já saiu */ }
});
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
children.forEach((c) => c.on('exit', (code) => {
  if (code) {
    stop();
    process.exitCode = code || 1;
  }
}));
