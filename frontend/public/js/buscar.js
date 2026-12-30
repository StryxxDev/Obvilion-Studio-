const input = $('#q');
$('#s-icon').replaceWith(icon('search', 22));
let seq = 0;

function debounce(fn, ms) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

async function suggestions() {
  const box = $('#suggest');
  try {
    const [cats, popular] = await Promise.all([api('/categories'), api('/games?sort=popular&limit=6')]);
    const parts = [];
    const withGames = cats.filter((c) => c.game_count > 0);
    if (withGames.length) {
      const head = el('div', 'block-head');
      head.append(el('h2', '', 'Explorar por categoria'));
      const tiles = el('div', 'tiles');
      for (const c of withGames) {
        const a = el('a', 'tile');
        a.href = '/jogos?category=' + encodeURIComponent(c.slug);
        a.style.setProperty('--h', hue(c.name));
        a.append(el('strong', '', c.name), el('span', '', c.game_count === 1 ? '1 jogo' : c.game_count + ' jogos'));
        tiles.append(a);
      }
      parts.push(head, tiles);
    }
    if (popular.length) {
      const head = el('div', 'block-head');
      head.style.marginTop = '36px';
      head.append(el('h2', '', 'Em alta'));
      const row = el('div', 'row');
      row.append(...popular.map((g) => gameCard(g)));
      parts.push(head, row);
    }
    box.replaceChildren(...parts);
  } catch {
    box.replaceChildren();
  }
}

async function run() {
  const q = input.value.trim();
  const my = ++seq;
  const results = $('#results');
  const empty = $('#empty');
  $('#suggest').hidden = q.length > 0;
  if (!q) {
    results.replaceChildren();
    $('#count').textContent = '';
    empty.hidden = true;
    history.replaceState(null, '', '/buscar');
    return;
  }
  history.replaceState(null, '', '/buscar?q=' + encodeURIComponent(q));
  try {
    const games = await api('/games?sort=popular&q=' + encodeURIComponent(q));
    if (my !== seq) return;
    results.replaceChildren(...games.map((g) => gameCard(g)));
    $('#count').textContent = games.length === 1 ? '1 resultado' : games.length + ' resultados';
    empty.hidden = games.length > 0;
    if (!games.length) empty.textContent = `Nada encontrado para "${q}". Confira a grafia ou procure por outra palavra.`;
  } catch (err) {
    if (my !== seq) return;
    results.replaceChildren();
    empty.hidden = false;
    empty.textContent = err.message;
  }
}

input.addEventListener('input', debounce(run, 250));
$('#search-form').addEventListener('submit', (e) => { e.preventDefault(); run(); });
input.value = new URLSearchParams(location.search).get('q') || '';
suggestions();
run();
input.focus();
