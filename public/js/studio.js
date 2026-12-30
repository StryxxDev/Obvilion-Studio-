const root = $('#studio');
document.body.classList.add('studio-page');

function field(label, input) {
  const l = el('label', 'field', label);
  l.append(input);
  return l;
}

function input(attrs) {
  const i = document.createElement(attrs.tag || 'input');
  for (const [k, v] of Object.entries(attrs)) if (k !== 'tag') i.setAttribute(k, v);
  return i;
}

function slugify(s) {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
}

function nextVersion(versions) {
  if (!versions.length) return '1.0.0';
  const top = versions.map((v) => v.version.split('.').map(Number)).sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]).pop();
  return `${top[0]}.${top[1]}.${top[2] + 1}`;
}

const statusLabel = { draft: 'Rascunho', published: 'Publicada', archived: 'Anterior', unpublished: 'Despublicado', suspended: 'Suspenso' };
const statusTag = (s) => el('span', 'tag st-' + s, statusLabel[s] || s);

const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* sem armazenamento */ } }
};

// Janela de confirmação no mesmo estilo da janela de publicar (substitui confirm/prompt do navegador).
// field: { label, value, placeholder, pattern, match }  match = texto que precisa ser digitado igual.
function askDialog({ title, text, ok = 'Confirmar', danger = false, field: f }) {
  return new Promise((resolve) => {
    const dlg = el('dialog', 'dialog pub-dialog');
    dlg.setAttribute('aria-labelledby', 'ask-title');
    const form = el('form', 'pub-body');
    form.noValidate = true;
    form.append(Object.assign(el('h2', '', title), { id: 'ask-title' }));
    if (text) form.append(el('p', 'muted', text));
    let inp = null;
    if (f) {
      inp = input({ name: 'v', value: f.value || '', placeholder: f.placeholder || '', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
      form.append(field(f.label, inp));
    }
    const cancel = el('button', 'bsec', 'Cancelar');
    cancel.type = 'button';
    const go = el('button', danger ? 'btn danger' : 'btn', ok);
    go.type = 'submit';
    const actions = el('div', 'pub-actions');
    actions.append(cancel, go);
    form.append(actions);
    dlg.append(form);
    document.body.append(dlg);

    const valid = () => {
      if (!inp) return true;
      const v = inp.value.trim();
      if (f.match !== undefined) return v === f.match;
      if (f.pattern) return new RegExp('^(?:' + f.pattern + ')$').test(v);
      return v.length > 0;
    };
    const check = () => { go.disabled = !valid(); };
    let result = null;
    if (inp) inp.addEventListener('input', check);
    check();
    cancel.addEventListener('click', () => dlg.close());
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!valid()) return;
      result = inp ? inp.value.trim() : true;
      dlg.close();
    });
    dlg.addEventListener('close', () => { dlg.remove(); resolve(result); });
    dlg.showModal();
    (inp || go).focus();
    if (inp) inp.select();
  });
}

// mantém ?app= e ?tab= na barra de endereço: recarregar a página volta para o mesmo lugar
function syncUrl() {
  try {
    const u = new URL(location.href);
    if (ws && ws.project && selected === ws.project.id) {
      u.searchParams.set('app', ws.project.id);
      u.searchParams.set('tab', ws.tab);
    } else {
      u.searchParams.delete('app');
      u.searchParams.delete('tab');
    }
    history.replaceState(null, '', u);
  } catch { /* ambiente sem history */ }
}

const pendencias = (p) => [!p.cover_url && 'capa', !(p.description || '').trim() && 'descrição', !p.category_id && 'categoria'].filter(Boolean);

let me = null;
let projects = [];
let sideSearch = null;
let sideQuery = '';
let ws = null;
let selected = null;
let sideList = null;
let mainEl = null;

const accountWait = () => {
  if (!me || me.role === 'admin' || !me.created_at) return 0;
  const t = new Date(me.created_at).getTime();
  if (Number.isNaN(t)) return 0;
  return Math.max(0, 2 * 864e5 - (Date.now() - t));
};

function dirtyEditors() {
  return ws ? [...ws.editors.values()].some((e) => e.isDirty()) : false;
}

function canLeave() {
  if (ws && ws.formDirty) return confirm('Há alterações não salvas nos ajustes do jogo. Sair mesmo assim?');
  return !dirtyEditors() || confirm('Há alterações não salvas no editor. Sair mesmo assim?');
}

window.addEventListener('beforeunload', (e) => { if (dirtyEditors() || (ws && ws.formDirty)) e.preventDefault(); });

async function refreshProjects() {
  projects = await api('/studio/projects');
}

/* ------------------------------------------------------------------ */
/* Casca: lista de aplicações à esquerda, conteúdo à direita           */
/* ------------------------------------------------------------------ */
function buildShell() {
  const sx = el('div', 'sx');
  const side = el('aside', 'sx-side');
  side.setAttribute('aria-label', 'Aplicações');
  const add = withIcon('plus', 'Nova aplicação', 'btn small sx-new');
  add.addEventListener('click', () => { if (canLeave()) showNew(); });
  sideQuery = '';
  sideSearch = input({ type: 'search', placeholder: 'Buscar aplicação', 'aria-label': 'Buscar aplicação', class: 'sx-search', autocomplete: 'off' });
  sideSearch.hidden = true;
  sideSearch.addEventListener('input', () => { sideQuery = sideSearch.value.trim().toLowerCase(); paintSide(); });
  sideList = el('div', 'sx-apps');
  side.append(add, el('h2', '', 'Suas aplicações'), sideSearch, sideList);
  mainEl = el('section', 'sx-main');
  sx.append(side, mainEl);
  root.replaceChildren(sx);
}

function paintSide() {
  const home = el('button', 'sx-app');
  home.type = 'button';
  const av = el('span', 'av');
  av.append(icon('layers', 18));
  const meta = el('span', 'meta');
  meta.append(el('strong', '', 'Visão geral'), el('small', '', 'Resumo do Studio'));
  home.append(av, meta);
  home.setAttribute('aria-current', String(selected === 'home'));
  home.addEventListener('click', () => { if (canLeave()) showHome(); });
  sideSearch.hidden = projects.length < 6;
  const shown = sideQuery ? projects.filter((p) => p.name.toLowerCase().includes(sideQuery) || p.slug.toLowerCase().includes(sideQuery)) : projects;
  const items = shown.map((p) => {
    const b = el('button', 'sx-app');
    b.type = 'button';
    const a = el('span', 'av', p.name.charAt(0).toUpperCase());
    a.style.setProperty('--h', hue(p.name));
    const m = el('span', 'meta');
    m.append(el('strong', '', p.name), el('small', '', (p.status === 'published' ? `v${p.current_version}, ${statusLabel.published.toLowerCase()}` : statusLabel[p.status] || p.status) + (p.is_owner === false ? ' · ajudante' : '')));
    b.append(a, m, el('span', 'dot ' + p.status));
    b.setAttribute('aria-current', String(selected === p.id));
    b.addEventListener('click', () => { if (selected !== p.id && canLeave()) openApp(p.id); });
    return b;
  });
  const empty = sideQuery && !items.length ? [el('p', 'muted small sx-empty', 'Nenhuma aplicação encontrada.')] : [];
  sideList.replaceChildren(home, ...items, ...empty);
}

function leaveApp() {
  if (ws && ws.stop) ws.stop();
  if (ws && ws.dirtyTimer) clearInterval(ws.dirtyTimer);
  ws = null;
}

