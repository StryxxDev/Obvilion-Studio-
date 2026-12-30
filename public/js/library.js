let current = 'favorites';

function achievement(a) {
  const box = el('div', 'ach' + (a.unlocked ? ' on' : ''));
  const bar = el('div', 'bar-track');
  const fill = el('div', 'bar-fill');
  fill.style.width = Math.round((a.progress / a.target) * 100) + '%';
  bar.append(fill);
  box.append(el('strong', '', a.name), el('p', 'muted small', a.description), bar,
    el('span', 'small ' + (a.unlocked ? 'ok' : 'muted'), a.unlocked ? 'Conquistada' : `${a.progress} de ${a.target}`));
  return box;
}

async function load(kind) {
  current = kind;
  $('#t-fav').setAttribute('aria-selected', String(kind === 'favorites'));
  $('#t-his').setAttribute('aria-selected', String(kind === 'history'));
  $('#t-ach').setAttribute('aria-selected', String(kind === 'achievements'));
  const list = $('#list');
  const empty = $('#empty');
  try {
    if (kind === 'achievements') {
      list.className = 'ach-grid';
      list.replaceChildren(...(await api('/me/achievements')).map(achievement));
      empty.hidden = true;
      return;
    }
    list.className = 'grid';
    const games = await api('/me/' + kind);
    list.replaceChildren(...games.map((g) => gameCard(g)));
    empty.hidden = games.length > 0;
    empty.textContent = kind === 'favorites' ? 'Você ainda não favoritou nenhum jogo.' : 'Você ainda não jogou nada.';
  } catch (err) {
    list.replaceChildren();
    empty.hidden = false;
    empty.textContent = err.message;
  }
}

$('#t-fav').addEventListener('click', () => load('favorites'));
$('#t-his').addEventListener('click', () => load('history'));
$('#t-ach').addEventListener('click', () => load('achievements'));

(async () => {
  const user = await mountAuth($('#auth-slot'));
  if (!user) {
    location.href = '/login?next=/library';
    return;
  }
  load(current);
})();
