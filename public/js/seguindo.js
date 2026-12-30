const feedEl = $('#feed');
const moreBtn = $('#feed-more');
const gamesEl = $('#games');
const followingEl = $('#following');
let cursor = 0;

function ago(d) {
  const s = Math.max(0, (Date.now() - new Date(d).getTime()) / 1000);
  if (s < 60) return 'agora';
  if (s < 3600) return Math.floor(s / 60) + ' min';
  if (s < 86400) return Math.floor(s / 3600) + ' h';
  if (s < 7 * 86400) return Math.floor(s / 86400) + ' d';
  return fmtDate(d);
}

function feedItem(n) {
  const li = el('li', 'feed-item' + (n.unread ? ' unread' : ''));
  const a = el('a', 'feed-link');
  a.href = '/games/' + encodeURIComponent(n.slug);

  const thumb = el('div', 'feed-thumb');
  const art = n.cover_url || n.banner_url;
  if (art) {
    const i = new Image();
    i.src = art;
    i.alt = '';
    i.loading = 'lazy';
    i.decoding = 'async';
    thumb.append(i);
  } else {
    thumb.style.setProperty('--h', hue(n.name));
    thumb.append(el('span', 'card-initial', n.name.charAt(0).toUpperCase()));
  }

  const body = el('div', 'feed-body');
  const who = el('div', 'feed-who');
  who.append(userName(n.actor, n.actor_verified, 14), el('span', '', n.kind === 'game_published' ? 'publicou um jogo novo' : 'atualizou um jogo'));
  const title = el('strong', 'feed-title', n.name);
  const meta = el('div', 'feed-meta muted small');
  meta.append(el('span', '', ago(n.created_at)));
  if (n.kind === 'game_updated' && n.version) meta.append(el('span', '', 'versão ' + n.version));
  if (n.category) meta.append(el('span', '', n.category));
  body.append(who, title, meta);
  if (n.kind === 'game_updated' && n.note) body.append(el('p', 'feed-note', n.note));

  a.append(thumb, body);
  if (n.unread) a.append(el('span', 'feed-dot', ''));
  li.append(a);
  return li;
}

async function loadFeed(more) {
  const data = await api('/social/feed?limit=15' + (more && cursor ? '&before=' + cursor : ''));
  if (!more) feedEl.replaceChildren();
  feedEl.append(...data.items.map(feedItem));
  if (data.items.length) cursor = data.items[data.items.length - 1].id;
  moreBtn.hidden = !data.has_more;
  if (!feedEl.children.length) {
    const empty = el('li', 'muted feed-empty', 'Nada por aqui ainda. Siga criadores na página de um jogo e você vê quando eles publicarem ou atualizarem algo.');
    feedEl.append(empty);
  }
  return data;
}

async function loadFollowing() {
  const list = await api('/social/following');
  followingEl.replaceChildren();
  if (!list.length) {
    followingEl.append(el('li', 'muted small', 'Você ainda não segue ninguém.'));
    return;
  }
  for (const u of list) {
    const li = el('li', 'following-row');
    const name = el('span', 'following-name');
    name.append(userName(u.username, u.verified, 14), el('small', 'muted', u.games === 1 ? '1 jogo' : u.games + ' jogos'));
    const un = el('button', 'follow-btn on');
    un.type = 'button';
    un.append(icon('check', 14), el('span', '', 'Seguindo'));
    un.addEventListener('click', async () => {
      un.disabled = true;
      try {
        await api('/social/follow/' + encodeURIComponent(u.username), { method: 'DELETE' });
        li.remove();
        toast('Você deixou de seguir ' + u.username);
        if (!followingEl.children.length) loadFollowing();
        loadGames();
      } catch (err) {
        toast(err.message);
        un.disabled = false;
      }
    });
    li.append(avatarEl(u, 36), name, un);
    followingEl.append(li);
  }
}

async function loadGames() {
  const list = await api('/social/following/games');
  gamesEl.replaceChildren(...list.map((g) => gameCard(g)));
  if (!list.length) gamesEl.replaceChildren(el('p', 'muted', 'Os jogos de quem você segue aparecem aqui.'));
}

(async () => {
  const user = await mountAuth($('#auth-slot'));
  if (!user) {
    location.href = '/login?next=' + encodeURIComponent('/seguindo');
    return;
  }
  moreBtn.addEventListener('click', () => loadFeed(true).catch((e) => toast(e.message)));
  try {
    await Promise.all([loadFeed(false), loadFollowing(), loadGames()]);
  } catch (e) {
    feedEl.replaceChildren(el('li', 'muted', e.message));
    return;
  }
  // abrir a página conta como ver as novidades
  api('/social/feed/read', { method: 'POST' }).then(() => { if (window.setFeedBadge) window.setFeedBadge(0); }).catch(() => {});
})();