/* ------------------------------------------------------------------ */
/* Visão geral                                                         */
/* ------------------------------------------------------------------ */
function showHome() {
  leaveApp();
  selected = 'home';
  syncUrl();
  paintSide();
  const wrap = el('div', 'sx-hero');
  const hello = el('div', 'sx-welcome');
  hello.append(el('h1', '', projects.length ? 'Studio' : 'Crie sua primeira aplicação'),
    el('p', '', projects.length
      ? 'Escolha um jogo na lista de aplicações para editar, ajustar o ranking, enviar versões ou publicar.'
      : 'Comece por um modelo, edite no navegador e publique quando estiver pronto.'));
  const go = withIcon('plus', 'Nova aplicação', 'btn');
  go.addEventListener('click', () => showNew());
  hello.append(go);
  const last = projects.find((p) => p.id === store.get('studio:last'));
  if (last) {
    const again = el('button', 'bsec sx-continue', `Continuar em ${last.name}`);
    again.type = 'button';
    again.addEventListener('click', () => openApp(last.id));
    hello.append(again);
  }
  const plays = projects.reduce((n, p) => n + (p.play_count || 0), 0);
  const tile = (n, label) => { const t = el('div', 'sx-tile'); t.append(el('strong', '', String(n)), el('span', '', label)); return t; };
  const tiles = el('div', 'sx-tiles');
  tiles.append(tile(projects.length, 'aplicações'), tile(projects.filter((p) => p.status === 'published').length, 'publicadas'), tile(projects.filter((p) => p.status !== 'published').length, 'em desenvolvimento'), tile(plays, 'partidas'));
  wrap.append(hello, tiles);

  if (projects.length) {
    const box = el('div', 'panel sx-list');
    box.append(el('h2', '', 'Seus jogos'));
    const filters = [['', 'Todos'], ['published', 'Publicados'], ['draft', 'Em desenvolvimento']];
    let filter = '';
    const tools = el('div', 'log-tools');
    const rowsBox = el('div');
    const paintRows = () => {
      const list = projects.filter((p) => !filter || (filter === 'published' ? p.status === 'published' : p.status !== 'published'));
      if (!list.length) { rowsBox.replaceChildren(el('p', 'muted small sx-empty', 'Nenhum jogo nesse filtro.')); return; }
      rowsBox.replaceChildren(...list.map((p) => {
        const row = el('div', 'sx-row');
        const av = el('span', 'av', p.name.charAt(0).toUpperCase());
        const meta = el('span', 'meta');
        const falta = pendencias(p);
        const base = p.status === 'published' ? `v${p.current_version} · ${nf(p.play_count)} partidas` : 'Ainda não publicado';
        meta.append(el('strong', '', p.name), el('small', '', `${base} · atualizado ${timeAgo(p.updated_at)}${falta.length ? ' · falta: ' + falta.join(', ') : ''}`));
        const open = el('button', 'bsec', 'Abrir');
        open.type = 'button';
        open.setAttribute('aria-label', 'Abrir ' + p.name);
        open.addEventListener('click', () => openApp(p.id));
        row.append(av, meta, statusTag(p.status), open);
        return row;
      }));
    };
    if (projects.length > 3) {
      const chips = filters.map(([key, label]) => {
        const b = el('button', 'log-chip', label);
        b.type = 'button';
        b.setAttribute('aria-pressed', String(key === filter));
        b.addEventListener('click', () => { filter = key; chips.forEach((c, i) => c.setAttribute('aria-pressed', String(filters[i][0] === filter))); paintRows(); });
        return b;
      });
      tools.append(...chips);
      box.append(tools);
    }
    paintRows();
    box.append(rowsBox);
    wrap.append(box);
  }
  if (!projects.length) {
    const panel = el('div', 'panel');
    panel.append(el('h2', '', 'Comece por um modelo'));
    const grid = el('div', 'tpl-grid');
    api('/studio/templates').then((list) => {
      grid.append(...list.map((t) => {
        const b = el('button', 'tpl');
        b.type = 'button';
        b.append(el('strong', '', t.name), el('span', '', t.description));
        b.addEventListener('click', () => showNew(t.id));
        return b;
      }));
    }).catch(() => {});
    panel.append(grid);
    wrap.append(panel);
  }
  mainEl.replaceChildren(wrap);
}

/* ------------------------------------------------------------------ */
/* Nova aplicação                                                      */
/* ------------------------------------------------------------------ */
async function showNew(preset) {
  leaveApp();
  selected = 'new';
  syncUrl();
  paintSide();
  const [cats, tpls] = await Promise.all([api('/categories').catch(() => []), api('/studio/templates').catch(() => [])]);
  const wait = accountWait();
  const box = el('div', 'panel wizard');
  box.append(el('h1', '', 'Nova aplicação'), el('p', 'studio-intro', 'Quatro passos rápidos: nome, categoria, modelo e descrição. O Studio cria a primeira versão em rascunho com os arquivos prontos para editar.'));
  if (wait > 0) box.append(el('p', 'err', `Você poderá criar jogos em ${Math.ceil(wait / 36e5)} hora(s). A conta precisa ter pelo menos 2 dias.`));

  const name = input({ name: 'name', maxlength: 80, required: '', placeholder: 'Ex.: Cobrinha Neon' });
  const slug = input({ name: 'slug', maxlength: 60, required: '' });
  const desc = input({ tag: 'textarea', maxlength: 2000, placeholder: 'Conte em uma ou duas frases como se joga.' });
  const err = el('p', 'err');
  err.setAttribute('role', 'alert');

  // Categoria: "" = sem categoria (mostra todos os modelos); senão filtra os modelos dela.
  const bySlug = new Map(cats.map((c) => [c.slug, c]));
  let categoryId = '';
  let touchedCategory = false;
  let template = tpls.some((t) => t.id === preset) ? preset : '';
  const catBox = el('div', 'cat-picker');
  catBox.setAttribute('role', 'group');
  catBox.setAttribute('aria-label', 'Categoria do jogo');
  const catNote = el('p', 'muted small cat-note');
  const grid = el('div', 'tpl-grid');

  const paintCats = () => {
    const chips = [['', 'Todas', null]].concat(cats.map((c) => [String(c.id), c.name, c]));
    catBox.replaceChildren(...chips.map(([id, label]) => {
      const b = el('button', 'cat-chip', label);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(categoryId === id));
      b.addEventListener('click', () => {
        categoryId = id;
        touchedCategory = true;
        const cur = tpls.find((t) => t.id === template);
        if (cur && cur.category && id && bySlug.get(cur.category) && String(bySlug.get(cur.category).id) !== id) template = '';
        paintCats();
        paintTpl();
      });
      return b;
    }));
    const chosen = cats.find((c) => String(c.id) === categoryId);
    catNote.textContent = chosen ? `Categoria: ${chosen.name}. Abaixo aparecem só os modelos dela, mais o modelo em branco.` : 'Escolha uma categoria para filtrar os modelos. Você pode trocar depois em Ajustes.';
  };

  const paintTpl = () => {
    const chosen = cats.find((c) => String(c.id) === categoryId);
    const list = tpls.filter((t) => !chosen || !t.category || t.category === chosen.slug);
    if (!list.some((t) => t.id === template)) template = (list.find((t) => t.category) || list[0] || {}).id || '';
    if (!list.length) { grid.replaceChildren(el('p', 'muted', 'Nenhum modelo disponível.')); return; }
    grid.replaceChildren(...list.map((t) => {
      const b = el('button', 'tpl');
      b.type = 'button';
      b.setAttribute('aria-pressed', String(template === t.id));
      const head = el('div', 'tpl-head');
      head.append(el('strong', '', t.name), el('em', 'tpl-level', t.level || ''));
      const foot = el('div', 'tpl-foot');
      const catName = t.category && bySlug.get(t.category) ? bySlug.get(t.category).name : 'Qualquer categoria';
      foot.append(el('span', 'tag', catName));
      b.append(head, el('span', 'tpl-desc', t.description), foot);
      b.addEventListener('click', () => {
        template = t.id;
        // se o usuário ainda não escolheu categoria, acompanha a do modelo
        if (!touchedCategory && t.category && bySlug.get(t.category)) categoryId = String(bySlug.get(t.category).id);
        paintCats();
        paintTpl();
      });
      return b;
    }));
  };

  const submit = withIcon('rocket', 'Criar aplicação', 'btn');
  submit.type = 'submit';
  if (wait > 0) submit.disabled = true;
  const form = el('form', 'form wiz-form');
  form.noValidate = true;

  const step = (n, title, hint, ...content) => {
    const sec = el('section', 'wiz-step');
    const head = el('div', 'wiz-head');
    head.append(el('span', 'wiz-num', String(n)), el('div'));
    head.lastChild.append(el('strong', '', title), el('span', 'muted small', hint));
    sec.append(head, ...content);
    return sec;
  };
  const r = el('div', 'row2');
  r.append(field('Nome do jogo', name), field('Identificador (usado na URL)', slug));
  form.append(
    step(1, 'Nome', 'Como o jogo aparece para os jogadores.', r),
    step(2, 'Categoria', 'Ajuda os jogadores a achar seu jogo.', catBox, catNote),
    step(3, 'Modelo inicial', 'Um jogo pronto para você editar. Modelos avançados já vêm com fases, inimigos e pontuação.', grid),
    step(4, 'Descrição', 'Opcional, mas ajuda na página do jogo.', field('Descrição', desc)),
    err, submit
  );
  paintCats();
  paintTpl();

  let touched = false;
  slug.addEventListener('input', () => { touched = true; });
  name.addEventListener('input', () => { if (!touched) slug.value = slugify(name.value); });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    submit.disabled = true;
    err.textContent = '';
    try {
      const p = await api('/studio/projects', { method: 'POST', json: { name: name.value, slug: slug.value, description: desc.value, category_id: categoryId || null, template } });
      me = await api('/auth/me');
      await refreshProjects();
      toast('Aplicação criada');
      openApp(p.id, 'editor', p.version_id);
    } catch (ex) {
      err.textContent = ex.message;
      submit.disabled = false;
    }
  });
  box.append(form);
  mainEl.replaceChildren(box);
  name.focus();
}

