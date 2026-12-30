const TABS = [
  ['aparencia', 'Aparência', 'sparkles'],
  ['ferramentas', 'Ferramentas', 'terminal'],
  ['conta', 'Conta', 'user'],
  ['sobre', 'Sobre a OBS', 'scroll']
];
// Guia do site (aba "Sobre a OBS"): cada tópico abre e fecha; também aparece na busca.
const GUIDE = [
  { id: 'oque', title: 'O que é a OBS', kw: 'obvilion studio plataforma sobre inicio apresentacao',
    text: 'A Obvilion Studio é uma plataforma de jogos para navegador com hospedagem integrada. Você joga o que outras pessoas publicaram e, se quiser, cria, edita e publica os seus próprios jogos, tudo sem instalar nada.',
    go: ['Ir para o Início', '/'] },
  { id: 'navegar', title: 'Como navegar', kw: 'menu barra dock atalho teclado inicio studio jogos buscar ajustes',
    steps: [
      'A barra flutuante de baixo leva a Início, Studio, Jogos, Ajustes e Buscar (a lupa fica por último).',
      'No Início ficam os destaques e o "Continuar jogando".',
      'Atalhos de teclado (se estiverem ligados): tecla / abre a Busca e tecla , abre as Configurações.',
      'A barra incomoda? Em Aparência dá para esconder ao rolar ou deixar só os ícones.'
    ] },
  { id: 'jogar', title: 'Como jogar', kw: 'abrir jogo tela cheia player categoria ordenar lista',
    steps: [
      'Abra a aba Jogos e escolha uma categoria. O botão de ordenar muda a lista (recentes, mais jogados, melhor avaliados ou nome).',
      'Toque num jogo para ver a página dele e use Jogar para abrir.',
      'Dentro do jogo há botões de tela cheia e de reiniciar. Se a tela cheia do aparelho não funcionar, use a tecla Esc para sair do modo ampliado.',
      'Quer abrir sempre em tela cheia? Ligue "Tela cheia ao jogar" na aba Conta.'
    ],
    go: ['Abrir Jogos', '/jogos'] },
  { id: 'achar', title: 'Achar e guardar jogos', kw: 'buscar procurar favoritos biblioteca historico meus jogos coracao avaliar nota estrela denunciar',
    steps: [
      'Use Buscar para procurar pelo nome do jogo.',
      'Na página de um jogo, Favoritar guarda ele em Meus jogos (ícone de coração no topo).',
      'Meus jogos também mostra o seu histórico, para voltar de onde parou.',
      'Você pode deixar uma nota e um comentário. Algo errado? Use Denunciar e a moderação analisa.'
    ],
    go: ['Abrir Buscar', '/buscar'] },
  { id: 'conta', title: 'Conta e login', kw: 'entrar cadastro criar conta sair perfil senha usuario',
    steps: [
      'Dá para jogar sem conta, mas favoritos, histórico, avaliações e o Studio pedem login.',
      'Crie a conta em Entrar, com e-mail e senha ou com o botão Continuar com Discord. Para sair, use o ícone de saída no topo ou o botão Sair em Ajustes > Conta.',
      'Para criar jogos, a conta precisa ter pelo menos 2 dias. Ao criar o primeiro jogo você vira desenvolvedor.'
    ],
    go: ['Entrar', '/login'] },
  { id: 'studio', title: 'Studio: criar um jogo', kw: 'studio criar aplicacao novo projeto modelo template desenvolvedor zip',
    steps: [
      'Abra o Studio. A lista de aplicações fica à esquerda; as suas aparecem em Publicados e Em desenvolvimento.',
      'Toque em Nova aplicação e siga os 4 passos: nome, categoria, modelo e descrição. Escolher a categoria filtra os modelos (Aventura, Ação, Corrida, Plataforma, Terror, Simulação, Estratégia, Casual, Arcade e Puzzle).',
      'Isso já cria a versão 1.0.0 em rascunho, pronta para editar.',
      'Cada aplicação tem as abas Editor, Terminal, Logs, Versões e Ajustes.',
      'Já tem um jogo pronto? Envie um ZIP na aba Versões.'
    ],
    go: ['Abrir Studio', '/studio'] },
  { id: 'editor', title: 'Editor, prévia e terminal', kw: 'editor codigo salvar ctrl s previa executar terminal comandos rascunho',
    steps: [
      'No Editor, escolha o arquivo, edite e salve com Ctrl+S (ou o botão Salvar).',
      'Executar mostra a prévia ao vivo ao lado do código.',
      'Versões publicadas são somente leitura. Para mexer, use Criar rascunho, que copia a versão para editar.',
      'O terminal não é um shell de verdade: ele só mexe nos arquivos do projeto. Digite help para ver os comandos (ls, tree, cat, grep, find, touch, cp, mv, rm e outros). Comandos que alteram arquivos só funcionam em rascunhos.',
      'Se o assistente de IA estiver ativado no servidor, o botão dele aparece no editor. Ele só responde e nunca altera seus arquivos.'
    ] },
  { id: 'publicar', title: 'Publicar e voltar versões', kw: 'publicar versao rascunho restaurar capa banner imagem changelog logs',
    steps: [
      'Na aba Versões, escolha o rascunho e toque em Publicar. Ele passa a ser a versão pública do jogo.',
      'Errou? Restaurar traz uma versão anterior de volta com um clique.',
      'Em Ajustes do projeto você troca nome, descrição, categoria, capa e banner (PNG, JPG ou WEBP, até 3 MB).',
      'A aba Logs mostra o histórico de arquivos, versões e comandos do terminal.'
    ] },
  { id: 'ranking', title: 'Banco de dados e ranking', kw: 'ranking placar pontuacao banco dados salvar progresso sdk integracao',
    text: 'Cada jogo tem um banco de dados próprio. Em Studio, abra o projeto, vá em Ajustes e procure Banco de dados e ranking. Lá você define as regras do ranking, vê os dados salvos e encontra o passo a passo para ligar o seu jogo.' },
  { id: 'personalizar', title: 'Personalizar o site', kw: 'configuracoes ajustes tema backup exportar importar restaurar padroes preferencias',
    steps: [
      'Aparência: tema, tamanho do texto, densidade, contraste, animações, fundo e cartões.',
      'Ferramentas: fonte do editor, numeração de linhas e fonte do terminal.',
      'Conta: perfil, ordem padrão dos jogos, tela cheia, vibração, atalhos e backup.',
      'Use a busca no topo desta página para achar qualquer opção pelo nome ou pela função.',
      'As preferências ficam salvas neste navegador. Para levar para outro aparelho, use Exportar e Importar em Backup. Restaurar padrões volta tudo ao início.'
    ] },
  { id: 'seguranca', title: 'Segurança e limites', kw: 'seguranca privacidade limite cota gb codigo publico admin moderador',
    steps: [
      'Cada jogo roda na sua própria origem, então um jogo não lê os dados de outro.',
      'Rascunhos nunca são públicos. A prévia usa um link que expira em 2 horas.',
      'Cada desenvolvedor tem 1 GB de espaço.',
      'Todo código de um jogo no navegador pode ser lido por quem joga. Não coloque senhas ou chaves dentro do jogo.',
      'Administradores e moderadores têm o painel Admin (escudo no topo) para destacar ou suspender jogos.'
    ] }
];

