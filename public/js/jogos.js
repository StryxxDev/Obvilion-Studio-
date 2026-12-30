const params = new URLSearchParams(location.search);
const state = { category: params.get('category') || '', sort: ['recent', 'popular', 'rating', 'name'].includes(params.get('sort')) ? params.get('sort') : loadPrefs().sortdef };

function syncUrl() {
  const p = new URLSearchParams();
  if (state.category) p.set('category', state.category);
  if (state.sort !== loadPrefs().sortdef) p.set('sort', state.sort);
  history.replaceState(null, '', location.pathname + (p.size ? '?' + p : '') + location.hash);
}

function chip(label, slug, count) {
  const b = el('button', 'cat', label);
  b.type = 'button';
  b.dataset.slug = slug;
  b.setAttribute('aria-pressed', String(state.category === slug));
  if (count !== undefined) b.append(el('span', '', String(count)));
  b.addEventListener('click', () => {
    state.category = slug;
    paintChips();
    syncUrl();
    load();
  });
  return b;
}

function paintChips() {
  document.querySelectorAll('#chips .cat').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.slug === state.category)));
}

async function load() {
  const q = new URLSearchParams({ sort: state.sort });
  if (state.category) q.set('category', state.category);
  const lib = $('#library');
  const empty = $('#empty');
  try {
    const games = await api('/games?' + q);
    lib.replaceChildren(...games.map((g) => gameCard(g)));
    $('#count').textContent = games.length === 1 ? '1 jogo' : games.length + ' jogos';
    empty.hidden = games.length > 0;
    if (!games.length) empty.textContent = state.category ? 'Nenhum jogo nessa categoria ainda. Escolha outra ou veja todos.' : 'Nenhum jogo publicado ainda. Seja o primeiro: abra o Studio e publique o seu.';
  } catch (err) {
    lib.replaceChildren();
    $('#count').textContent = '';
    empty.hidden = false;
    empty.textContent = err.message;
  }
}

// Alterna entre a lista de jogos e as missões (botão no topo; endereço /jogos#missoes).
const missionsBtnSlot = $('#head-actions');
async function showView() {
  const missions = location.hash === '#missoes';
  $('#vista-jogos').hidden = missions;
  $('#vista-missoes').hidden = !missions;
  const btn = missions ? withIcon('back', 'Voltar aos jogos', 'btn small') : withIcon('sparkles', 'Missões', 'btn small');
  btn.addEventListener('click', () => {
    if (missions) history.pushState(null, '', location.pathname + location.search);
    else history.pushState(null, '', location.pathname + location.search + '#missoes');
    showView();
  });
  missionsBtnSlot.replaceChildren(btn);
  if (missions) {
    $('#vista-missoes').replaceChildren(el('p', 'muted', 'Carregando…'));
    $('#vista-missoes').replaceChildren(await renderMissions());
  }
}
window.addEventListener('popstate', showView);

(async () => {
  showView();
  $('#f-sort').value = state.sort;
  $('#f-sort').addEventListener('change', (e) => { state.sort = e.target.value; syncUrl(); load(); });
  const cats = await api('/categories').catch(() => []);
  $('#chips').replaceChildren(chip('Todos', ''), ...cats.filter((c) => c.game_count > 0).map((c) => chip(c.name, c.slug, c.game_count)));
  load();
})();