/* ------------------------------------------------------------------ */
/* Espaço de trabalho de uma aplicação                                 */
/* ------------------------------------------------------------------ */
async function openApp(id, tabName = 'editor', versionId) {
  leaveApp();
  selected = id;
  store.set('studio:last', id);
  paintSide();
  mainEl.replaceChildren(el('p', 'muted', 'Carregando'));
  let versions;
  try {
    [versions] = await Promise.all([api(`/studio/projects/${id}/versions`), refreshProjects()]);
  } catch (ex) {
    if (selected === id) mainEl.replaceChildren(el('p', 'err', ex.message));
    return;
  }
  if (selected !== id) return; // o usuário já abriu outra coisa enquanto carregava
  paintSide();
  const project = projects.find((p) => p.id === id);
  if (!project) { mainEl.replaceChildren(el('p', 'err', 'Projeto não encontrado.')); return; }
  ws = { project, versions, version: null, tab: tabName, editors: new Map(), terms: new Map(), stop: null, tabSeq: 0, formDirty: false, dirtyTimer: null };
  ws.version = versions.find((v) => v.id === versionId) || versions.find((v) => v.status === 'draft') || versions[0] || null;
  renderWs();
}

function getEditor() {
  const v = ws.version;
  if (!v) return null;
  if (!ws.editors.has(v.id)) ws.editors.set(v.id, createEditor({ project: ws.project, version: v, editable: v.status === 'draft' }));
  return ws.editors.get(v.id);
}

function getTerm() {
  const v = ws.version;
  if (!v) return null;
  if (!ws.terms.has(v.id)) {
    const editor = getEditor();
    ws.terms.set(v.id, createTerminal({
      version: v, editable: v.status === 'draft', full: true,
      getFiles: () => editor.getFiles(),
      openFile: async (p) => { await setTab('editor'); return editor.openFile(p); },
      refresh: () => editor.refresh()
    }));
  }
  return ws.terms.get(v.id);
}

const TABS = [
  ['editor', 'code', 'Editor'],
  ['terminal', 'terminal', 'Terminal'],
  ['stats', 'chart', 'Estatísticas'],
  ['database', 'layers', 'Database'],
  ['versions', 'upload', 'Versões'],
  ['pedidos', 'user', 'Pedidos'],
  ['logs', 'scroll', 'Logs'],
  ['settings', 'settings', 'Ajustes']
];

