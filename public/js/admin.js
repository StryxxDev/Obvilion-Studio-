const root = $('#admin');
let me = null;
let tab = 'overview';

const statusLabel = { draft: 'Rascunho', published: 'Publicado', unpublished: 'Despublicado', suspended: 'Suspenso' };
const bytes = (n) => (n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : n < 1073741824 ? (n / 1048576).toFixed(1) + ' MB' : (n / 1073741824).toFixed(2) + ' GB');

function btn(label, fn, cls) {
  const b = el('button', cls || 'bsec', label);
  b.type = 'button';
  b.addEventListener('click', async () => {
    b.disabled = true;
    try { await fn(); } catch (err) { toast(err.message); } finally { b.disabled = false; }
  });
  return b;
}

function row(title, meta, tools) {
  const r = el('div', 'arow');
  const left = el('div', 'pinfo');
  left.append(el('strong', '', title), el('span', 'muted', meta));
  const t = el('div', 'vtools');
  t.append(...tools);
  r.append(left, t);
  return r;
}

async function overview(box) {
  const s = await api('/admin/stats');
  const cells = [['Denúncias abertas', s.open_reports], ['Avaliações', s.reviews], ['Usuários', s.users], ['Desenvolvedores', s.developers], ['Jogos', s.games], ['Publicados', s.published], ['Versões', s.versions], ['Armazenamento', bytes(s.storage_bytes)], ['Partidas', s.plays]];
  const grid = el('div', 'stats');
  for (const [k, v] of cells) {
    const c = el('div', 'stat');
    c.append(el('span', 'muted', k), el('strong', '', String(v)));
    grid.append(c);
  }
  box.append(grid);
}

async function games(box) {
  const list = await api('/admin/games');
  if (!list.length) box.append(el('p', 'muted', 'Nenhum jogo cadastrado.'));
  for (const g of list) {
    const tools = [];
    const refresh = () => paint();
    if (me.role === 'admin') tools.push(btn(g.featured ? 'Remover destaque' : 'Destacar', async () => { await api(`/admin/games/${g.id}/featured`, { method: 'POST', json: { featured: !g.featured } }); refresh(); }));
    if (g.status === 'suspended') tools.push(btn('Reativar', async () => { await api(`/admin/games/${g.id}/unsuspend`, { method: 'POST' }); refresh(); }));
    else tools.push(btn('Suspender', async () => {
      const reason = prompt('Motivo da suspensão (o desenvolvedor poderá ver):');
      if (!reason) return;
      await api(`/admin/games/${g.id}/suspend`, { method: 'POST', json: { reason } });
      refresh();
    }));
    const meta = `${statusLabel[g.status] || g.status}, por ${g.owner}, ${g.play_count} partida(s)${g.featured ? ', em destaque' : ''}${g.suspended_reason ? ', motivo: ' + g.suspended_reason : ''}`;
    box.append(row(g.name, meta, tools));
  }
}

async function users(box) {
  const q = el('input');
  q.placeholder = 'Buscar por nome ou e-mail';
  q.setAttribute('aria-label', 'Buscar usuários');
  const list = el('div');
  box.append(el('div', 'field', ''), list);
  box.firstChild.append(q);
  const load = async () => {
    const rows = await api('/admin/users?q=' + encodeURIComponent(q.value.trim()));
    list.replaceChildren(...rows.map((u) => {
      const sel = el('select');
      sel.setAttribute('aria-label', 'Papel de ' + u.username);
      for (const r of ['user', 'developer', 'moderator', 'admin']) sel.append(new Option(r, r, false, r === u.role));
      sel.disabled = u.id === me.id;
      sel.addEventListener('change', async () => {
        try { await api(`/admin/users/${u.id}/role`, { method: 'POST', json: { role: sel.value } }); toast('Papel atualizado'); } catch (err) { toast(err.message); load(); }
      });
      const ver = btn(u.verified ? 'Remover selo' : 'Verificar', async () => {
        const next = !u.verified;
        await api(`/admin/users/${u.id}/verified`, { method: 'POST', json: { verified: next } });
        toast(next ? 'Conta verificada' : 'Selo removido');
        await load();
      });
      const r = row(u.username + (u.verified ? ' 🔨' : ''), `${u.email}, desde ${fmtDate(u.created_at)}`, [ver, sel]);
      return r;
    }));
    if (!rows.length) list.append(el('p', 'muted', 'Nenhum usuário encontrado.'));
  };
  let timer;
  q.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => load().catch((e) => toast(e.message)), 250); });
  await load();
}