const ON_OFF = [['on', 'Ligado'], ['off', 'Desligado']];

// tipo "seg": botões segmentados; tipo "switch": liga/desliga ("on"/"off")
const SETTINGS = [
  { tab: 'aparencia', key: 'theme', label: 'Tema', desc: 'Escuro, claro ou o mesmo do seu aparelho.', kw: 'cor modo noite dia claro escuro automatico', opts: [['dark', 'Escuro'], ['light', 'Claro'], ['auto', 'Automático']] },
  { tab: 'aparencia', key: 'text', label: 'Tamanho do texto', desc: 'Aumenta as letras em todo o site.', kw: 'fonte letra leitura zoom', opts: [['normal', 'Normal'], ['large', 'Grande'], ['xlarge', 'Extra']] },
  { tab: 'aparencia', key: 'density', label: 'Densidade', desc: 'Compacta mostra mais conteúdo na tela.', kw: 'espaco espacamento compacto', opts: [['comfy', 'Confortável'], ['compact', 'Compacta']] },
  { tab: 'aparencia', key: 'contrast', label: 'Alto contraste', desc: 'Bordas e textos secundários mais fortes.', kw: 'acessibilidade visao legibilidade', opts: [['normal', 'Normal'], ['high', 'Alto']] },
  { tab: 'aparencia', key: 'motion', label: 'Animações', desc: 'Reduza para desligar movimentos e transições.', kw: 'movimento transicao reduzir', opts: [['on', 'Ligadas'], ['off', 'Reduzidas']] },
  { tab: 'aparencia', key: 'grid', label: 'Grade no fundo', desc: 'Linhas finas decorativas no topo das páginas.', kw: 'fundo linhas', type: 'switch' },
  { tab: 'aparencia', key: 'glow', label: 'Brilho no fundo', desc: 'Luz suave atrás do conteúdo.', kw: 'fundo luz gradiente', type: 'switch' },

  { tab: 'conta', key: 'sortdef', label: 'Ordem padrão dos jogos', desc: 'Como a lista de Jogos abre.', kw: 'ordenar lista recentes populares nome nota', opts: [['recent', 'Recentes'], ['popular', 'Populares'], ['rating', 'Nota'], ['name', 'Nome']] },
  { tab: 'aparencia', key: 'cardsize', label: 'Tamanho dos cartões', desc: 'Capas menores mostram mais jogos por linha.', kw: 'capas grade lista miniatura', opts: [['s', 'Pequeno'], ['m', 'Médio'], ['l', 'Grande']] },
  { tab: 'aparencia', key: 'cardrate', label: 'Nota nos cartões', desc: 'Mostra a estrela de avaliação em cada jogo.', kw: 'avaliacao estrela', type: 'switch' },
  { tab: 'aparencia', key: 'cardcat', label: 'Categoria nos cartões', desc: 'Mostra a etiqueta de categoria em cada jogo.', kw: 'etiqueta tag genero', type: 'switch' },
  { tab: 'conta', key: 'autofull', label: 'Tela cheia ao jogar', desc: 'Abre o jogo já ocupando a tela toda.', kw: 'player fullscreen maximizar', type: 'switch' },

  { tab: 'aparencia', key: 'docklabels', label: 'Nomes na barra flutuante', desc: 'Desligue para deixar só os ícones.', kw: 'dock menu navegacao rotulos texto icones', type: 'switch' },
  { tab: 'aparencia', key: 'dockhide', label: 'Esconder a barra ao rolar', desc: 'Some ao rolar para baixo e volta ao rolar para cima.', kw: 'dock menu navegacao automatico', type: 'switch' },
  { tab: 'conta', key: 'haptics', label: 'Vibração ao tocar', desc: 'Vibra de leve ao usar a barra (se o aparelho permitir).', kw: 'toque celular haptico feedback', type: 'switch' },
  { tab: 'conta', key: 'shortcuts', label: 'Atalhos de teclado', desc: 'Tecla / abre a busca e tecla , abre as configurações.', kw: 'teclado atalho tecla', type: 'switch' },

  { tab: 'ferramentas', key: 'codesize', label: 'Fonte do editor', desc: 'Tamanho do código no editor do Studio.', kw: 'codigo studio texto letra', opts: [['s', 'Pequena'], ['m', 'Média'], ['l', 'Grande'], ['xl', 'Extra']] },
  { tab: 'ferramentas', key: 'lines', label: 'Numeração de linhas', desc: 'Mostra os números na lateral do editor.', kw: 'editor codigo studio gutter', type: 'switch' },
  { tab: 'ferramentas', key: 'termsize', label: 'Fonte do terminal', desc: 'Tamanho do texto no terminal do Studio.', kw: 'console comandos studio letra', opts: [['s', 'Pequena'], ['m', 'Média'], ['l', 'Grande']] },
  { tab: 'conta', key: 'backup', label: 'Backup das configurações', desc: 'Salve num arquivo para levar a outro aparelho ou navegador.', kw: 'exportar importar salvar baixar arquivo json transferir copiar', type: 'backup' },
  { tab: 'conta', key: 'account', label: 'Conta', desc: 'Seu perfil, seus jogos e a saída da conta.', kw: 'login entrar sair usuario perfil', type: 'account' }
];