function renderWs() {
  const { project, versions } = ws;
  const head = el('div', 'ws-head');
  head.append(el('h1', '', project.name), statusTag(project.status), el('span', 'fill'));
  if (versions.length) {
    const sel = input({ tag: 'select', 'aria-label': 'Versão em edição' });
    sel.append(...versions.map((v) => new Option(`v${v.version} (${(statusLabel[v.status] || v.status).toLowerCase()})`, v.id, false, ws.version && v.id === ws.version.id)));
    sel.addEventListener('change', () => {
      if (!canLeave()) { sel.value = ws.version ? ws.version.id : sel.value; return; }
      ws.version = versions.find((v) => v.id === sel.value);
      renderWs();
    });
    head.append(sel);
  }
  const isOwner = project.is_owner !== false;
  const target = isOwner ? publishTarget() : null;
  if (target) {
    head.append(iconButton('rocket', target.status === 'archived' ? 'Restaurar' : 'Publicar', () => openPublishDialog(target), 'btn small pub-btn'));
  } else if (versions.length && isOwner) {
    head.append(el('span', 'pub-state', 'Versão atual publicada'));
  }
  if (project.status === 'published') {
    const view = el('a', 'alink', 'Ver página pública');
    view.href = '/games/' + encodeURIComponent(project.slug);
    head.append(view);
  }

  const tabs = el('div', 'ws-tabs');
  tabs.setAttribute('role', 'tablist');
  tabs.setAttribute('aria-label', 'Seções da aplicação');
  for (const [key, ic, label] of TABS) {
    if (key === 'database' && !isOwner) continue; // ranking e dados salvos: só o dono (o servidor também bloqueia)
    const b = el('button');
    b.type = 'button';
    b.id = 'tab-' + key;
    b.dataset.tab = key;
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-controls', 'ws-panel');
    b.append(icon(ic, 16), el('span', '', label));
    b.addEventListener('click', () => setTab(key));
    tabs.append(b);
  }
  // setas, Home e End movem entre as abas
  tabs.addEventListener('keydown', (e) => {
    const list = [...tabs.querySelectorAll('button')];
    const i = list.indexOf(document.activeElement);
    if (i < 0) return;
    const to = { ArrowRight: (i + 1) % list.length, ArrowLeft: (i - 1 + list.length) % list.length, Home: 0, End: list.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    list[to].focus();
    setTab(list[to].dataset.tab);
  });
  // pontinho na aba Editor quando há alterações não salvas
  if (ws.dirtyTimer) clearInterval(ws.dirtyTimer);
  ws.dirtyTimer = setInterval(() => {
    const t = tabs.querySelector('[data-tab=editor]');
    if (t) t.classList.toggle('dirty', dirtyEditors());
  }, 700);
  // selo com pedidos recebidos aguardando resposta
  api('/studio/pedidos').then((r) => {
    const n = r.incoming.filter((x) => x.status === 'pending').length;
    const t = tabs.querySelector('[data-tab=pedidos]');
    if (t && n) t.append(el('em', 'tab-badge', String(n)));
  }).catch(() => {});
  const body = el('div', 'ws-body');
  body.id = 'ws-panel';
  body.setAttribute('role', 'tabpanel');
  ws.body = body;
  ws.tabsEl = tabs;
  mainEl.replaceChildren(head, tabs, body);
  setTab(ws.tab);
}

async function setTab(key) {
  if (!ws) return;
  if (ws.tab === 'settings' && key !== 'settings' && ws.formDirty) {
    const ok = await askDialog({
      title: 'Alterações não salvas',
      text: 'Há alterações não salvas nos ajustes do jogo. Sair mesmo assim?',
      ok: 'Sair sem salvar',
      danger: true
    });
    if (!ok) return;
    ws.formDirty = false;
  }
  if (ws.stop) { ws.stop(); ws.stop = null; }
  ws.tab = key;
  const seq = ++ws.tabSeq;
  const current = ws;
  syncUrl();
  ws.body.setAttribute('aria-labelledby', 'tab-' + key);
  ws.tabsEl.querySelectorAll('button').forEach((b) => {
    const on = b.dataset.tab === key;
    b.setAttribute('aria-selected', String(on));
    b.tabIndex = on ? 0 : -1;
  });
  // só aplica o resultado se o usuário ainda estiver nesta aba (abas assíncronas podem terminar fora de ordem)
  const fresh = () => ws === current && ws.tabSeq === seq;
  const noVersion = () => {
    const n = el('div', 'notice');
    n.style.marginTop = '0';
    const go = el('button', 'btn', 'Enviar um ZIP');
    go.type = 'button';
    go.addEventListener('click', () => setTab('versions'));
    n.append(el('h1', '', 'Esta aplicação ainda não tem versões'), el('p', '', 'Envie um ZIP na aba Versões para começar a editar.'), go);
    return n;
  };
  const needsVersion = key === 'editor' || key === 'terminal';
  if (needsVersion && !ws.version) { ws.body.replaceChildren(noVersion()); return; }
  if (key === 'editor') {
    const nodes = [];
    if (ws.version.status !== 'draft') nodes.push(readOnlyBanner());
    const ed = getEditor();
    nodes.push(ed.el);
    ws.body.replaceChildren(...nodes);
  } else if (key === 'terminal') {
    const t = getTerm();
    const nodes = [];
    if (ws.version.status !== 'draft') nodes.push(readOnlyBanner());
    nodes.push(t.el);
    ws.body.replaceChildren(...nodes);
    t.focus();
  } else if (key === 'database') {
    const proj = ws.project;
    const pid = proj.id;
    leaveApp();
    openGameDb(proj, async () => {
      buildShell();
      paintSide();
      openApp(pid, 'settings');
    });
  } else if (key === 'stats') {
    ws.body.replaceChildren(statsView());
  } else if (key === 'logs') {
    ws.body.replaceChildren(logsView());
  } else if (key === 'versions') {
    const v = await versionsView();
    if (fresh()) ws.body.replaceChildren(v);
  } else if (key === 'pedidos') {
    const v = await pedidosView();
    if (fresh()) ws.body.replaceChildren(v);
  } else if (key === 'settings') {
    const v = await settingsView();
    if (fresh()) ws.body.replaceChildren(v);
  }
}

function readOnlyBanner() {
  const b = el('div', 'ro-banner');
  b.append(el('span', 'fill', `A v${ws.version.version} está ${ws.version.status === 'published' ? 'publicada' : 'arquivada'} e não pode ser editada. Crie um rascunho para mexer no código.`));
  const c = el('button', 'bsec', 'Criar rascunho');
  c.type = 'button';
  c.addEventListener('click', () => cloneVersion(ws.version));
  b.append(c);
  return b;
}

async function cloneVersion(v) {
  const num = await askDialog({
    title: 'Novo rascunho',
    text: `Cria uma cópia editável da v${v.version}. A versão no ar não muda.`,
    ok: 'Criar rascunho',
    field: { label: 'Número da nova versão (ex.: 1.0.1)', value: nextVersion(ws.versions), pattern: '\\d+\\.\\d+\\.\\d+' }
  });
  if (!num) return;
  try {
    const r = await api(`/studio/versions/${v.id}/clone`, { method: 'POST', json: { version: num } });
    toast('Rascunho criado');
    openApp(ws.project.id, 'editor', r.id);
  } catch (ex) { toast(ex.message); }
}

function publishTarget() {
  if (!ws.versions.length) return null;
  if (ws.version && ws.version.status !== 'published') return ws.version;
  return ws.versions.find((v) => v.status === 'draft') || null;
}

async function publishCurrent() {
  if (ws.version) openPublishDialog(ws.version);
}

// Janela de conferência: mostra o que falta antes de a versão ficar pública.
function openPublishDialog(v) {
  const { project } = ws;
  const restoring = v.status === 'archived';
  const dlg = el('dialog', 'dialog pub-dialog');
  dlg.setAttribute('aria-labelledby', 'pub-title');
  const body = el('div', 'pub-body');
  dlg.append(body);
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);

  const rows = new Map();
  const state = { entry: v.entry_file ? 'ok' : 'fail', check: 'wait', cover: project.cover_url ? 'ok' : 'warn', desc: (project.description || '').trim() ? 'ok' : 'warn', cat: project.category_id ? 'ok' : 'warn' };
  const items = [
    ['entry', 'Arquivo inicial', () => (state.entry === 'ok' ? v.entry_file : 'Escolha qual HTML abre o jogo.'), 'versions'],
    ['check', 'Verificação dos arquivos', () => state.checkText || 'Procurando erros de JavaScript e arquivos ausentes.', 'editor'],
    ['cover', 'Capa', () => (state.cover === 'ok' ? 'Definida.' : 'Sem capa, o cartão do jogo fica sem imagem.'), 'settings'],
    ['desc', 'Descrição', () => (state.desc === 'ok' ? 'Preenchida.' : 'Explique em uma frase como se joga.'), 'settings'],
    ['cat', 'Categoria', () => (state.cat === 'ok' ? 'Definida.' : 'Ajuda o jogo a aparecer nos filtros.'), 'settings']
  ];
  const mark = { ok: 'check', fail: 'alert', warn: 'alert', wait: 'refresh' };

  const list = el('ul', 'pub-checks');
  const go = (tab) => { dlg.close(); setTab(tab); };
  for (const [key, label, hint, tab] of items) {
    const li = el('li', 'pub-check');
    rows.set(key, { li, hint, tab, label });
    list.append(li);
  }
  const confirmBtn = withIcon('rocket', restoring ? 'Restaurar versão' : 'Publicar agora', 'btn');
  const cancel = el('button', 'bsec', 'Cancelar');
  cancel.type = 'button';
  cancel.addEventListener('click', () => dlg.close());
  const err = el('p', 'err');
  err.setAttribute('role', 'alert');
  const actions = el('div', 'pub-actions');
  actions.append(cancel, confirmBtn);

  const paint = () => {
    const had = document.activeElement;
    const keep = had && had.dataset ? had.dataset.fixFor : '';
    for (const [key, r] of rows) {
      const st = state[key];
      r.li.className = 'pub-check ' + st;
      const ic = el('span', 'pub-ic');
      ic.append(icon(mark[st], 16));
      const txt = el('span', 'pub-txt');
      txt.append(el('strong', '', r.label), el('small', '', r.hint()));
      r.li.replaceChildren(ic, txt);
      if (st === 'warn' || st === 'fail') {
        const fix = el('button', 'pub-fix', 'Ajustar');
        fix.type = 'button';
        fix.dataset.fixFor = key;
        fix.addEventListener('click', () => go(r.tab));
        r.li.append(fix);
      }
    }
    confirmBtn.disabled = state.entry !== 'ok' || state.check === 'wait';
    // as linhas são refeitas a cada atualização: devolve o foco para quem navega pelo teclado
    if (dlg.open && !dlg.contains(document.activeElement)) {
      const back = keep && list.querySelector(`[data-fix-for="${keep}"]`);
      (back || (confirmBtn.disabled ? cancel : confirmBtn)).focus();
    }
  };

  body.append(
    Object.assign(el('h2', '', restoring ? `Restaurar a v${v.version}` : `Publicar a v${v.version}`), { id: 'pub-title' }),
    el('p', 'muted', restoring
      ? 'Esta versão volta a ser a pública. A que está no ar fica guardada no histórico.'
      : 'Esta versão passa a ser a pública. A que está no ar hoje fica guardada no histórico e pode ser restaurada.'),
    list, err, actions
  );
  paint();
  dlg.showModal();

  api(`/studio/versions/${v.id}/terminal`, { method: 'POST', json: { command: 'check' } }).then((r) => {
    const bad = /problema\(s\):/.test(r.output);
    state.check = bad ? 'warn' : 'ok';
    state.checkText = bad ? r.output.split('\n').slice(1, 3).join(' ') : 'Nenhum problema encontrado.';
    paint();
  }).catch(() => {
    state.check = 'warn';
    state.checkText = 'Não foi possível verificar agora. Você ainda pode publicar.';
    paint();
  });

  confirmBtn.addEventListener('click', async () => {
    confirmBtn.disabled = true;
    cancel.disabled = true;
    err.textContent = '';
    try {
      const ed = ws.editors.get(v.id);
      if (ed && ed.isDirty()) await ed.save();
      await api(`/studio/versions/${v.id}/publish`, { method: 'POST' });
      const link = location.origin + '/games/' + encodeURIComponent(project.slug);
      const done = el('div', 'pub-done');
      const badge = el('span', 'pub-badge');
      badge.append(icon('check', 22));
      const open = withIcon('arrow', 'Abrir a página do jogo', 'btn', true);
      open.href = '/games/' + encodeURIComponent(project.slug);
      const copy = el('button', 'bsec', 'Copiar link');
      copy.type = 'button';
      copy.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(link); toast('Link copiado'); } catch { toast(link, 5000); }
      });
      const close = el('button', 'bsec', 'Fechar');
      close.type = 'button';
      close.addEventListener('click', () => dlg.close());
      const acts = el('div', 'pub-actions');
      acts.append(close, copy, open);
      done.append(badge, el('h2', '', 'Jogo publicado'), el('p', 'muted', `A v${v.version} já está no ar.`), el('code', 'pub-link', link), acts);
      body.replaceChildren(done);
      dlg.addEventListener('close', () => openApp(project.id, ws.tab, v.id), { once: true });
    } catch (ex) {
      err.textContent = ex.message;
      confirmBtn.disabled = false;
      cancel.disabled = false;
    }
  });
}

