'use strict';

const root = $('#profile-root');
const username = decodeURIComponent((location.pathname.split('/')[2] || '').replace(/^@/, ''));

function fmtNum(n) {
  if (n >= 1000000) return (n / 1000000).toFixed(1).replace(/\.0$/, '') + 'M';
  if (n >= 10000) return Math.round(n / 1000) + ' mil';
  if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, '') + ' mil';
  return String(n);
}

function igGameCard(g) {
  const a = el('a', 'ig-cell');
  a.href = '/games/' + encodeURIComponent(g.slug);
  a.title = g.name;
  const art = g.cover_url || g.banner_url;
  if (art) {
    const img = new Image();
    img.src = art;
    img.alt = g.name;
    img.loading = 'lazy';
    img.decoding = 'async';
    a.append(img);
  } else {
    a.style.setProperty('--h', hue(g.name));
    a.append(el('span', 'ig-initial', g.name.charAt(0).toUpperCase()));
  }
  const overlay = el('div', 'ig-overlay');
  overlay.append(el('span', 'ig-name', g.name));
  if (g.play_count) {
    const plays = el('span', 'ig-plays');
    plays.append(icon('play', 12), el('span', '', fmtNum(g.play_count)));
    overlay.append(plays);
  }
  a.append(overlay);
  return a;
}

function shareProfile(p) {
  const url = location.origin + '/u/' + encodeURIComponent(p.username);
  const title = '@' + p.username + ' no Obvilion Studio';
  if (navigator.share) {
    navigator.share({ title, url }).catch((err) => {
      if (!err || err.name !== 'AbortError') copyProfile(url);
    });
  } else {
    copyProfile(url);
  }
}

async function copyProfile(url) {
  try {
    await navigator.clipboard.writeText(url);
    toast('Link do perfil copiado');
  } catch {
    toast(url, 4000);
  }
}

function render(p, me) {
  document.title = p.username + ' — Obvilion Studio';

  const head = el('div', 'ig-head');
  const av = avatarEl(p, 96);
  av.classList.add('ig-avatar');

  const meta = el('div', 'ig-meta');
  const nameRow = el('div', 'ig-name-row');
  const un = el('h1', 'ig-username');
  un.append(userName(p.username, p.verified, 18, false));
  nameRow.append(un);

  const actions = el('div', 'ig-actions');
  if (p.is_me) {
    const edit = el('button', 'bsec small');
    edit.type = 'button';
    edit.append(icon('pencil', 14), el('span', '', 'Editar perfil'));
    edit.addEventListener('click', () => openProfileEditor(me || p));
    actions.append(edit);
  } else {
    const follow = el('button', 'follow-btn' + (p.following_you ? ' on' : ''));
    follow.type = 'button';
    let on = !!p.following_you;
    let followers = p.followers;
    const paint = () => {
      follow.replaceChildren(icon(on ? 'check' : 'userPlus', 15), el('span', '', on ? 'Seguindo' : 'Seguir'));
      follow.classList.toggle('on', on);
      follow.setAttribute('aria-pressed', String(on));
      const c = head.querySelector('[data-stat=followers]');
      if (c) c.textContent = fmtNum(followers);
    };
    paint();
    follow.addEventListener('click', async () => {
      if (!me) {
        location.href = '/login?next=' + encodeURIComponent(location.pathname);
        return;
      }
      follow.disabled = true;
      try {
        const r = await api('/social/follow/' + encodeURIComponent(p.username), { method: on ? 'DELETE' : 'PUT' });
        on = r.following;
        followers = r.followers;
        paint();
        if (on) toast('Você vai ver os jogos novos de ' + p.username + ' em Seguindo');
      } catch (err) {
        toast(err.message);
      }
      follow.disabled = false;
    });
    actions.append(follow);

    const dm = el('a', 'bsec small');
    dm.href = '/mensagens?to=' + encodeURIComponent(p.username);
    dm.append(icon('chat', 14), el('span', '', 'Mensagem'));
    actions.append(dm);
  }

  const shareBtn = el('button', 'bsec small ig-share');
  shareBtn.type = 'button';
  shareBtn.setAttribute('aria-label', 'Compartilhar perfil');
  shareBtn.append(icon('share', 16));
  shareBtn.addEventListener('click', () => shareProfile(p));
  actions.append(shareBtn);

  nameRow.append(actions);
  meta.append(nameRow);

  const stats = el('ul', 'ig-stats');
  const stat = (key, n, label) => {
    const li = el('li');
    const strong = el('strong');
    strong.dataset.stat = key;
    strong.textContent = fmtNum(n);
    li.append(strong, el('span', '', label));
    return li;
  };
  stats.append(
    stat('games', p.games_count, p.games_count === 1 ? 'jogo' : 'jogos'),
    stat('followers', p.followers, p.followers === 1 ? 'seguidor' : 'seguidores'),
    stat('following', p.following, 'seguindo')
  );
  meta.append(stats);

  head.append(av, meta);

  const tabs = el('div', 'ig-tabs');
  const tabGames = el('button', 'ig-tab on');
  tabGames.type = 'button';
  tabGames.append(icon('gamepad', 16), el('span', '', 'Jogos'));
  tabs.append(tabGames);

  const grid = el('div', 'ig-grid');
  if (p.games && p.games.length) {
    grid.append(...p.games.map(igGameCard));
  } else {
    const empty = el('div', 'ig-empty');
    empty.append(
      el('p', '', p.is_me ? 'Você ainda não publicou nenhum jogo.' : 'Nenhum jogo publicado ainda.'),
      p.is_me ? (() => { const a = el('a', 'btn small', 'Abrir Studio'); a.href = '/studio'; return a; })() : null
    );
    grid.append(empty);
  }

  root.replaceChildren(head, tabs, grid);
}

(async () => {
  const me = await mountAuth($('#auth-slot'));
  if (!username) {
    root.replaceChildren(el('p', 'muted', 'Usuário não informado.'));
    return;
  }
  try {
    const p = await api('/social/profile/' + encodeURIComponent(username));
    render(p, me);
  } catch (err) {
    root.replaceChildren(el('div', 'notice', ''),);
    const n = root.firstChild;
    n.append(el('h1', '', 'Perfil não encontrado'), el('p', '', err.message || 'Esse usuário não existe.'), (() => {
      const a = el('a', 'btn', 'Voltar');
      a.href = '/';
      return a;
    })());
  }
})();
