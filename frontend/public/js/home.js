function image(src, alt, eager) {
  const img = new Image();
  img.src = src;
  img.alt = alt;
  img.decoding = 'async';
  if (!eager) img.loading = 'lazy';
  return img;
}

function fill(container, games, compact) {
  container.replaceChildren(...games.map((g) => gameCard(g, compact)));
}

const withArrow = (node, text) => {
  node.replaceChildren(el('span', '', text), icon('arrow', 16));
  return node;
};

function renderFan(games) {
  const fan = $('#fan');
  const picks = games.slice(0, 3);
  const fallback = [['Seu jogo', 262], ['Aqui', 330], ['Em breve', 18]];
  const nodes = [0, 1, 2].map((i) => {
    const g = picks[i];
    const c = el('div', 'cart c' + i);
    c.style.setProperty('--h', g ? hue(g.name) : fallback[i][1]);
    const art = g && (g.cover_url || g.banner_url);
    if (art) c.append(image(art, '', true));
    else c.append(el('span', 'big', (g ? g.name : fallback[i][0]).charAt(0).toUpperCase()));
    c.append(el('b', '', g ? g.name : fallback[i][0]));
    return c;
  });
  const sparks = [['8%', '12%', '#ffffff', '0s'], ['90%', '22%', '#bdbdbd', '1.2s'], ['16%', '84%', '#8f8f8f', '2.1s'], ['84%', '78%', '#d4d4d4', '.6s']].map(([l, t, bg, d]) => {
    const s = el('i', 'spark');
    Object.assign(s.style, { left: l, top: t, background: bg, animationDelay: d });
    return s;
  });
  fan.replaceChildren(...sparks, ...nodes);
}

function renderStats(games) {
  const plays = games.reduce((n, g) => n + (g.play_count || 0), 0);
  const cats = new Set(games.map((g) => g.category).filter(Boolean)).size;
  const pill = (ic, n, label) => {
    const p = el('span', 'pill');
    p.append(icon(ic, 16), el('b', '', String(n)), el('span', '', label));
    return p;
  };
  $('#stats').replaceChildren(
    pill('gamepad', games.length, games.length === 1 ? 'jogo' : 'jogos'),
    pill('play', plays, plays === 1 ? 'partida' : 'partidas'),
    pill('layers', cats, cats === 1 ? 'categoria' : 'categorias')
  );
}

function renderFeatured(featured) {
  $('#destaques').hidden = !featured.length;
  if (!featured.length) return;
  const [first, ...rest] = featured;
  const lead = el('a', 'lead');
  lead.href = '/games/' + encodeURIComponent(first.slug);
  const art = first.banner_url || first.cover_url;
  if (art) lead.append(image(art, '', true));
  const body = el('div', 'lead-body');
  body.append(el('h1', '', first.name), el('p', '', first.description));
  const play = el('span', 'btn');
  play.append(icon('play', 16), el('span', '', 'Jogar agora'));
  body.append(play);
  lead.append(body);
  const nodes = [lead];
  if (rest.length) {
    const side = el('div', 'side');
    side.append(...rest.slice(0, 2).map((g) => gameCard(g, true)));
    nodes.push(side);
  }
  $('#hero').replaceChildren(...nodes);
}

function renderCategories(cats) {
  const withGames = cats.filter((c) => c.game_count > 0);
  $('#categorias').hidden = !withGames.length;
  $('#cats').replaceChildren(...withGames.map((c) => {
    const a = el('a', 'tile');
    a.href = '/jogos?category=' + encodeURIComponent(c.slug);
    a.style.setProperty('--h', hue(c.name));
    a.append(el('strong', '', c.name), el('span', '', c.game_count === 1 ? '1 jogo' : c.game_count + ' jogos'));
    return a;
  }));
}

async function init() {
  $('#year').textContent = '© ' + new Date().getFullYear();
  withArrow($('#cta-play'), 'Explorar jogos');
  withArrow($('#cta-studio'), 'Abrir Studio');
  withArrow($('#promo-cta'), 'Criar minha aplicação');
  withArrow($('#all-pop'), 'Ver todos');
  withArrow($('#all-rec'), 'Ver todos');
  renderFan([]);
  try {
    const [cats, featured, all, recent] = await Promise.all([
      api('/categories'),
      api('/games?featured=true&limit=3&sort=popular'),
      api('/games?sort=popular&limit=100'),
      api('/games?sort=recent&limit=10')
    ]);
    renderStats(all);
    renderFan(featured.length ? [...featured, ...all] : all);
    renderFeatured(featured);
    renderCategories(cats);
    const played = all.filter((g) => g.play_count > 0).slice(0, 10);
    $('#populares').hidden = !played.length;
    fill($('#popular-row'), played);
    $('#lancamentos').hidden = !recent.length;
    fill($('#recent-row'), recent);
  } catch (err) {
    $('#stats').replaceChildren(el('span', 'pill', err.message));
  }
  api('/auth/me').then((u) => {
    const hello = $('#hello');
    hello.hidden = false;
    hello.replaceChildren(el('i', '', u.username.charAt(0).toUpperCase()), el('span', '', 'Olá, ' + u.username));
  }).catch(() => {});
  api('/me/history?limit=10').then((list) => {
    $('#continuar').hidden = !list.length;
    fill($('#continue-row'), list);
  }).catch(() => {});
}

init();