const norm = (t) => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const state = { tab: TABS.some(([id]) => '#' + id === location.hash) ? location.hash.slice(1) : 'aparencia', q: '' };
let account;

function segmented(item) {
  const cur = loadPrefs()[item.key];
  const seg = el('div', 'seg');
  seg.setAttribute('role', 'group');
  seg.setAttribute('aria-label', item.label);
  for (const [value, text] of item.opts) {
    const b = el('button', '', text);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(cur === value));
    b.addEventListener('click', () => {
      savePref(item.key, value);
      for (const o of seg.children) o.setAttribute('aria-pressed', String(o === b));
      toast(item.label + ': ' + text + '.');
    });
    seg.append(b);
  }
  return seg;
}

function toggle(item) {
  const b = el('button', 'switch');
  b.type = 'button';
  b.setAttribute('role', 'switch');
  b.setAttribute('aria-label', item.label);
  b.setAttribute('aria-checked', String(loadPrefs()[item.key] === 'on'));
  b.append(el('i'));
  b.addEventListener('click', () => {
    const next = b.getAttribute('aria-checked') !== 'true';
    savePref(item.key, next ? 'on' : 'off');
    b.setAttribute('aria-checked', String(next));
    toast(item.label + ': ' + (next ? 'ligado' : 'desligado') + '.');
  });
  return b;
}