/* ------------------------------------------------------------------ */
/* Logs                                                                */
/* ------------------------------------------------------------------ */
function describeLog(l) {
  const m = l.meta || {};
  const ver = m.version ? ` (v${m.version})` : '';
  switch (l.action) {
    case 'file.write': return ['file', 'files', 'Salvou', (m.path || '') + ver];
    case 'file.delete': return ['trash', 'files', 'Excluiu', (m.path || '') + ver];
    case 'file.rename': return ['file', 'files', 'Renomeou', `${m.from} → ${m.to}`];
    case 'version.upload': return ['upload', 'versions', 'Enviou a versão', `v${m.version}, ${m.files} arquivo(s)`];
    case 'version.clone': return ['layers', 'versions', 'Criou o rascunho', `v${m.version}`];
    case 'version.delete': return ['trash', 'versions', 'Excluiu o rascunho', `v${m.version}`];
    case 'version.publish': return ['rocket', 'versions', 'Publicou uma versão', ''];
    case 'terminal.exec': return ['terminal', 'terminal', m.ok === false ? 'Comando com erro' : 'Executou', '$ ' + (m.command || '')];
    case 'project.create': return ['plus', 'project', 'Criou a aplicação', m.template ? `modelo ${m.template}` : ''];
    case 'project.update': return ['sliders', 'project', 'Atualizou os detalhes do jogo', ''];
    case 'project.media': return ['sparkles', 'project', 'Trocou a imagem de', m.kind === 'banner' ? 'banner' : 'capa'];
    case 'project.unpublish': return ['alert', 'project', 'Despublicou o jogo', ''];
    case 'admin.access': return ['shield', 'project', 'Acesso de administrador', m.route || ''];
    default: return ['scroll', 'project', l.action, ''];
  }
}

function timeAgo(d) {
  if (!d) return '—';
  const t = new Date(d).getTime();
  if (Number.isNaN(t)) return '—';
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 45) return 'agora';
  if (s < 3600) return `há ${Math.round(s / 60)} min`;
  if (s < 86400) return `há ${Math.round(s / 3600)} h`;
  return new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function logsView() {
  const box = el('div');
  const groups = [['', 'Tudo'], ['files', 'Arquivos'], ['versions', 'Versões'], ['terminal', 'Terminal'], ['project', 'Projeto']];
  let group = '';
  const tools = el('div', 'log-tools');
  const list = el('ul', 'logs');
  const checkOut = el('pre', 'check-out');
  checkOut.hidden = true;

  const chips = groups.map(([key, label]) => {
    const b = el('button', 'log-chip', label);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(key === group));
    b.addEventListener('click', () => { group = key; chips.forEach((c, i) => c.setAttribute('aria-pressed', String(groups[i][0] === group))); load(true); });
    return b;
  });
  const verify = iconButton('check', 'Verificar projeto', async (e) => {
    const b = e.currentTarget;
    if (!ws.version) { toast('Esta aplicação ainda não tem versões.'); return; }
    b.disabled = true;
    checkOut.hidden = false;
    checkOut.textContent = 'Verificando...';
    try {
      const r = await api(`/studio/versions/${ws.version.id}/terminal`, { method: 'POST', json: { command: 'check' } });
      checkOut.textContent = `v${ws.version.version} $ check\n${r.output}`;
    } catch (ex) { checkOut.textContent = ex.message; }
    b.disabled = false;
    load(true);
  });
  const refresh = iconButton('refresh', 'Atualizar', () => load(true));
  tools.append(...chips, el('span', 'fill'), verify, refresh);
  box.append(tools, checkOut, list);

  let lastSig = '';
  async function load(force) {
    if (!force && document.hidden) return; // aba do navegador em segundo plano: não consulta
    try {
      const rows = await api(`/studio/projects/${ws.project.id}/logs${group ? '?group=' + group : ''}`);
      const sig = group + '|' + rows.map((r) => r.id).join(',');
      if (sig === lastSig) { list.querySelectorAll('.when').forEach((w, i) => { w.textContent = timeAgo(rows[i].created_at); }); return; }
      lastSig = sig;
      if (!rows.length) {
        const li = el('li', 'log');
        li.style.gridTemplateColumns = '1fr';
        li.append(el('span', 'muted', 'Nenhuma atividade ainda. Salve um arquivo ou rode um comando e ele aparece aqui.'));
        list.replaceChildren(li);
        return;
      }
      list.replaceChildren(...rows.map((l) => {
        const [ic, g, text, code] = describeLog(l);
        const li = el('li', `log ${g}${l.meta && l.meta.ok === false ? ' fail' : ''}`);
        const ico = el('span', 'lic');
        ico.append(icon(ic, 16));
        const t = el('span', 'txt');
        t.append(document.createTextNode(text + (code ? ' ' : '')));
        if (code) t.append(el('code', '', code));
        t.append(el('div', 'who', l.username || 'sistema'));
        li.append(ico, t, el('span', 'when', timeAgo(l.created_at)));
        const ts = l.created_at ? new Date(l.created_at) : null;
        li.title = ts && !Number.isNaN(ts.getTime()) ? ts.toLocaleString('pt-BR') : '';
        return li;
      }));
    } catch (ex) {
      lastSig = '';
      list.replaceChildren(el('li', 'log err', ex.message));
    }
  }
  load(true);
  const timer = setInterval(() => load(false), 6000);
  ws.stop = () => clearInterval(timer);
  return box;
}

/* ------------------------------------------------------------------ */
/* Versões                                                             */
/* ------------------------------------------------------------------ */
async function versionsView() {
  const { project, versions } = ws;
  const id = project.id;
  const box = el('div');
  const panel = el('div', 'panel');
  panel.append(el('h2', '', 'Enviar nova versão por ZIP'));
  const version = input({ name: 'version', value: nextVersion(versions), pattern: '\\d+\\.\\d+\\.\\d+', required: '' });
  const entry = input({ name: 'entry', placeholder: 'index.html (opcional)' });
  const zip = input({ type: 'file', accept: '.zip,application/zip', required: '' });
  const log = input({ tag: 'textarea', maxlength: 2000 });
  const err = el('p', 'err');
  err.setAttribute('role', 'alert');
  const send = withIcon('upload', 'Enviar ZIP', 'btn');
  send.type = 'submit';
  const form = el('form', 'form');
  form.noValidate = true;
  const r = el('div', 'row2');
  r.append(field('Número da versão', version), field('Arquivo inicial', entry));
  const zipInfo = el('small', 'muted zip-info', 'Até 100 MB. O ZIP deve ter o index.html do jogo.');
  zip.addEventListener('change', () => {
    const f = zip.files[0];
    err.textContent = '';
    if (!f) { zipInfo.textContent = 'Até 100 MB. O ZIP deve ter o index.html do jogo.'; return; }
    const mb = f.size / 1048576;
    zipInfo.textContent = `${f.name}, ${mb < 1 ? Math.max(1, Math.round(f.size / 1024)) + ' KB' : mb.toFixed(1).replace('.', ',') + ' MB'}`;
    if (!/\.zip$/i.test(f.name)) err.textContent = 'O arquivo precisa ser um .zip.';
    else if (mb > 100) err.textContent = 'O ZIP passa do limite de 100 MB.';
  });
  const dup = () => versions.some((x) => x.version === version.value.trim());
  form.append(r, field('Arquivo ZIP do jogo', zip), zipInfo, field('O que mudou', log), err, send);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!zip.files[0]) { err.textContent = 'Selecione o arquivo ZIP.'; return; }
    if (!/^\d+\.\d+\.\d+$/.test(version.value.trim())) { err.textContent = 'Use o formato 1.0.0 para o número da versão.'; return; }
    if (dup()) { err.textContent = `A v${version.value.trim()} já existe. Escolha outro número.`; return; }
    if (!/\.zip$/i.test(zip.files[0].name) || zip.files[0].size > 100 * 1048576) return;
    send.disabled = true;
    err.textContent = '';
    zipInfo.textContent = 'Enviando…';
    const fd = new FormData();
    fd.append('version', version.value.trim());
    fd.append('changelog', log.value);
    if (entry.value.trim()) fd.append('entry_file', entry.value.trim());
    fd.append('zip', zip.files[0]);
    try {
      const v = await api(`/studio/projects/${id}/versions`, { method: 'POST', form: fd });
      toast(`Versão ${v.version} enviada com ${v.file_count} arquivos`);
      openApp(id, 'versions', v.id);
    } catch (ex) {
      err.textContent = ex.message;
      zipInfo.textContent = 'Não foi possível enviar. Tente de novo.';
      send.disabled = false;
    }
  });
  panel.append(form);

  const vp = el('div', 'panel');
  vp.append(el('h2', '', 'Histórico de versões'));
  if (!versions.length) vp.append(el('p', 'muted', 'Nenhuma versão enviada ainda.'));
  for (const v of versions) vp.append(versionItem(v));
  box.append(vp, panel);
  return box;
}