async function categories(box) {
  const cats = await api('/categories');
  const name = el('input');
  name.placeholder = 'Nova categoria';
  name.setAttribute('aria-label', 'Nome da nova categoria');
  name.maxLength = 40;
  const form = el('div', 'findbar');
  form.append(name, btn('Adicionar', async () => {
    await api('/admin/categories', { method: 'POST', json: { name: name.value } });
    paint();
  }, 'btn small'));
  box.append(form);
  const list = el('div', 'cats');
  list.style.marginTop = '16px';
  list.append(...cats.map((c) => { const s = el('span', 'cat'); s.append(c.name, el('span', '', String(c.game_count))); return s; }));
  box.append(list);
}

const reasonLabel = { inappropriate: 'Conteúdo impróprio', broken: 'Jogo quebrado', copyright: 'Direitos autorais', malicious: 'Conteúdo malicioso', other: 'Outro motivo' };

async function reports(box) {
  const list = await api('/admin/reports');
  if (!list.length) box.append(el('p', 'muted', 'Nenhuma denúncia em aberto.'));
  for (const r of list) {
    const open = el('a', 'bsec', 'Ver jogo');
    open.href = '/games/' + encodeURIComponent(r.slug);
    const tools = [open,
      btn('Suspender jogo', async () => {
        const reason = prompt('Motivo da suspensão (o desenvolvedor poderá ver):', reasonLabel[r.reason]);
        if (!reason) return;
        await api(`/admin/games/${r.game_id}/suspend`, { method: 'POST', json: { reason } });
        await api(`/admin/reports/${r.id}/close`, { method: 'POST', json: { status: 'resolved' } });
        paint();
      }),
      btn('Descartar', async () => { await api(`/admin/reports/${r.id}/close`, { method: 'POST', json: { status: 'dismissed' } }); paint(); }),
      btn('Resolver', async () => { await api(`/admin/reports/${r.id}/close`, { method: 'POST', json: { status: 'resolved' } }); paint(); }, 'btn small')];
    box.append(row(`${r.game_name}: ${reasonLabel[r.reason]}`, `${r.reporter}, ${new Date(r.created_at).toLocaleString('pt-BR')}${r.details ? '. ' + r.details : ''}`, tools));
  }
}

async function audit(box) {
  const rows = await api('/admin/audit');
  if (!rows.length) box.append(el('p', 'muted', 'Sem registros.'));
  for (const a of rows) box.append(row(a.action, `${a.username || 'sistema'}, ${new Date(a.created_at).toLocaleString('pt-BR')}, ${a.target_type} ${a.target_id.slice(0, 8)}`, []));
}

async function paint() {
  const defs = me.role === 'admin'
    ? [['overview', 'Visão geral', overview], ['games', 'Jogos', games], ['reports', 'Denúncias', reports], ['users', 'Usuários', users], ['categories', 'Categorias', categories], ['audit', 'Auditoria', audit]]
    : [['games', 'Jogos', games], ['reports', 'Denúncias', reports]];
  if (!defs.some((d) => d[0] === tab)) tab = defs[0][0];
  const tabs = el('div', 'tabs studio-tabs admin-tabs');
  tabs.setAttribute('role', 'tablist');
  tabs.append(...defs.map(([key, label]) => {
    const b = el('button', '', label);
    b.type = 'button';
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', String(tab === key));
    b.addEventListener('click', () => { tab = key; paint(); });
    return b;
  }));
  const box = el('div');
  root.replaceChildren(el('h1', '', 'Painel administrativo'), tabs, box);
  try {
    await defs.find((d) => d[0] === tab)[2](box);
  } catch (err) {
    box.append(el('p', 'err', err.message));
  }
}

(async () => {
  me = await mountAuth($('#auth-slot'));
  if (!me) {
    location.href = '/login?next=/admin';
    return;
  }
  if (me.role !== 'admin' && me.role !== 'moderator') {
    const n = el('div', 'notice');
    n.append(el('h1', '', 'Acesso restrito'), el('p', '', 'Esta área é exclusiva da administração.'));
    root.replaceChildren(n);
    return;
  }
  paint();
})();