function accountBox() {
  const box = el('div', 'set-acct-body', 'Verificando…');
  if (!account) account = api('/auth/me').catch(() => null);
  account.then((user) => {
    box.replaceChildren();
    if (!user) {
      const a = el('a', 'btn small', 'Entrar');
      a.href = '/login?next=' + encodeURIComponent(location.pathname);
      box.append(a);
      return;
    }
    box.append(el('strong', 'set-user', user.username));
    const lib = withIcon('heart', 'Meus jogos', 'bghost', true);
    lib.href = '/library';
    box.append(lib);
    if (user.role === 'admin' || user.role === 'moderator') {
      const adm = withIcon('shield', 'Admin', 'bghost', true);
      adm.href = '/admin';
      box.append(adm);
    }
    const out = withIcon('logout', 'Sair', 'bghost');
    out.addEventListener('click', async () => {
      await api('/auth/logout', { method: 'POST' }).catch(() => {});
      location.reload();
    });
    box.append(out);
  });
  return box;
}

const notify = (msg) => toast(msg);

// valores aceitos por opção, para validar um arquivo importado
function isValid(key, value) {
  if (typeof value !== 'string') return false;
  const s = SETTINGS.find((x) => x.key === key);
  if (!s) return false;
  return s.type === 'switch' ? value === 'on' || value === 'off' : !!s.opts && s.opts.some(([v]) => v === value);
}

function backupBox() {
  const box = el('div', 'set-acct-body');
  const exp = withIcon('arrow', 'Exportar', 'bghost');
  exp.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(loadPrefs(), null, 2)], { type: 'application/json' });
    const a = el('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'obvilion-configuracoes.json';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    notify('Arquivo exportado');
  });
  const imp = withIcon('upload', 'Importar', 'bghost');
  const file = el('input');
  file.type = 'file';
  file.accept = 'application/json,.json';
  file.hidden = true;
  imp.addEventListener('click', () => file.click());
  file.addEventListener('change', async () => {
    const f = file.files[0];
    file.value = '';
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      const next = { ...loadPrefs() };
      let n = 0;
      for (const k of Object.keys(PREF_DEFAULTS)) {
        if (isValid(k, data[k])) { next[k] = data[k]; n++; }
      }
      if (!n) throw new Error('vazio');
      storePrefs(next);
      paint();
      notify(n + ' configurações importadas');
    } catch {
      notify('Arquivo inválido. Use um arquivo exportado por aqui.');
    }
  });
  box.append(exp, imp, file);
  return box;
}