function versionItem(v) {
  const box = el('div', 'vitem');
  const head = el('div', 'vhead');
  head.append(el('strong', '', 'v' + v.version), statusTag(v.status), el('span', 'muted', `${v.file_count} arquivos, ${fmtDate(v.created_at)}`));
  box.append(head);
  if (v.changelog) box.append(el('p', 'muted', v.changelog));
  const tools = el('div', 'vtools');
  box.append(tools);
  const btn = (label, fn, cls) => { const b = el('button', cls || 'bsec', label); b.type = 'button'; b.addEventListener('click', fn); return b; };

  if (v.status === 'draft') {
    const entry = input({ tag: 'select', 'aria-label': 'Arquivo inicial da versão ' + v.version });
    api(`/studio/versions/${v.id}/files`).then((files) => {
      const htmls = files.filter((f) => /\.html?$/i.test(f.path));
      if (!htmls.length) { tools.prepend(el('span', 'err', 'Nenhum HTML nesta versão.')); return; }
      entry.append(...htmls.map((f) => new Option(f.path, f.path, false, f.path === v.entry_file)));
      if (!v.entry_file) entry.prepend(new Option('Escolha o arquivo inicial', '', true, true));
      tools.prepend(entry, btn('Salvar arquivo inicial', async () => {
        if (!entry.value) return toast('Escolha um arquivo HTML.');
        try {
          await api(`/studio/versions/${v.id}/entry`, { method: 'PATCH', json: { entry_file: entry.value } });
          toast('Arquivo inicial salvo');
          v.entry_file = entry.value;
        } catch (ex) { toast(ex.message); }
      }));
    }).catch((ex) => tools.prepend(el('span', 'err', ex.message)));
  }
  if (v.status !== 'published' && ws.project.is_owner !== false) {
    tools.append(btn(v.status === 'archived' ? 'Restaurar esta versão' : 'Publicar', () => openPublishDialog(v), 'btn small'));
  }
  tools.append(
    btn(v.status === 'draft' ? 'Editar arquivos' : 'Ver arquivos', () => { ws.version = ws.versions.find((x) => x.id === v.id); renderWsTab('editor'); }),
    btn('Pré-visualizar', (e) => openPreview(v.id, e.currentTarget))
  );
  if (v.status === 'draft') {
    tools.append(btn('Excluir rascunho', async () => {
      const okDel = await askDialog({ title: `Excluir o rascunho v${v.version}?`, text: 'Os arquivos deste rascunho serão apagados. Não dá para desfazer.', ok: 'Excluir rascunho', danger: true });
      if (!okDel) return;
      try {
        await api(`/studio/versions/${v.id}`, { method: 'DELETE' });
        openApp(ws.project.id, 'versions');
      } catch (ex) { toast(ex.message); }
    }));
  } else {
    tools.append(btn('Novo rascunho a partir desta', () => cloneVersion(v)));
  }
  return box;
}

function renderWsTab(tab) {
  ws.tab = tab;
  renderWs();
}

/* ------------------------------------------------------------------ */
/* Estatísticas                                                        */
/* ------------------------------------------------------------------ */
const nf = (n) => Number(n || 0).toLocaleString('pt-BR');

function statsView() {
  const { project } = ws;
  const box = el('div', 'gstats');
  const live = el('div', 'panel stats-live');
  const liveDot = el('span', 'live-dot');
  const liveNum = el('strong', '', '–');
  const liveTxt = el('span', 'muted', 'pessoas jogando agora');
  const when = el('small', 'muted stats-when');
  live.append(liveDot, liveNum, liveTxt, el('span', 'fill'), when);
  const tiles = el('div', 'sx-tiles');
  const chartPanel = el('div', 'panel');
  const reviewsPanel = el('div', 'panel');
  let days = Number(store.get('studio:days')) || 14;
  if (![7, 14, 30, 90].includes(days)) days = 14;
  const periods = el('div', 'log-tools');
  periods.setAttribute('role', 'group');
  periods.setAttribute('aria-label', 'Período do gráfico');
  const pchips = [7, 14, 30, 90].map((n) => {
    const b = el('button', 'log-chip', `${n} dias`);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(n === days));
    b.addEventListener('click', () => {
      days = n;
      store.set('studio:days', String(n));
      pchips.forEach((c, i) => c.setAttribute('aria-pressed', String([7, 14, 30, 90][i] === days)));
      load(false);
    });
    return b;
  });
  periods.append(...pchips);
  box.append(live, tiles, periods, chartPanel, reviewsPanel);

  if (project.status !== 'published') {
    box.prepend(el('p', 'muted stats-note', 'Este jogo não está publicado. Os números abaixo mostram o que foi registrado enquanto esteve no ar; novas visitas só contam com o jogo publicado.'));
  }

  const tile = (n, label, extra) => {
    const t = el('div', 'sx-tile');
    t.append(el('strong', '', n), el('span', '', label));
    if (extra) t.append(el('small', 'muted', extra));
    return t;
  };

  const paintChart = (data) => {
    chartPanel.replaceChildren(el('h2', '', `Visitas e partidas, últimos ${data.daily.length} dias`));
    const max = Math.max(1, ...data.daily.map((d) => Math.max(d.visits, d.plays)));
    const legend = el('div', 'chart-legend');
    const key = (cls, label) => { const k = el('span', 'lg'); k.append(el('i', cls), document.createTextNode(label)); return k; };
    legend.append(key('v', 'Visitas'), key('p', 'Partidas'));
    const chart = el('div', 'chart');
    chart.setAttribute('role', 'img');
    chart.setAttribute('aria-label', `Visitas e partidas por dia. Total de visitas no período: ${nf(data.daily.reduce((n, d) => n + d.visits, 0))}; partidas: ${nf(data.daily.reduce((n, d) => n + d.plays, 0))}.`);
    data.daily.forEach((d, i) => {
      const col = el('div', 'col');
      const date = new Date(d.day + 'T12:00:00');
      col.title = `${date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}: ${d.visits} visitas, ${d.plays} partidas`;
      const bars = el('div', 'bars');
      const v = el('span', 'b v');
      const p = el('span', 'b p');
      v.style.height = Math.max(d.visits ? 4 : 1, (d.visits / max) * 100) + '%';
      p.style.height = Math.max(d.plays ? 4 : 1, (d.plays / max) * 100) + '%';
      bars.append(v, p);
      const every = data.daily.length > 20 ? 7 : data.daily.length > 10 ? 2 : 1;
      const lab = el('small', 'muted', (data.daily.length - 1 - i) % every === 0 ? String(date.getDate()) : '');
      col.append(bars, lab);
      chart.append(col);
    });
    chartPanel.append(legend, chart);
  };

  const paintReviews = (data) => {
    reviewsPanel.replaceChildren(el('h2', '', 'Avaliações'));
    if (!data.reviews) {
      reviewsPanel.append(el('p', 'muted', 'Ainda não há avaliações. Elas aparecem aqui quando alguém avaliar o seu jogo.'));
      return;
    }
    const sum = el('div', 'rating-summary');
    const big = el('div', 'rating-big');
    big.append(el('strong', '', data.rating_avg.toFixed(1).replace('.', ',')), el('span', 'muted small', `${nf(data.reviews)} ${data.reviews === 1 ? 'avaliação' : 'avaliações'}`));
    const bars = el('div', 'rating-bars');
    for (let n = 5; n >= 1; n--) {
      const line = el('div', 'rating-line');
      const track = el('div', 'bar-track');
      const fill = el('div', 'bar-fill');
      fill.style.width = (data.reviews ? (data.distribution[n] / data.reviews) * 100 : 0) + '%';
      track.append(fill);
      line.append(el('span', 'small', String(n)), track, el('span', 'muted small', String(data.distribution[n])));
      bars.append(line);
    }
    sum.append(big, bars);
    reviewsPanel.append(sum);
    if (data.recent_reviews.length) {
      reviewsPanel.append(el('h3', 'stats-sub', 'Comentários recentes'));
      const list = el('ul', 'reviews');
      for (const r of data.recent_reviews) {
        const li = el('li', 'review');
        const head = el('div', 'review-head');
        head.append(el('strong', '', r.username), el('span', 'muted small', `${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)} · ${fmtDate(r.updated_at)}`));
        li.append(head, el('p', '', r.body));
        list.append(li);
      }
      reviewsPanel.append(list);
    }
  };

  let alive = true;
  let timer = null;
  const load = async (first, auto) => {
    if (auto && document.hidden) return; // não gasta rede com a aba em segundo plano
    try {
      const d = await api(`/studio/projects/${project.id}/stats?days=${days}`);
      if (!alive) return;
      liveNum.textContent = nf(d.live);
      liveDot.classList.toggle('on', d.live > 0);
      liveTxt.textContent = d.live === 1 ? 'pessoa jogando agora' : 'pessoas jogando agora';
      when.textContent = 'Atualizado às ' + new Date().toLocaleTimeString('pt-BR') + ', renova sozinho a cada 15 s';
      tiles.replaceChildren(
        tile(nf(d.visits), 'visitas', `${nf(d.visits_today)} hoje · ${nf(d.visits_7d)} em 7 dias`),
        tile(nf(d.plays), 'partidas', `${nf(d.plays_today)} hoje · ${nf(d.plays_7d)} em 7 dias`),
        tile(d.visits ? Math.round((d.plays / d.visits) * 100) + '%' : '–', 'partidas por visita', 'quanto das visitas viram jogo'),
        tile(nf(d.players), 'jogadores com conta', 'quem já jogou logado'),
        tile(d.reviews ? d.rating_avg.toFixed(1).replace('.', ',') : '–', 'nota média', `${nf(d.reviews)} ${d.reviews === 1 ? 'avaliação' : 'avaliações'}`),
        tile(nf(d.favorites), 'favoritos'),
        tile(nf(d.ranked), 'no ranking')
      );
      paintChart(d);
      paintReviews(d);
    } catch (ex) {
      if (first) box.replaceChildren(el('p', 'err', ex.message));
      else when.textContent = 'Não foi possível atualizar agora. Tentando de novo em instantes.';
    }
  };
  load(true);
  timer = setInterval(() => load(false, true), 15000);
  const onVisible = () => { if (!document.hidden) load(false); };
  document.addEventListener('visibilitychange', onVisible);
  ws.stop = () => { alive = false; clearInterval(timer); document.removeEventListener('visibilitychange', onVisible); };
  return box;
}

