// Modelos iniciais para "Nova aplicação" no Studio.
// Cada modelo é uma pasta em backend/templates/<id> com index.html, style.css e game.js.
const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, '..', '..', 'templates');

// category = slug de uma categoria (ver migração 001); null = aparece em todas.
const META = [
  { id: 'blank', name: 'Em branco', category: null, level: 'Fácil', description: 'Um laço de animação e um quadrado que segue o dedo.' },
  { id: 'dungeon', name: 'Masmorra', category: 'aventura', level: 'Avançado', description: 'Explore salas geradas ao acaso, ache a chave e fuja dos monstros.' },
  { id: 'shooter', name: 'Nave Defensora', category: 'acao', level: 'Avançado', description: 'Ondas de inimigos, power-ups e chefe final. Arraste para mover.' },
  { id: 'racer', name: 'Estrada Neon', category: 'corrida', level: 'Avançado', description: 'Corrida em pseudo-3D com trânsito, nitro e velocidade crescente.' },
  { id: 'platformer', name: 'Salto Cósmico', category: 'plataforma', level: 'Avançado', description: 'Plataforma com física, moedas, inimigos e 3 fases.' },
  { id: 'horror', name: 'Corredor Escuro', category: 'terror', level: 'Avançado', description: 'Labirinto às escuras com lanterna, pilhas e um perseguidor.' },
  { id: 'farm', name: 'Fazendinha', category: 'simulacao', level: 'Intermediário', description: 'Plante, regue, colha e venda. Ciclo de dias e melhorias.' },
  { id: 'tower', name: 'Defesa da Torre', category: 'estrategia', level: 'Avançado', description: 'Construa torres, segure 10 ondas e gerencie o ouro.' },
  { id: 'targets', name: 'Caça-alvos', category: 'casual', level: 'Fácil', description: 'Acerte círculos em 30 segundos e envie a pontuação.' },
  { id: 'snake', name: 'Cobrinha', category: 'arcade', level: 'Fácil', description: 'Clássico com setas ou deslize, pronto para ranking.' },
  { id: 'breakout', name: 'Quebra-blocos', category: 'arcade', level: 'Intermediário', description: 'Bolinha, blocos resistentes, power-ups e fases.' },
  { id: 'match3', name: 'Combo de Gemas', category: 'puzzle', level: 'Avançado', description: 'Troque gemas, faça combos em cascata e bata a meta.' }
];

const FILES = ['index.html', 'style.css', 'game.js'];
const TEMPLATES = {};
for (const m of META) {
  const dir = path.join(DIR, m.id);
  // Modelo sem pasta, ou com pasta vazia/incompleta: ignora em vez de derrubar o servidor na inicialização.
  if (!FILES.every((f) => fs.existsSync(path.join(dir, f)))) continue;
  const files = {};
  for (const f of FILES) files[f] = fs.readFileSync(path.join(dir, f), 'utf8');
  TEMPLATES[m.id] = { ...m, files };
}

function list() {
  return Object.values(TEMPLATES).map((t) => ({ id: t.id, name: t.name, description: t.description, category: t.category, level: t.level, files: Object.keys(t.files).length }));
}

module.exports = { TEMPLATES, list };