function guideItem(g, open, showChip) {
  const d = el('details', 'guide-item');
  d.id = 'guia-' + g.id;
  d.open = open;
  const sum = el('summary', 'guide-sum');
  const t = el('strong', '', g.title);
  sum.append(t);
  if (showChip) sum.append(el('span', 'set-chip', 'Sobre a OBS'));
  sum.append(icon('arrow', 16));
  d.append(sum);
  const body = el('div', 'guide-body');
  if (g.text) body.append(el('p', '', g.text));
  if (g.steps) {
    const ol = el('ol');
    for (const t of g.steps) ol.append(el('li', '', t));
    body.append(ol);
  }
  if (g.go) {
    const a = withIcon('arrow', g.go[0], 'bghost', true);
    a.href = g.go[1];
    body.append(a);
  }
  d.append(body);
  return d;
}

function guideCard(items, firstOpen, showChip) {
  const card = el('div', 'set-card guide');
  items.forEach((g, i) => card.append(guideItem(g, firstOpen && i === 0, showChip)));
  return card;
}

function row(item, showTab) {
  const r = el('div', 'set-item');
  const text = el('div', 'set-text');
  const title = el('strong', '', item.label);
  text.append(title);
  if (showTab) text.append(el('span', 'set-chip', TABS.find(([id]) => id === item.tab)[1]));
  text.append(el('p', '', item.desc));
  const ctl = item.type === 'switch' ? toggle(item) : item.type === 'account' ? accountBox() : item.type === 'backup' ? backupBox() : segmented(item);
  r.append(text, ctl);
  return r;
}

function paint() {
  const q = norm(state.q.trim());
  const list = q
    ? SETTINGS.filter((s) => norm([s.label, s.desc, s.kw, TABS.find(([id]) => id === s.tab)[1]].join(' ')).includes(q))
    : SETTINGS.filter((s) => s.tab === state.tab);
  const guide = q
    ? GUIDE.filter((g) => norm([g.title, g.kw, g.text || '', (g.steps || []).join(' '), 'sobre a obs guia ajuda como usar'].join(' ')).includes(q))
    : [];
  const weight = (x) => (x.key === 'account' ? 0 : x.key === 'backup' ? 2 : 1);
  if (!q) list.sort((a, b) => weight(a) - weight(b));
  const nodes = [];
  if (!q && state.tab === 'sobre') {
    const intro = el('div', 'guide-intro');
    intro.append(el('strong', '', 'Guia da Obvilion Studio'), el('p', '', 'Toque num tópico para abrir. Aqui está o essencial para jogar, criar e ajustar o site.'));
    nodes.push(intro, guideCard(GUIDE, true, false));
  } else {
    if (list.length) {
      const card = el('div', 'set-card');
      card.append(...list.map((s) => row(s, !!q)));
      nodes.push(card);
    }
    if (guide.length) nodes.push(guideCard(guide, guide.length === 1 && !list.length, true));
  }
  $('#set-body').replaceChildren(...nodes);
  $('#set-empty').hidden = nodes.length > 0;
  $('#set-tabs').classList.toggle('is-off', !!q);
  for (const b of $('#set-tabs').children) {
    b.setAttribute('aria-selected', String(!q && b.dataset.id === state.tab));
    b.tabIndex = b.getAttribute('aria-selected') === 'true' ? 0 : -1;
  }
}

(() => {
  $('.big-search .icon').replaceWith(icon('search', 20));
  const tabs = $('#set-tabs');
  for (const [id, label, ic] of TABS) {
    const b = el('button');
    b.append(icon(ic, 20), el('span', '', label));
    b.type = 'button';
    b.setAttribute('role', 'tab');
    b.dataset.id = id;
    b.addEventListener('click', () => {
      state.tab = id;
      state.q = '';
      $('#set-q').value = '';
      history.replaceState(null, '', '#' + id);
      paint();
    });
    tabs.append(b);
  }
  tabs.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const i = TABS.findIndex(([id]) => id === state.tab);
    const n = (i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length;
    tabs.children[n].click();
    tabs.children[n].focus();
  });
  $('#set-q').addEventListener('input', (e) => { state.q = e.target.value; paint(); });
  $('#set-reset').addEventListener('click', () => {
    resetPrefs();
    paint();
    notify('Configurações restauradas');
  });
  paint();
})();