/* ------------------------------------------------------------------ */
/* Pedidos (ajudantes)                                                 */
/* ------------------------------------------------------------------ */
async function pedidosView() {
  const box = el('div', 'pedidos-view');
  const head = el('div', 'sx-welcome');
  head.append(
    el('h2', '', 'Pedidos de ajudantes'),
    el('p', 'muted', 'Convide alguém pelo Nick ou responda pedidos recebidos. Ajudantes ficam ligados ao projeto.')
  );
  box.append(head);

  // Convidar no projeto atual
  const invitePanel = el('div', 'panel');
  invitePanel.append(el('h3', '', 'Convidar para este projeto'));
  const nick = input({ type: 'text', placeholder: 'Nick do usuário', maxlength: '24', 'aria-label': 'Nick' });
  const inviteBtn = withIcon('plus', 'Convidar', 'btn small');
  const inviteErr = el('p', 'err');
  inviteErr.setAttribute('role', 'alert');
  const inviteRow = el('div', 'row2');
  inviteRow.append(field('Nick', nick), el('div'));
  inviteRow.lastChild.append(inviteBtn);
  invitePanel.append(inviteRow, inviteErr);
  nick.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); inviteBtn.click(); } });
  inviteBtn.addEventListener('click', async () => {
    if (!nick.value.trim()) { inviteErr.textContent = 'Digite o nick de quem você quer convidar.'; nick.focus(); return; }
    inviteBtn.disabled = true;
    inviteErr.textContent = '';
    try {
      await api(`/studio/projects/${ws.project.id}/helpers/invite`, {
        method: 'POST',
        json: { nick: nick.value.trim() }
      });
      toast('Convite enviado para ' + nick.value.trim());
      nick.value = '';
      paintPedidos();
    } catch (ex) {
      inviteErr.textContent = ex.message;
    }
    inviteBtn.disabled = false;
  });
  if (ws.project.is_owner !== false) box.append(invitePanel);

  // Ajudantes atuais
  const helpersPanel = el('div', 'panel');
  helpersPanel.append(el('h3', '', 'Ajudantes deste projeto'));
  const helpersList = el('ul', 'pedidos-list');
  helpersPanel.append(helpersList);
  box.append(helpersPanel);

  // Listas de pedidos
  const incomingPanel = el('div', 'panel');
  incomingPanel.append(el('h3', '', 'Recebidos (aceitar ou rejeitar)'));
  const incomingList = el('ul', 'pedidos-list');
  incomingPanel.append(incomingList);

  const outgoingPanel = el('div', 'panel');
  outgoingPanel.append(el('h3', '', 'Enviados por você'));
  const outgoingList = el('ul', 'pedidos-list');
  outgoingPanel.append(outgoingList);

  box.append(incomingPanel, outgoingPanel);

  async function paintPedidos() {
    try {
      const [helpers, pedidos] = await Promise.all([
        api(`/studio/projects/${ws.project.id}/helpers`),
        api('/studio/pedidos')
      ]);
      if (!helpers.length) {
        helpersList.replaceChildren(el('li', 'muted', 'Nenhum ajudante ainda. Convide alguém pelo Nick.'));
      } else {
        helpersList.replaceChildren(...helpers.map((h) => {
          const li = el('li', 'pedido-item');
          const meta = el('div', 'pedido-meta');
          const desde = h.created_at && !Number.isNaN(new Date(h.created_at).getTime())
              ? new Date(h.created_at).toLocaleDateString('pt-BR')
              : '—';
          meta.append(
            el('strong', '', h.username),
            el('small', 'muted', 'Ajudante desde ' + desde)
          );
          const rm = el('button', 'bsec small', 'Remover');
          rm.type = 'button';
          rm.addEventListener('click', async () => {
            const okRm = await askDialog({ title: `Remover ${h.username}?`, text: 'Essa pessoa perde o acesso ao projeto. Você pode convidar de novo depois.', ok: 'Remover ajudante', danger: true });
            if (!okRm) return;
            try {
              await api(`/studio/projects/${ws.project.id}/helpers/${h.id}`, { method: 'DELETE' });
              toast('Ajudante removido');
              paintPedidos();
            } catch (ex) { toast(ex.message); }
          });
          li.append(meta, rm);
          return li;
        }));
      }

      const statusLabel = { pending: 'Pendente', accepted: 'Aceito', rejected: 'Rejeitado', cancelled: 'Cancelado' };
      const paintReq = (list, items, incoming) => {
        if (!items.length) {
          list.replaceChildren(el('li', 'muted', incoming ? 'Nenhum pedido recebido.' : 'Você ainda não enviou pedidos.'));
          return;
        }
        list.replaceChildren(...items.map((p) => {
          const li = el('li', 'pedido-item st-' + p.status);
          const meta = el('div', 'pedido-meta');
          const who = incoming
            ? (p.direction === 'invite'
              ? `${p.from.username} convidou você para “${p.game_name}”`
              : `${p.from.username} pediu para ajudar em “${p.game_name}”`)
            : (p.direction === 'invite'
              ? `Convite para ${p.to.username} em “${p.game_name}”`
              : `Você pediu para ajudar em “${p.game_name}”`);
          const quando = p.created_at && !Number.isNaN(new Date(p.created_at).getTime())
              ? new Date(p.created_at).toLocaleString('pt-BR')
              : '—';
          meta.append(
            el('strong', '', who),
            el('small', 'muted', statusLabel[p.status] + ' · ' + quando)
          );
          li.append(meta);
          if (p.status === 'pending' && incoming) {
            const actions = el('div', 'pedido-actions');
            const acc = withIcon('check', 'Aceitar', 'btn small');
            const rej = el('button', 'bsec small', 'Rejeitar');
            rej.type = 'button';
            acc.addEventListener('click', async () => {
              try {
                await api(`/studio/pedidos/${p.id}/respond`, { method: 'POST', json: { action: 'accept' } });
                toast('Pedido aceito');
                paintPedidos();
              } catch (ex) { toast(ex.message); }
            });
            rej.addEventListener('click', async () => {
              try {
                await api(`/studio/pedidos/${p.id}/respond`, { method: 'POST', json: { action: 'reject' } });
                toast('Pedido rejeitado');
                paintPedidos();
              } catch (ex) { toast(ex.message); }
            });
            actions.append(acc, rej);
            li.append(actions);
          } else if (p.status === 'pending' && !incoming) {
            const cancel = el('button', 'bsec small', 'Cancelar');
            cancel.type = 'button';
            cancel.addEventListener('click', async () => {
              try {
                await api(`/studio/pedidos/${p.id}/cancel`, { method: 'POST' });
                toast('Pedido cancelado');
                paintPedidos();
              } catch (ex) { toast(ex.message); }
            });
            li.append(cancel);
          }
          return li;
        }));
      };
      paintReq(incomingList, pedidos.incoming, true);
      paintReq(outgoingList, pedidos.outgoing, false);
    } catch (ex) {
      helpersList.replaceChildren(el('li', 'err', ex.message));
    }
  }
  await paintPedidos();
  return box;
}

