// Componentes do Studio: pré-visualização, terminal e editor de arquivos de uma versão.

async function openPreview(versionId, btn) {
  const w = window.open('about:blank', '_blank');
  if (btn) btn.disabled = true;
  try {
    const { url } = await api(`/studio/versions/${versionId}/preview`, { method: 'POST' });
    if (!w) throw new Error('O navegador bloqueou a nova aba. Permita pop-ups e tente de novo.');
    w.opener = null;
    w.location = url;
  } catch (err) {
    if (w) w.close();
    alert(err.message);
  } finally {
    if (btn) btn.disabled = false;
  }
}

const TEXT_FILE = /\.(html?|css|m?js|json|txt|md|xml)$/i;
const LANGS = { html: 'HTML', htm: 'HTML', css: 'CSS', js: 'JavaScript', mjs: 'JavaScript', json: 'JSON', md: 'Markdown', txt: 'Texto', xml: 'XML' };

function iconButton(ic, label, fn, cls) {
  const b = el('button', cls || 'bsec');
  b.type = 'button';
  b.title = label;
  b.append(icon(ic, 16), el('span', '', label));
  if (fn) b.addEventListener('click', fn);
  return b;
}

/* ------------------------------------------------------------------ */
/* Terminal — estilo Termux                                            */
/* ------------------------------------------------------------------ */
// host: { version, editable, getFiles(), openFile(path), refresh(), full, onClose? }
function createTerminal(host) {
  const { version, editable } = host;
  const term = el('div', 'term termux' + (host.full ? ' full' : ''));
  const thead = el('div', 'term-head');
  const tbtn = (label, fn, title) => {
    const b = el('button', 'term-btn', label);
    b.type = 'button';
    if (title) b.title = title;
    b.addEventListener('click', fn);
    return b;
  };
  const out = el('div', 'term-out');
  out.setAttribute('role', 'log');
  out.setAttribute('aria-live', 'polite');
  const cmd = el('input');
  cmd.autocomplete = 'off';
  cmd.spellcheck = false;
  cmd.autocapitalize = 'off';
  cmd.setAttribute('aria-label', 'Comando do terminal');
  const promptEl = el('span', 'term-prompt');
  const row = el('label', 'term-line');
  row.append(promptEl, cmd);
  thead.append(
    el('span', 'term-title', 'Terminal'),
    el('span', 'term-mode', editable ? 'rascunho' : 'somente leitura'),
    el('span', 'term-fill'),
    tbtn('Limpar', () => { out.replaceChildren(); cmd.focus(); }, 'Ctrl+L'),
    tbtn('Help', async () => { print(promptEl.textContent + ' help', 'cmd'); await run('help'); print('Locais: cd, pwd, whoami, date, uname, clear, open', 'hint'); }, 'Lista de comandos')
  );
  if (host.onClose) thead.append(tbtn('Fechar', host.onClose));
  term.append(thead, out, row);
  term.addEventListener('click', (e) => {
    if (!getSelection().toString() && e.target !== cmd) cmd.focus();
  });

  // cwd virtual (só para o prompt e completamento local)
  let cwd = '';
  const updatePrompt = () => {
    const path = cwd ? `~/${cwd}` : '~';
    promptEl.textContent = `studio@v${version.version}:${path}$`;
  };
  updatePrompt();

  const COMMANDS = [
    'help', 'ls', 'tree', 'cat', 'head', 'tail', 'wc', 'grep', 'find', 'du',
    'status', 'pwd', 'cd', 'check', 'touch', 'mkdir', 'cp', 'mv', 'rm', 'echo',
    'entry', 'open', 'clear', 'whoami', 'date', 'uname'
  ];
  const HKEY = 'obv-term-' + version.id;
  let history = [];
  try { history = JSON.parse(sessionStorage.getItem(HKEY) || '[]').slice(-120); } catch { history = []; }
  let hi = history.length;
  const remember = (text) => {
    if (history[history.length - 1] === text) { hi = history.length; return; }
    history.push(text);
    history = history.slice(-120);
    hi = history.length;
    try { sessionStorage.setItem(HKEY, JSON.stringify(history)); } catch { /* sem armazenamento */ }
  };

  const print = (text, kind) => {
    for (const line of String(text).split('\n')) {
      let k = kind;
      if (!k) {
        if (line.startsWith('erro:')) k = 'err';
        else if (/\/$/.test(line)) k = 'dir';
        else if (/Nenhum problema|excluído|^arquivo inicial:|^aberto:|^ok:/.test(line)) k = 'ok';
        else if (/^\d+ problema/.test(line)) k = 'err';
        else if (line.startsWith('studio@') || /^v[\d.]+\s*\$/.test(line)) k = 'cmd';
      }
      out.append(el('div', 'term-row' + (k ? ' t-' + k : ''), line || ' '));
    }
    out.scrollTop = out.scrollHeight;
  };

  // Banner estilo Termux
  print('Welcome to Obvilion Studio Terminal', 'ok');
  print('Termux-like shell · arquivos desta versão · digite help', 'hint');
  print('', 'hint');

  const common = (list) => list.reduce((p, x) => { let i = 0; while (i < p.length && p[i] === x[i]) i++; return p.slice(0, i); }, list[0] || '');

  function resolvePath(p) {
    p = String(p || '').trim();
    if (!p || p === '.') return cwd;
    if (p === '~' || p === '/') return '';
    if (p.startsWith('~/')) p = p.slice(2);
    if (p.startsWith('/')) p = p.replace(/^\/+/, '');
    if (p.startsWith('./')) p = p.slice(2);
    const base = cwd ? cwd.split('/') : [];
    for (const seg of p.split('/')) {
      if (!seg || seg === '.') continue;
      if (seg === '..') base.pop();
      else base.push(seg);
    }
    return base.join('/');
  }

  function complete() {
    const parts = cmd.value.split(' ');
    const last = parts[parts.length - 1];
    let pool;
    if (parts.length === 1) {
      pool = COMMANDS;
    } else {
      const set = new Set();
      for (const f of host.getFiles()) {
        const segs = f.path.split('/');
        for (let i = 1; i < segs.length; i++) set.add(segs.slice(0, i).join('/') + '/');
        set.add(f.path);
      }
      // pastas a partir do cwd
      if (cwd) {
        const prefix = cwd + '/';
        for (const f of host.getFiles()) {
          if (f.path.startsWith(prefix)) {
            const rel = f.path.slice(prefix.length);
            const name = rel.split('/')[0];
            if (rel.includes('/')) set.add(name + '/');
            else set.add(name);
          }
        }
      }
      pool = [...set];
    }
    const hits = pool.filter((x) => x.startsWith(last)).sort();
    if (!hits.length) return;
    const done = common(hits);
    parts[parts.length - 1] = done;
    cmd.value = parts.join(' ') + (hits.length === 1 && !done.endsWith('/') ? ' ' : '');
    if (hits.length > 1) print(hits.join('   '), 'hint');
  }

  function prefixPath(p) {
    if (!p) return p;
    if (p.startsWith('/') || p.startsWith('~/')) return p.replace(/^~\/?/, '').replace(/^\/+/, '');
    return resolvePath(p);
  }

  function rewriteServerCmd(raw) {
    if (!cwd) return raw;
    const toks = raw.match(/(?:[^\s"]+|"[^"]*")+/g) || [];
    if (!toks.length) return raw;
    const cmdName = toks[0];
    const isAbsOrHome = (t) => t.startsWith('/') || t.startsWith('~/') || t.startsWith('"');

    if (cmdName === 'ls') {
      if (toks.length === 1) return 'ls ' + cwd;
      const arg = toks[1];
      if (!arg.startsWith('-') && !isAbsOrHome(arg)) return 'ls ' + prefixPath(arg);
      return raw;
    }
    if (cmdName === 'find' || cmdName === 'grep') {
      // find: nome; grep: padrão [pasta] — só prefixa o 2º arg se existir e for caminho
      if (cmdName === 'grep' && toks.length >= 3) {
        const last = toks[toks.length - 1];
        if (!last.startsWith('-') && !isAbsOrHome(last) && !last.startsWith('"')) {
          toks[toks.length - 1] = prefixPath(last);
          return toks.join(' ');
        }
      }
      return raw;
    }
    if (cmdName === 'head' || cmdName === 'tail') {
      // head [-n N] arquivo — arquivo é o último token que não é flag/número após -n
      let i = 1;
      while (i < toks.length) {
        if (toks[i] === '-n' && i + 1 < toks.length) { i += 2; continue; }
        if (toks[i].startsWith('-')) { i += 1; continue; }
        break;
      }
      if (i < toks.length && !isAbsOrHome(toks[i])) {
        toks[i] = prefixPath(toks[i]);
        return toks.join(' ');
      }
      return raw;
    }
    if (cmdName === 'echo') {
      // echo texto > arquivo  ou  >> arquivo
      const out = [];
      for (let i = 0; i < toks.length; i++) {
        if ((toks[i] === '>' || toks[i] === '>>') && i + 1 < toks.length) {
          out.push(toks[i]);
          let dest = toks[i + 1];
          if (!isAbsOrHome(dest)) dest = prefixPath(dest.replace(/^["']|["']$/g, ''));
          out.push(dest);
          i += 1;
          continue;
        }
        out.push(toks[i]);
      }
      return out.join(' ');
    }
    if (['cat', 'wc', 'touch', 'rm', 'entry', 'cp', 'mv'].includes(cmdName)) {
      const out = [cmdName];
      for (let i = 1; i < toks.length; i++) {
        let t = toks[i];
        if (t.startsWith('-') || t === '>' || t === '>>') { out.push(t); continue; }
        if (!isAbsOrHome(t)) t = prefixPath(t.replace(/^["']|["']$/g, ''));
        out.push(t);
      }
      return out.join(' ');
    }
    return raw;
  }

  async function run(text) {
    const raw = text.trim();
    if (!raw) return;
    if (raw === 'clear' || raw === 'cls') { out.replaceChildren(); return; }

    // comandos locais (não vão ao servidor)
    if (raw === 'whoami') { print('studio'); return; }
    if (raw === 'date') { print(new Date().toString()); return; }
    if (raw === 'uname' || raw === 'uname -a') {
      print('ObvilionStudio 2.0 termux-like x86_64');
      return;
    }
    if (raw === 'pwd') {
      print(cwd ? '/' + cwd : '/');
      return;
    }
    const cdMatch = raw.match(/^cd(?:\s+(.*))?$/);
    if (cdMatch) {
      const target = resolvePath((cdMatch[1] || '').trim());
      if (!target) {
        cwd = '';
        updatePrompt();
        return;
      }
      const files = host.getFiles();
      const isDir = files.some((f) => f.path === target || f.path.startsWith(target + '/'));
      if (!isDir) { print('erro: pasta não encontrada: ' + target); return; }
      if (files.some((f) => f.path === target) && !files.some((f) => f.path.startsWith(target + '/'))) {
        print('erro: não é uma pasta: ' + target);
        return;
      }
      cwd = target;
      updatePrompt();
      return;
    }

    const openMatch = raw.match(/^open\s+(.+)$/);
    if (openMatch) {
      const p = prefixPath(openMatch[1].trim());
      if (!host.getFiles().some((x) => x.path === p)) { print('erro: arquivo não encontrado.'); return; }
      if (!TEXT_FILE.test(p)) { print('erro: este arquivo não é de texto.'); return; }
      const ok = await host.openFile(p);
      if (ok !== false) print('aberto: ' + p, 'ok');
      return;
    }

    const serverCmd = rewriteServerCmd(raw);

    cmd.disabled = true;
    try {
      const r = await api(`/studio/versions/${version.id}/terminal`, { method: 'POST', json: { command: serverCmd } });
      if (r.output) print(r.output);
      else if (r.output === '') { /* ok silencioso */ }
    } catch (err) {
      print('erro: ' + err.message);
    }
    cmd.disabled = false;
    cmd.focus();
    await host.refresh().catch(() => {});
  }

  cmd.addEventListener('keydown', async (e) => {
    if (e.key === 'ArrowUp' && history.length) {
      e.preventDefault();
      hi = Math.max(0, hi - 1);
      cmd.value = history[hi] || '';
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      hi = Math.min(history.length, hi + 1);
      cmd.value = history[hi] || '';
    } else if (e.key === 'Tab') {
      e.preventDefault();
      complete();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'l') {
      e.preventDefault();
      out.replaceChildren();
    } else if (e.key === 'Escape' && host.onClose) {
      host.onClose();
    } else if (e.key === 'Enter') {
      const text = cmd.value.trim();
      if (!text) return;
      cmd.value = '';
      remember(text);
      print(`${promptEl.textContent} ${text}`, 'cmd');
      await run(text);
    }
  });

  return {
    el: term,
    print,
    focus: () => cmd.focus(),
    run: async (text) => {
      print(`${promptEl.textContent} ${text}`, 'cmd');
      await run(text);
    }
  };
}

/* ------------------------------------------------------------------ */
/* Editor                                                              */
/* ------------------------------------------------------------------ */
// host: { project, version, editable, onSaved?() }
function createEditor(host) {
  const { project, version, editable } = host;
  const S = { files: [], path: null, dirty: false, fontSize: 13, wrap: false };

  const tree = el('div', 'tree');
  const fname = el('span', 'fname', 'Nenhum arquivo aberto');
  const gutter = el('div', 'gutter');
  gutter.setAttribute('aria-hidden', 'true');
  const area = el('textarea', 'code');
  area.spellcheck = false;
  area.disabled = true;
  area.setAttribute('aria-label', 'Editor de código');
  area.setAttribute('wrap', 'off');
  const find = el('input');
  find.placeholder = 'Buscar no arquivo…';
  find.setAttribute('aria-label', 'Buscar no arquivo');
  const repl = el('input');
  repl.placeholder = 'Substituir por…';
  repl.setAttribute('aria-label', 'Texto de substituição');
  const statusPos = el('span', '', 'Ln 1, Col 1');
  const statusLang = el('span', '', '');
  const statusSave = el('span', 'saved', editable ? '' : 'Somente leitura');
  const statusSize = el('span', '', '');

  const applyFont = () => {
    area.style.fontSize = S.fontSize + 'px';
    area.style.lineHeight = '1.55';
    gutter.style.fontSize = S.fontSize + 'px';
    gutter.style.lineHeight = '1.55';
  };
  applyFont();

  const lines = () => {
    const n = Math.max(1, area.value.split('\n').length);
    gutter.textContent = Array.from({ length: n }, (_, i) => i + 1).join('\n');
  };
  const cursor = () => {
    const before = area.value.slice(0, area.selectionStart).split('\n');
    statusPos.textContent = `Ln ${before.length}, Col ${before[before.length - 1].length + 1}`;
  };
  const mark = () => {
    fname.textContent = S.path || 'Nenhum arquivo aberto';
    statusLang.textContent = S.path ? (LANGS[S.path.split('.').pop().toLowerCase()] || '') : '';
    const bytes = new Blob([area.value]).size;
    statusSize.textContent = S.path ? (bytes < 1024 ? bytes + ' B' : Math.round(bytes / 1024) + ' KB') : '';
    if (!editable) return;
    statusSave.className = S.dirty ? 'unsaved' : 'saved';
    statusSave.textContent = S.path ? (S.dirty ? 'Alterações não salvas' : 'Salvo') : '';
  };
  const clearView = () => {
    S.path = null;
    S.dirty = false;
    area.value = '';
    area.disabled = true;
    lines();
    mark();
  };

  area.addEventListener('scroll', () => { gutter.scrollTop = area.scrollTop; });
  area.addEventListener('input', () => { S.dirty = true; lines(); mark(); cursor(); });
  for (const ev of ['keyup', 'click', 'select']) area.addEventListener(ev, cursor);
  area.addEventListener('keydown', (e) => {
    if (e.key === 'Tab' && editable && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      const start = area.selectionStart;
      const end = area.selectionEnd;
      if (e.shiftKey) {
        // unindent
        const before = area.value.slice(0, start);
        const lineStart = before.lastIndexOf('\n') + 1;
        const block = area.value.slice(lineStart, end);
        const unindented = block.replace(/^ {1,2}/gm, '');
        area.setRangeText(unindented, lineStart, end, 'end');
      } else if (start !== end) {
        // indent selection
        const before = area.value.slice(0, start);
        const lineStart = before.lastIndexOf('\n') + 1;
        const block = area.value.slice(lineStart, end);
        const indented = block.replace(/^/gm, '  ');
        area.setRangeText(indented, lineStart, end, 'end');
      } else {
        area.setRangeText('  ', start, end, 'end');
      }
      area.dispatchEvent(new Event('input'));
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      save();
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      findbar.hidden = false;
      find.focus();
      find.select();
    }
    if ((e.ctrlKey || e.metaKey) && e.key === '=') {
      e.preventDefault();
      S.fontSize = Math.min(22, S.fontSize + 1);
      applyFont();
    }
    if ((e.ctrlKey || e.metaKey) && e.key === '-') {
      e.preventDefault();
      S.fontSize = Math.max(11, S.fontSize - 1);
      applyFont();
    }
  });

  function buildTreeNodes() {
    tree.replaceChildren();
    if (!S.files.length) {
      tree.append(el('p', 'muted small', 'Nenhum arquivo.'));
      return;
    }
    // agrupa por pasta
    const sorted = [...S.files].sort((a, b) => a.path.localeCompare(b.path));
    const folders = new Map(); // path -> { open, children files }
    for (const f of sorted) {
      const parts = f.path.split('/');
      if (parts.length === 1) {
        if (!folders.has('')) folders.set('', []);
        folders.get('').push(f);
      } else {
        const dir = parts.slice(0, -1).join('/');
        if (!folders.has(dir)) folders.set(dir, []);
        folders.get(dir).push(f);
      }
    }
    const renderedDirs = new Set();
    const renderDir = (dirPath, depth) => {
      if (dirPath && !renderedDirs.has(dirPath)) {
        renderedDirs.add(dirPath);
        const parent = dirPath.includes('/') ? dirPath.slice(0, dirPath.lastIndexOf('/')) : '';
        if (parent && !renderedDirs.has(parent)) renderDir(parent, parent.split('/').length - 1);
        const dbtn = el('div', 'tnode tdir');
        dbtn.style.paddingLeft = (10 + depth * 14) + 'px';
        dbtn.append(el('span', 'tdir-label', dirPath.split('/').pop() + '/'));
        dbtn.title = dirPath;
        tree.append(dbtn);
      }
      const list = folders.get(dirPath) || [];
      for (const f of list) {
        const depthF = f.path.split('/').length - 1;
        const b = el('button', 'tnode' + (f.path === S.path ? ' on' : ''));
        b.type = 'button';
        b.style.paddingLeft = (10 + depthF * 14) + 'px';
        const name = f.path.split('/').pop();
        b.append(
          el('span', '', name),
          el('span', 'muted', f.size < 1024 ? f.size + ' B' : Math.round(f.size / 1024) + ' KB')
        );
        b.title = f.path;
        if (!TEXT_FILE.test(f.path)) b.disabled = true;
        b.addEventListener('click', () => openFile(f.path));
        tree.append(b);
      }
    };
    // pastas ordenadas
    const dirs = [...folders.keys()].filter(Boolean).sort((a, b) => a.localeCompare(b));
    for (const d of dirs) renderDir(d, d.split('/').length - 1);
    renderDir('', 0);
  }

  async function loadFiles() {
    S.files = await api(`/studio/versions/${version.id}/files`);
    buildTreeNodes();
  }

  async function openFile(path) {
    if (S.dirty && path !== S.path && !confirm('Há alterações não salvas. Descartar?')) return false;
    try {
      const f = await api(`/studio/versions/${version.id}/file?path=${encodeURIComponent(path)}`);
      S.path = path;
      S.dirty = false;
      area.value = f.content;
      area.disabled = false;
      area.readOnly = !editable;
      area.scrollTop = 0;
      gutter.scrollTop = 0;
      lines();
      mark();
      cursor();
      buildTreeNodes();
      return true;
    } catch (err) {
      alert(err.message);
      return false;
    }
  }

  async function save() {
    if (!editable || !S.path || !S.dirty) return;
    const sent = area.value;
    const sentPath = S.path;
    try {
      await api(`/studio/versions/${version.id}/file`, { method: 'PUT', json: { path: sentPath, content: sent } });
      S.dirty = S.path !== sentPath || area.value !== sent;
      mark();
      await loadFiles();
      if (preview.on) preview.reload();
      if (host.onSaved) host.onSaved(S.path);
    } catch (err) {
      alert(err.message);
    }
  }

  async function newFile() {
    const path = prompt('Caminho do novo arquivo (ex.: scripts/utils.js)');
    if (!path) return;
    try {
      await api(`/studio/versions/${version.id}/file`, { method: 'PUT', json: { path: path.trim(), content: '' } });
      await loadFiles();
      openFile(path.trim());
    } catch (err) {
      alert(err.message);
    }
  }

  async function rename() {
    if (!S.path) return;
    const to = prompt('Novo caminho', S.path);
    if (!to || to === S.path) return;
    if (S.dirty) await save();
    try {
      await api(`/studio/versions/${version.id}/rename`, { method: 'POST', json: { from: S.path, to: to.trim() } });
      S.path = to.trim();
      mark();
      loadFiles();
    } catch (err) {
      alert(err.message);
    }
  }

  async function remove() {
    if (!S.path || !confirm(`Excluir ${S.path}?`)) return;
    try {
      await api(`/studio/versions/${version.id}/file?path=${encodeURIComponent(S.path)}`, { method: 'DELETE' });
      clearView();
      loadFiles();
    } catch (err) {
      alert(err.message);
    }
  }

  function next() {
    const q = find.value;
    if (!q) return;
    let i = area.value.indexOf(q, area.selectionEnd);
    if (i < 0) i = area.value.indexOf(q);
    if (i < 0) return;
    area.focus();
    area.setSelectionRange(i, i + q.length);
    cursor();
  }

  function replaceAll() {
    if (!editable || !find.value || !S.path) return;
    area.value = area.value.split(find.value).join(repl.value);
    area.dispatchEvent(new Event('input'));
  }

  async function refresh() {
    await loadFiles();
    if (S.path && !S.files.some((f) => f.path === S.path)) clearView();
    else if (S.path && !S.dirty) await openFile(S.path);
  }

  /* -------- pré-visualização -------- */
  const preview = { on: false, device: 'responsive' };
  const pv = el('div', 'preview');
  const pvBar = el('div', 'preview-bar');
  const pvBody = el('div', 'preview-empty', 'Clique em Executar para ver o jogo aqui.');
  const pvFrameBox = el('div', 'preview-frame');
  preview.reload = async () => {
    try {
      const { url } = await api(`/studio/versions/${version.id}/preview`, { method: 'POST' });
      const f = document.createElement('iframe');
      f.title = 'Pré-visualização de ' + project.name;
      f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-pointer-lock');
      f.setAttribute('allow', 'fullscreen');
      f.className = 'preview-iframe';
      f.src = url;
      pvFrameBox.replaceChildren(f);
      applyDevice();
    } catch (err) {
      const msg = err && err.message ? err.message : String(err);
      if (/arquivo inicial|entry/i.test(msg) && !version.entry_file) {
        pvBody.textContent = 'Defina o arquivo inicial (aba Versões ou comando entry) para executar.';
      } else {
        pvBody.textContent = msg;
      }
      pvFrameBox.replaceChildren(pvBody);
    }
  };

  function applyDevice() {
    const frame = pvFrameBox.querySelector('iframe');
    if (!frame) return;
    pvFrameBox.classList.remove('dev-mobile', 'dev-tablet', 'dev-desktop');
    if (preview.device === 'mobile') pvFrameBox.classList.add('dev-mobile');
    else if (preview.device === 'tablet') pvFrameBox.classList.add('dev-tablet');
    else if (preview.device === 'desktop') pvFrameBox.classList.add('dev-desktop');
  }

  const pvReload = el('button', 'term-btn', 'Recarregar');
  pvReload.type = 'button';
  pvReload.title = 'Recarregar prévia';
  pvReload.addEventListener('click', () => preview.reload());
  const pvClose = el('button', 'term-btn', 'Fechar');
  pvClose.type = 'button';
  const pvTab = el('button', 'term-btn', 'Nova aba');
  pvTab.type = 'button';
  pvTab.addEventListener('click', () => openPreview(version.id, pvTab));

  const deviceSel = el('select', 'preview-device');
  deviceSel.setAttribute('aria-label', 'Tamanho da prévia');
  for (const [val, label] of [['responsive', 'Responsivo'], ['mobile', 'Celular'], ['tablet', 'Tablet'], ['desktop', 'Desktop']]) {
    deviceSel.append(new Option(label, val, false, val === 'responsive'));
  }
  deviceSel.addEventListener('change', () => {
    preview.device = deviceSel.value;
    applyDevice();
  });

  pvBar.append(el('span', '', 'Prévia'), deviceSel, el('span', 'fill'), pvReload, pvTab, pvClose);
  pv.append(pvBar, pvFrameBox);
  pvFrameBox.append(pvBody);

  /* -------- terminal acoplado -------- */
  let dock = null;
  const toggleTerminal = () => {
    if (!dock) {
      dock = createTerminal({
        version, editable, getFiles: () => S.files, openFile, refresh,
        onClose: () => { dock.el.hidden = true; }
      });
    }
    if (!dock.el.parentNode) {
      pane.insertBefore(dock.el, ai);
      dock.el.hidden = false;
    } else {
      dock.el.hidden = !dock.el.hidden;
    }
    if (!dock.el.hidden) dock.focus();
  };

  /* -------- assistente de IA -------- */
  const ai = el('div', 'ai');
  ai.hidden = true;
  const aiQ = el('textarea');
  aiQ.placeholder = 'Ex.: por que o personagem não pula no celular?';
  aiQ.maxLength = 1000;
  aiQ.setAttribute('aria-label', 'Pergunta para o assistente');
  const aiOut = el('pre', 'ai-out');
  aiOut.setAttribute('aria-live', 'polite');
  const aiBtn = el('button', 'btn small', 'Perguntar');
  aiBtn.type = 'button';
  aiBtn.addEventListener('click', async () => {
    if (!S.path) { aiOut.textContent = 'Abra um arquivo para perguntar sobre ele.'; return; }
    aiBtn.disabled = true;
    aiOut.textContent = 'Pensando...';
    try {
      const r = await api('/studio/assistant', { method: 'POST', json: { question: aiQ.value, path: S.path, content: area.value } });
      aiOut.textContent = r.answer + `\n\n(${r.remaining} pergunta(s) restantes hoje)`;
    } catch (err) {
      aiOut.textContent = err.message;
    }
    aiBtn.disabled = false;
  });
  ai.append(el('p', 'muted small', 'O conteúdo do arquivo aberto é enviado ao assistente de IA para responder. Ele não altera seus arquivos.'), aiQ, aiBtn, aiOut);

  /* -------- montagem -------- */
  const bar = el('div', 'ide-bar');
  if (editable) {
    bar.append(
      iconButton('save', 'Salvar', save, 'btn small'),
      iconButton('plus', 'Novo arquivo', newFile),
      iconButton('code', 'Renomear', rename),
      iconButton('trash', 'Excluir', remove)
    );
  }
  const findbar = el('div', 'findbar');
  findbar.hidden = true;
  const mk = (label, fn) => {
    const b = el('button', 'bsec', label);
    b.type = 'button';
    b.addEventListener('click', fn);
    return b;
  };
  findbar.append(find, mk('Próximo', next), repl);
  if (editable) findbar.append(mk('Substituir tudo', replaceAll));
  find.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); next(); }
    if (e.key === 'Escape') { findbar.hidden = true; area.focus(); }
  });

  const layout = el('div', 'ide');
  const setPreview = (on) => {
    preview.on = on;
    layout.classList.toggle('with-preview', on);
    if (pv.parentNode && !on) pv.remove();
    if (on) {
      layout.append(pv);
      preview.reload();
    }
  };
  pvClose.addEventListener('click', () => setPreview(false));

  const fontDown = el('button', 'term-btn', 'A−');
  fontDown.type = 'button';
  fontDown.title = 'Diminuir fonte (Ctrl+-)';
  fontDown.addEventListener('click', () => { S.fontSize = Math.max(11, S.fontSize - 1); applyFont(); });
  const fontUp = el('button', 'term-btn', 'A+');
  fontUp.type = 'button';
  fontUp.title = 'Aumentar fonte (Ctrl+=)';
  fontUp.addEventListener('click', () => { S.fontSize = Math.min(22, S.fontSize + 1); applyFont(); });
  const wrapBtn = el('button', 'term-btn', 'Wrap');
  wrapBtn.type = 'button';
  wrapBtn.title = 'Quebra de linha';
  wrapBtn.addEventListener('click', () => {
    S.wrap = !S.wrap;
    area.style.whiteSpace = S.wrap ? 'pre-wrap' : 'pre';
    area.setAttribute('wrap', S.wrap ? 'soft' : 'off');
    wrapBtn.classList.toggle('on', S.wrap);
  });

  bar.append(
    el('span', 'fill'),
    fontDown, fontUp, wrapBtn,
    iconButton('play', 'Executar', () => setPreview(!preview.on)),
    iconButton('terminal', 'Terminal', toggleTerminal),
    iconButton('search', 'Localizar', () => {
      findbar.hidden = !findbar.hidden;
      if (!findbar.hidden) { find.focus(); find.select(); }
    })
  );
  api('/studio/assistant/status').then((s) => {
    if (s.enabled) {
      bar.append(iconButton('sparkles', 'Assistente IA', () => {
        ai.hidden = !ai.hidden;
        if (!ai.hidden) aiQ.focus();
      }));
    }
  }).catch(() => {});

  const wrap = el('div', 'codewrap');
  wrap.append(gutter, area);
  const status = el('div', 'ide-status');
  status.append(statusPos, statusLang, statusSize, el('span', 'fill'), statusSave);
  const pane = el('div', 'ide-pane');
  pane.append(bar, fname, findbar, wrap, status, ai);
  layout.append(tree, pane);

  lines();
  mark();
  loadFiles().then(() => {
    const first = version.entry_file && S.files.some((f) => f.path === version.entry_file)
      ? version.entry_file
      : (S.files.find((f) => TEXT_FILE.test(f.path)) || {}).path;
    if (first) openFile(first);
  }).catch((err) => tree.replaceChildren(el('p', 'err', err.message)));

  return {
    el: layout,
    openFile,
    refresh,
    save,
    getFiles: () => S.files,
    isDirty: () => S.dirty,
    get path() { return S.path; }
  };
}