/* ------------------------------------------------------------------ */
/* Ajustes                                                             */
/* ------------------------------------------------------------------ */
async function settingsView() {
  const { project } = ws;
  const id = project.id;
  const box = el('div');
  box.append(await detailsPanel(project));

  const tools = el('div', 'tools-grid');
  const tool = (title, desc, fn) => {
    const card = el('button', 'tool-card');
    card.type = 'button';
    card.append(el('strong', '', title), el('span', 'muted small', desc));
    card.addEventListener('click', fn);
    return card;
  };
  tools.append(
    tool('Editor de código', 'HTML, CSS e JavaScript com prévia ao vivo.', () => setTab('editor')),
    tool('Terminal', 'Comandos de arquivos: ls, cat, grep, check…', () => setTab('terminal')),
    ...(project.is_owner === false ? [] : [tool('Database e ranking', 'Ranking, dados salvos e SDK do jogo.', () => {
      leaveApp();
      openGameDb(project, async () => { buildShell(); paintSide(); openApp(id, 'settings'); });
    })]),
    tool('Versões e ZIP', 'Enviar build, publicar ou restaurar versão.', () => setTab('versions')),
    tool('Pedidos e ajudantes', 'Convide colaboradores e responda pedidos.', () => setTab('pedidos')),
    tool('Logs e auditoria', 'Histórico de arquivos, terminal e publicações.', () => setTab('logs')),
    tool('Página pública', project.status === 'published' ? 'Abrir a página do jogo na loja.' : 'Publique uma versão para liberar a página.', () => {
      if (project.status === 'published') location.href = '/games/' + encodeURIComponent(project.slug);
      else toast('Publique uma versão primeiro (aba Versões ou botão Publicar).');
    })
  );
  box.append(el('h2', '', 'Ferramentas do Studio'), tools);

  if (project.is_owner === false) return box; // ajudante não despublica nem exclui o projeto
  const dz = el('div', 'panel danger-zone');
  dz.append(el('h2', '', 'Zona de risco'));
  const dzRow = (title, text, label, fn) => {
    const r = el('div', 'arow');
    const left = el('div', 'pinfo');
    left.append(el('strong', '', title), el('span', 'muted', text));
    const b = el('button', 'bsec', label);
    b.type = 'button';
    b.addEventListener('click', fn);
    r.append(left, b);
    return r;
  };
  if (project.status === 'published') {
    dz.append(dzRow('Despublicar', 'O jogo sai da lista de jogos, mas os arquivos continuam salvos.', 'Despublicar', async () => {
      const okUn = await askDialog({ title: 'Despublicar o jogo?', text: 'Ele sai da lista de jogos, mas os arquivos e as versões continuam salvos. Você pode publicar de novo quando quiser.', ok: 'Despublicar', danger: true });
      if (!okUn) return;
      try { await api(`/studio/projects/${id}/unpublish`, { method: 'POST' }); openApp(id, 'settings'); } catch (ex) { toast(ex.message); }
    }));
  }
  dz.append(dzRow('Excluir aplicação', 'Apaga a aplicação e todas as versões. Não dá para desfazer.', 'Excluir aplicação', async () => {
    const typed = await askDialog({ title: 'Excluir aplicação', text: 'Isso apaga a aplicação e todas as versões. Não dá para desfazer.', ok: 'Excluir para sempre', danger: true, field: { label: `Digite ${project.slug} para confirmar`, placeholder: project.slug, match: project.slug } });
    if (!typed) return;
    try { await api(`/studio/projects/${id}`, { method: 'DELETE' }); leaveApp(); store.set('studio:last', ''); await refreshProjects(); showHome(); toast('Aplicação excluída'); } catch (ex) { toast(ex.message); }
  }));
  box.append(dz);
  return box;
}

async function detailsPanel(project) {
  const cats = await api('/categories').catch(() => []);
  const panel = el('div', 'panel');
  panel.append(el('h2', '', 'Configuração do jogo'));
  const name = input({ name: 'name', maxlength: 80, value: project.name });
  const desc = input({ tag: 'textarea', maxlength: 2000 });
  desc.value = project.description || '';
  const category = input({ tag: 'select' });
  category.append(new Option('Sem categoria', ''), ...cats.map((c) => new Option(c.name, c.id, false, c.id === project.category_id)));
  category.value = project.category_id == null ? '' : String(project.category_id);
  const err = el('p', 'err');
  err.setAttribute('role', 'alert');
  const save = el('button', 'btn small', 'Salvar detalhes');
  save.type = 'submit';
  save.disabled = true;
  const count = el('small', 'muted char-count');
  const form = el('form', 'form');
  form.noValidate = true;
  form.append(field('Nome do jogo', name), field('Categoria', category), field('Descrição', desc), count, err, save);

  if (project.status === 'published') {
    const link = location.origin + '/games/' + encodeURIComponent(project.slug);
    const row = el('div', 'arow');
    const left = el('div', 'pinfo');
    left.append(el('strong', '', 'Link público'), el('code', 'pub-link', link));
    const copy = withIcon('copy', 'Copiar link', 'bsec');
    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(link); toast('Link copiado'); } catch { toast(link, 5000); }
    });
    row.append(left, copy);
    panel.append(row);
  }

  // salvar só habilita quando algo mudou; avisa se tentar sair sem salvar
  let base = JSON.stringify([name.value, desc.value, category.value]);
  const onEdit = () => {
    const changed = JSON.stringify([name.value, desc.value, category.value]) !== base;
    save.disabled = !changed;
    if (ws) ws.formDirty = changed;
    count.textContent = `${desc.value.length}/2000 caracteres na descrição`;
  };
  form.addEventListener('input', onEdit);
  form.addEventListener('change', onEdit);
  count.textContent = `${desc.value.length}/2000 caracteres na descrição`;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!name.value.trim()) { err.textContent = 'Dê um nome ao jogo.'; name.focus(); return; }
    save.disabled = true;
    err.textContent = '';
    try {
      await api(`/studio/projects/${project.id}`, { method: 'PATCH', json: { name: name.value, description: desc.value, category_id: category.value } });
      project.name = name.value;
      project.description = desc.value;
      project.category_id = category.value ? Number(category.value) : null;
      base = JSON.stringify([name.value, desc.value, category.value]);
      if (ws) ws.formDirty = false;
      toast('Detalhes salvos');
      refreshProjects().then(paintSide);
    } catch (ex) { err.textContent = ex.message; save.disabled = false; }
  });
  const media = el('div', 'media-row');
  media.style.marginTop = '16px';
  for (const [kind, label, current] of [['cover', 'Capa (PNG, JPG ou WEBP, até 3 MB)', project.cover_url], ['banner', 'Banner (PNG, JPG ou WEBP, até 3 MB)', project.banner_url]]) {
    const box = el('div');
    const img = new Image();
    img.className = 'thumb';
    img.alt = kind === 'cover' ? 'Capa atual' : 'Banner atual';
    img.hidden = !current;
    if (current) img.src = current;
    const file = input({ type: 'file', accept: 'image/png,image/jpeg,image/webp' });
    file.addEventListener('change', async () => {
      if (!file.files[0]) return;
      if (file.files[0].size > 3 * 1048576) { toast('A imagem passa de 3 MB. Escolha uma menor.'); file.value = ''; return; }
      const fd = new FormData();
      fd.append('kind', kind);
      fd.append('image', file.files[0]);
      try {
        const r = await api(`/studio/projects/${project.id}/media`, { method: 'POST', form: fd });
        img.src = r.url;
        img.hidden = false;
        toast('Imagem atualizada');
      } catch (ex) { toast(ex.message); }
    });
    box.append(img, field(label, file));
    media.append(box);
  }
  panel.insertBefore(form, panel.children[1] || null);
  panel.append(media);
  return panel;
}

(async () => {
  me = await mountAuth($('#auth-slot'));
  if (!me) {
    location.href = '/login?next=/studio';
    return;
  }
  buildShell();
  try {
    await refreshProjects();
  } catch (ex) {
    mainEl.replaceChildren(el('p', 'err', ex.message));
    return;
  }
  const qs = new URLSearchParams(location.search);
  const want = qs.get('app');
  const tab = qs.get('tab');
  const known = TABS.some(([k]) => k === tab);
  if (want && projects.some((p) => p.id === want)) openApp(want, known && tab !== 'database' ? tab : 'editor');
  else showHome();
})();
