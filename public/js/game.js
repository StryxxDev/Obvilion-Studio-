const slug = decodeURIComponent(location.pathname.split('/')[2] || '');
const root = $('#game');

function notice(title, text) {
  const n = el('div', 'notice');
  const a = el('a', 'btn', 'Voltar aos jogos');
  a.href = '/jogos';
  n.append(el('h1', '', title), el('p', '', text), a);
  root.replaceChildren(n);
}

function img(src, alt) {
  const i = new Image();
  i.src = src;
  i.alt = alt;
  i.decoding = 'async';
  return i;
}

const loggedOut = (g) => g.favorited === null;
const loginUrl = () => '/login?next=' + encodeURIComponent(location.pathname);
const gameUrl = (g) => location.origin + '/games/' + encodeURIComponent(g.slug);

async function copyLink(g) {
  try {
    await navigator.clipboard.writeText(gameUrl(g));
    toast('Link copiado');
  } catch {
    toast('Não foi possível copiar o link');
  }
}

async function shareNative(g) {
  try {
    await navigator.share({ title: g.name, url: gameUrl(g) });
  } catch (err) {
    if (!err || err.name !== 'AbortError') copyLink(g);
  }
}

// Menu dos três pontinhos: enviar por DM, compartilhar, copiar link e denunciar.
function moreMenu(g) {
  const wrap = el('div', 'more-wrap');
  const btn = el('button', 'bsec more-btn');
  btn.type = 'button';
  btn.setAttribute('aria-label', 'Mais opções');
  btn.setAttribute('aria-haspopup', 'menu');
  btn.setAttribute('aria-expanded', 'false');
  btn.setAttribute('aria-controls', 'game-more');
  btn.append(icon('dots', 20));

  const panel = el('div', 'more-panel');
  panel.id = 'game-more';
  panel.setAttribute('role', 'menu');
  panel.hidden = true;
  const items = [];

  const onDoc = (e) => { if (!wrap.contains(e.target)) close(); };
  const onKey = (e) => {
    if (e.key === 'Escape') { close(true); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const i = items.indexOf(document.activeElement);
      const next = e.key === 'ArrowDown' ? (i + 1) % items.length : (i <= 0 ? items.length - 1 : i - 1);
      items[next].focus();
    }
  };
  function close(refocus) {
    panel.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
    document.removeEventListener('click', onDoc);
    document.removeEventListener('keydown', onKey);
    if (refocus) btn.focus();
  }
  function open() {
    panel.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    document.addEventListener('click', onDoc);
    document.addEventListener('keydown', onKey);
    items[0].focus();
  }
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (panel.hidden) open(); else close();
  });

  const item = (ic, label, fn, cls) => {
    const b = el('button', 'more-item' + (cls ? ' ' + cls : ''));
    b.type = 'button';
    b.setAttribute('role', 'menuitem');
    b.append(icon(ic, 18), el('span', '', label));
    b.addEventListener('click', () => { close(); fn(); });
    items.push(b);
    panel.append(b);
  };
  item('send', 'Enviar por DM', () => shareDialog(g));
  if (navigator.share) item('share', 'Compartilhar jogo…', () => shareNative(g));
  item('link', 'Copiar link do jogo', () => copyLink(g));
  if (g.owner && g.owner.username) {
    item('user', 'Ver perfil do criador', () => { location.href = '/u/' + encodeURIComponent(g.owner.username); });
    item('share', 'Compartilhar perfil', () => {
      const url = location.origin + '/u/' + encodeURIComponent(g.owner.username);
      if (navigator.share) {
        navigator.share({ title: '@' + g.owner.username + ' no Obvilion Studio', url }).catch((err) => {
          if (!err || err.name !== 'AbortError') {
            navigator.clipboard.writeText(url).then(() => toast('Link do perfil copiado')).catch(() => toast(url, 4000));
          }
        });
      } else {
        navigator.clipboard.writeText(url).then(() => toast('Link do perfil copiado')).catch(() => toast(url, 4000));
      }
    });
  }
  panel.append(el('div', 'more-sep'));
  item('flag', 'Denunciar', () => reportDialog(g), 'danger');

  wrap.append(btn, panel);
  return wrap;
}

// Seguir o criador: avisos de jogos novos e atualizações aparecem em /seguindo.
function followBox(g) {
  const box = el('span', 'follow-box');
  const btn = el('button', 'follow-btn');
  btn.type = 'button';
  const count = el('span', 'muted small');
  let on = g.owner.following === true;
  let followers = g.owner.followers || 0;
  const paint = () => {
    btn.replaceChildren(icon(on ? 'check' : 'userPlus', 15), el('span', '', on ? 'Seguindo' : 'Seguir'));
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-pressed', String(on));
    count.textContent = followers ? followers + (followers === 1 ? ' seguidor' : ' seguidores') : '';
  };
  paint();
  btn.addEventListener('click', async () => {
    if (loggedOut(g)) { location.href = loginUrl(); return; }
    btn.disabled = true;
    try {
      const r = await api('/social/follow/' + encodeURIComponent(g.owner.username), { method: on ? 'DELETE' : 'PUT' });
      on = r.following;
      followers = r.followers;
      paint();
      if (on) toast('Você vai ver os jogos novos de ' + g.owner.username + ' em Seguindo');
    } catch (err) {
      toast(err.message);
    }
    btn.disabled = false;
  });
  box.append(btn, count);
  return box;
}

// Janela "Enviar por DM": escolha uma ou várias conversas/pessoas e, se quiser, escreva um recado.
function shareDialog(g) {
  if (loggedOut(g)) { location.href = loginUrl(); return; }
  const dlg = el('dialog', 'dialog share-dialog');
  const form = el('div', 'form');

  const card = el('div', 'share-game');
  const thumb = el('div', 'share-thumb');
  const art = g.cover_url || g.banner_url;
  if (art) thumb.append(img(art, ''));
  else {
    thumb.style.setProperty('--h', hue(g.name));
    thumb.append(el('span', 'card-initial', g.name.charAt(0).toUpperCase()));
  }
  const info = el('div', 'share-info');
  const by = el('small', 'muted');
  if (g.owner) {
    by.append('Por ', userName(g.owner.username, g.owner.verified, 12));
  } else {
    by.textContent = 'Jogo';
  }
  info.append(el('strong', '', g.name), by);
  card.append(thumb, info);

  const search = el('input');
  search.type = 'search';
  search.placeholder = 'Buscar pessoa ou conversa';
  search.setAttribute('aria-label', 'Buscar pessoa ou conversa');
  search.autocomplete = 'off';
  search.maxLength = 24;
  const list = el('ul', 'share-list');
  const note = el('textarea');
  note.maxLength = 500;
  note.rows = 2;
  note.placeholder = 'Escreva uma mensagem (opcional)';
  note.setAttribute('aria-label', 'Mensagem');
  const err = el('p', 'err');
  err.setAttribute('role', 'alert');
  const send = el('button', 'btn small', 'Enviar');
  send.type = 'button';
  send.disabled = true;
  const cancel = el('button', 'bsec', 'Cancelar');
  cancel.type = 'button';
  cancel.addEventListener('click', () => dlg.close());
  const row = el('div', 'actions');
  row.append(send, cancel);

  let convs = [];
  let found = [];
  let loading = true;
  const picked = new Map();
  const convLabel = (c) => c.name || (c.other && c.other.username) || 'Conversa';

  const paintSend = () => {
    send.textContent = picked.size > 1 ? `Enviar (${picked.size})` : 'Enviar';
    send.disabled = !picked.size;
  };

  const targetRow = (t) => {
    const li = el('li');
    const b = el('button', 'share-row' + (picked.has(t.key) ? ' on' : ''));
    b.type = 'button';
    b.setAttribute('aria-pressed', String(picked.has(t.key)));
    const av = t.user ? avatarEl(t.user, 36) : avatarEl({ username: t.label }, 36);
    const txt = el('span', 'share-txt');
    const nm = el('span', 'share-name');
    nm.append(userName(t.label, t.user && t.user.verified, 14));
    txt.append(nm, el('small', 'muted', t.sub));
    const mark = el('span', 'share-mark');
    mark.setAttribute('aria-hidden', 'true');
    if (picked.has(t.key)) mark.append(icon('check', 14));
    b.append(av, txt, mark);
    b.addEventListener('click', () => {
      if (picked.has(t.key)) picked.delete(t.key); else picked.set(t.key, t);
      paintList();
      paintSend();
    });
    li.append(b);
    return li;
  };

  function paintList() {
    const q = search.value.trim().replace(/^@/, '').toLowerCase();
    const direct = new Set(convs.filter((c) => c.other).map((c) => c.other.username.toLowerCase()));
    const targets = convs
      .filter((c) => !q || convLabel(c).toLowerCase().includes(q))
      .slice(0, 30)
      .map((c) => ({ key: 'c:' + c.id, kind: 'conv', id: c.id, label: convLabel(c), user: c.other, sub: c.kind === 'group' ? `Grupo · ${c.member_count} pessoas` : 'Conversa' }));
    for (const u of found) {
      if (direct.has(u.username.toLowerCase())) continue;
      targets.push({ key: 'u:' + u.username.toLowerCase(), kind: 'user', username: u.username, label: u.username, user: u, sub: 'Nova conversa' });
    }
    if (!targets.length) {
      list.replaceChildren(el('li', 'muted small share-empty', loading ? 'Carregando…' : (q ? 'Ninguém encontrado.' : 'Você ainda não tem conversas. Busque uma pessoa pelo nome.')));
      return;
    }
    list.replaceChildren(...targets.map(targetRow));
  }

  let timer = 0;
  search.addEventListener('input', () => {
    paintList();
    clearTimeout(timer);
    const q = search.value.trim().replace(/^@/, '');
    if (q.length < 2) { found = []; paintList(); return; }
    timer = setTimeout(async () => {
      try {
        found = await api('/dm/users?q=' + encodeURIComponent(q));
      } catch {
        found = [];
      }
      if (search.value.trim().replace(/^@/, '') === q) paintList();
    }, 250);
  });

  send.addEventListener('click', async () => {
    if (!picked.size) return;
    send.disabled = true;
    err.textContent = '';
    let ok = 0;
    const failed = [];
    for (const t of [...picked.values()]) {
      try {
        const id = t.kind === 'user' ? (await api('/dm/conversations', { method: 'POST', json: { user: t.username } })).id : t.id;
        await api('/dm/conversations/' + id + '/messages', { method: 'POST', json: { game_slug: g.slug, body: note.value.trim() || undefined } });
        picked.delete(t.key);
        ok++;
      } catch (ex) {
        failed.push(t.label + ': ' + ex.message);
      }
    }
    if (!failed.length) {
      dlg.close();
      toast(ok === 1 ? 'Jogo enviado por DM' : `Jogo enviado para ${ok} conversas`);
      return;
    }
    err.textContent = failed.join(' · ');
    paintList();
    paintSend();
  });

  form.append(el('h2', '', 'Enviar por DM'), card, search, list, note, err, row);
  dlg.addEventListener('close', () => { clearTimeout(timer); dlg.remove(); });
  dlg.append(form);
  document.body.append(dlg);
  dlg.showModal();
  paintList();
  api('/dm/conversations').then((c) => { convs = c; }).catch((ex) => { err.textContent = ex.message; }).finally(() => { loading = false; paintList(); });
}

function render(g) {
  document.title = g.name + ' — Obvilion Studio';
  const back = el('a', 'crumb');
  back.href = '/jogos';
  back.append(icon('back'), el('span', '', 'Jogos'));

  const banner = el('div', 'banner');
  const art = g.banner_url || g.cover_url;
  if (art) banner.append(img(art, 'Banner de ' + g.name));
  else {
    banner.style.setProperty('--h', hue(g.name));
    banner.append(el('span', 'card-initial', g.name.charAt(0).toUpperCase()));
  }

  const play = el('a', 'btn');
  play.href = '/play/' + encodeURIComponent(g.slug);
  play.append(icon('play'), el('span', '', 'Jogar agora'));

  const fav = el('button', 'bsec');
  fav.type = 'button';
  let on = g.favorited === true;
  const paintFav = () => {
    fav.replaceChildren(icon('heart'), el('span', '', on ? 'Nos favoritos' : 'Favoritar'));
    fav.setAttribute('aria-pressed', String(on));
  };
  paintFav();
  fav.addEventListener('click', async () => {
    if (loggedOut(g)) {
      location.href = loginUrl();
      return;
    }
    try {
      await api('/me/favorites/' + encodeURIComponent(g.slug), { method: on ? 'DELETE' : 'PUT' });
      on = !on;
      paintFav();
    } catch (err) {
      toast(err.message);
    }
  });

  const main = el('div', 'game-main');
  const actions = el('div', 'actions');
  actions.append(play, fav, moreMenu(g));
  const head = [el('h1', '', g.name)];
  if (g.owner) {
    const by = el('div', 'owner-line');
    const avLink = el('a', 'owner-av');
    avLink.href = '/u/' + encodeURIComponent(g.owner.username);
    avLink.append(avatarEl(g.owner, 28));
    avLink.setAttribute('aria-label', 'Perfil de ' + g.owner.username);
    by.append(avLink, el('span', '', 'Por'), userName(g.owner.username, g.owner.verified, 16));
    if (!g.owner.is_me) by.append(followBox(g));
    head.push(by);
  }
  main.append(...head, el('p', '', g.description || 'Sem descrição.'), actions);

  const info = el('dl', 'info');
  const rows = [['Categoria', g.category || 'Sem categoria'], ['Versão', g.version], ['Publicado em', fmtDate(g.published_at)], ['Partidas', String(g.play_count)], ['Avaliação', g.rating_count ? `${g.rating_avg.toFixed(1).replace('.', ',')} (${g.rating_count})` : 'Sem avaliações']];
  for (const [k, v] of rows) {
    const d = el('div');
    d.append(el('dt', '', k), el('dd', '', v));
    info.append(d);
  }
  const grid = el('div', 'game-grid');
  grid.append(main, info);
  root.replaceChildren(back, banner, grid);
}

function starInput(initial, onChange) {
  const wrap = el('div', 'stars');
  wrap.setAttribute('role', 'radiogroup');
  wrap.setAttribute('aria-label', 'Sua nota');
  let value = initial || 0;
  const buttons = [1, 2, 3, 4, 5].map((n) => {
    const b = el('button', 'star');
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-label', n + (n === 1 ? ' estrela' : ' estrelas'));
    b.append(icon('star', 26));
    b.addEventListener('click', () => { value = n; paint(); onChange(n); });
    return b;
  });
  const paint = () => buttons.forEach((b, i) => {
    b.classList.toggle('on', i < value);
    b.setAttribute('aria-checked', String(i + 1 === value));
  });
  paint();
  wrap.append(...buttons);
  return wrap;
}

const starsRow = (n, size = 14) => {
  const w = el('span', 'stars-row');
  w.setAttribute('role', 'img');
  w.setAttribute('aria-label', n + ' de 5 estrelas');
  for (let i = 1; i <= 5; i++) {
    const s = icon('star', size);
    s.classList.toggle('on', i <= n);
    w.append(s);
  }
  return w;
};

function reviewItem(r, g) {
  const li = el('li', 'review' + (r.is_mine ? ' mine' : ''));
  const head = el('div', 'review-head');
  const who = el('div', 'review-who');
  const line = el('div', 'review-line');
  line.append(userName(r.username, r.verified, 15));
  if (r.is_mine) line.append(el('span', 'tag', 'Sua avaliação'));
  const edited = new Date(r.updated_at) - new Date(r.created_at) > 60000;
  const sub = el('div', 'review-sub');
  sub.append(starsRow(r.rating), el('span', 'muted small', fmtDate(r.updated_at) + (edited ? ' · editada' : '')));
  who.append(line, sub);
  head.append(avatarEl(r, 34), who);
  li.append(head, el('p', '', r.body));

  if (!r.is_mine || r.helpful) {
    const foot = el('div', 'review-foot');
    const b = el('button', 'helpful');
    b.type = 'button';
    const paint = () => {
      b.replaceChildren(icon('thumb', 15), el('span', '', 'Útil' + (r.helpful ? ' · ' + r.helpful : '')));
      b.classList.toggle('on', !!r.voted);
      b.setAttribute('aria-pressed', String(!!r.voted));
    };
    paint();
    if (r.is_mine) b.disabled = true;
    b.addEventListener('click', async () => {
      if (loggedOut(g)) { location.href = loginUrl(); return; }
      b.disabled = true;
      try {
        const res = await api(`/games/${encodeURIComponent(g.slug)}/reviews/${encodeURIComponent(r.username)}/helpful`, { method: r.voted ? 'DELETE' : 'PUT' });
        r.voted = res.voted;
        r.helpful = res.helpful;
        paint();
      } catch (ex) {
        toast(ex.message);
      }
      b.disabled = false;
    });
    foot.append(b);
    li.append(foot);
  }
  return li;
}

async function reviews(g) {
  const sec = el('section', 'block');
  sec.id = 'avaliacoes';
  root.append(sec);
  const PAGE = 10;
  const view = { sort: 'recent', stars: 0 };
  const base = '/games/' + encodeURIComponent(g.slug) + '/reviews';
  const url = (offset) => `${base}?limit=${PAGE}&offset=${offset}&sort=${view.sort}${view.stars ? '&stars=' + view.stars : ''}`;

  const paintAll = async () => {
    let data;
    try {
      data = await api(url(0));
    } catch {
      sec.remove();
      return;
    }
    const head = el('div', 'block-head');
    head.append(el('h2', '', 'Avaliações'));

    // resumo: as barras também filtram a lista por estrelas
    const summary = el('div', 'rating-summary');
    const big = el('div', 'rating-big');
    big.append(el('strong', '', data.count ? data.average.toFixed(1).replace('.', ',') : '-'));
    if (data.count) big.append(starsRow(Math.round(data.average), 13));
    big.append(el('span', 'muted small', data.count === 1 ? '1 avaliação' : data.count + ' avaliações'));
    const bars = el('div', 'rating-bars');
    const lines = {};
    for (let n = 5; n >= 1; n--) {
      const line = el('button', 'rating-line');
      line.type = 'button';
      line.setAttribute('aria-label', `Mostrar avaliações de ${n} ${n === 1 ? 'estrela' : 'estrelas'} (${data.distribution[n]})`);
      const track = el('div', 'bar-track');
      const fill = el('div', 'bar-fill');
      fill.style.width = (data.count ? (data.distribution[n] / data.count) * 100 : 0) + '%';
      track.append(fill);
      line.append(el('span', 'small muted', String(n)), track, el('span', 'small muted', String(data.distribution[n])));
      line.addEventListener('click', () => {
        view.stars = view.stars === n ? 0 : n;
        reload();
      });
      lines[n] = line;
      bars.append(line);
    }
    summary.append(big, bars);

    // formulário da sua avaliação
    const form = el('form', 'form review-form');
    form.noValidate = true;
    const err = el('p', 'err');
    err.setAttribute('role', 'alert');
    let rating = data.mine ? data.mine.rating : 0;
    const text = el('textarea');
    text.maxLength = 1000;
    text.placeholder = 'Conte o que achou do jogo (opcional)';
    text.setAttribute('aria-label', 'Comentário');
    text.value = data.mine ? data.mine.body : '';
    const counter = el('small', 'muted char-count');
    const paintCount = () => { counter.textContent = text.value.length + '/1000'; };
    paintCount();
    text.addEventListener('input', paintCount);
    const save = el('button', 'btn small', data.mine ? 'Atualizar avaliação' : 'Publicar avaliação');
    save.type = 'submit';
    const tools = el('div', 'actions');
    tools.append(save);
    if (data.mine) {
      const del = el('button', 'bsec', 'Remover');
      del.type = 'button';
      del.addEventListener('click', async () => {
        try { await api(base, { method: 'DELETE' }); toast('Avaliação removida'); paintAll(); } catch (e) { err.textContent = e.message; }
      });
      tools.append(del);
    }
    form.append(starInput(rating, (n) => { rating = n; }), text, counter, err, tools);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (loggedOut(g)) { location.href = loginUrl(); return; }
      if (!rating) { err.textContent = 'Escolha uma nota de 1 a 5 estrelas.'; return; }
      save.disabled = true;
      try {
        await api(base, { method: 'PUT', json: { rating, body: text.value } });
        toast('Avaliação publicada');
        paintAll();
      } catch (ex) {
        err.textContent = ex.message;
        save.disabled = false;
      }
    });

    // lista: ordenar, filtrar e carregar mais
    const bar = el('div', 'review-tools');
    const sortSel = el('select');
    sortSel.setAttribute('aria-label', 'Ordenar avaliações');
    [['recent', 'Mais recentes'], ['helpful', 'Mais úteis'], ['best', 'Maiores notas'], ['worst', 'Menores notas']].forEach(([v, l]) => sortSel.append(new Option(l, v)));
    sortSel.value = view.sort;
    sortSel.addEventListener('change', () => { view.sort = sortSel.value; reload(); });
    const clear = el('button', 'tag clear-filter');
    clear.type = 'button';
    clear.addEventListener('click', () => { view.stars = 0; reload(); });
    bar.append(sortSel, clear);

    const list = el('ul', 'reviews');
    const empty = el('p', 'muted');
    const more = el('button', 'bsec more-reviews', 'Ver mais avaliações');
    more.type = 'button';
    more.hidden = true;
    let shown = 0;
    const fill = (d, append) => {
      if (!append) { list.replaceChildren(); shown = 0; }
      list.append(...d.reviews.map((r) => reviewItem(r, g)));
      shown += d.reviews.length;
      more.hidden = !d.has_more;
      empty.hidden = shown > 0;
      empty.textContent = view.stars
        ? `Nenhum comentário com ${view.stars} ${view.stars === 1 ? 'estrela' : 'estrelas'}.`
        : 'Ainda não há comentários. Seja a primeira pessoa a comentar.';
    };
    const paintFilter = () => {
      for (const n in lines) {
        lines[n].classList.toggle('on', view.stars === Number(n));
        lines[n].setAttribute('aria-pressed', String(view.stars === Number(n)));
      }
      clear.hidden = !view.stars;
      clear.textContent = view.stars ? `${view.stars}★ · limpar filtro` : '';
    };
    async function reload() {
      paintFilter();
      try { fill(await api(url(0)), false); } catch (e) { toast(e.message); }
    }
    more.addEventListener('click', async () => {
      more.disabled = true;
      try { fill(await api(url(shown)), true); } catch (e) { toast(e.message); }
      more.disabled = false;
    });
    paintFilter();
    fill(data, false);

    const layout = el('div', 'reviews-layout');
    const side = el('div');
    side.append(summary, form);
    const col = el('div', 'reviews-col');
    col.append(bar, list, empty, more);
    layout.append(side, col);
    sec.replaceChildren(head, layout);
  };
  await paintAll();
}

function reportDialog(g) {
  if (g.favorited === null) { location.href = '/login?next=' + encodeURIComponent(location.pathname); return; }
  const dlg = el('dialog', 'dialog');
  const form = el('form', 'form');
  form.method = 'dialog';
  const reason = el('select');
  reason.setAttribute('aria-label', 'Motivo');
  [['broken', 'O jogo não funciona'], ['inappropriate', 'Conteúdo impróprio'], ['copyright', 'Direitos autorais'], ['malicious', 'Conteúdo malicioso'], ['other', 'Outro motivo']]
    .forEach(([v, l]) => reason.append(new Option(l, v)));
  const details = el('textarea');
  details.maxLength = 1000;
  details.placeholder = 'Detalhes (opcional)';
  details.setAttribute('aria-label', 'Detalhes');
  const err = el('p', 'err');
  err.setAttribute('role', 'alert');
  const send = el('button', 'btn small', 'Enviar denúncia');
  send.type = 'submit';
  const cancel = el('button', 'bsec', 'Cancelar');
  cancel.type = 'button';
  cancel.addEventListener('click', () => dlg.close());
  const row = el('div', 'actions');
  row.append(send, cancel);
  form.append(el('h2', '', 'Denunciar ' + g.name), el('p', 'muted small', 'A moderação vai analisar. Denúncias falsas repetidas podem limitar sua conta.'), field(reason), field(details), err, row);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    send.disabled = true;
    try {
      await api('/games/' + encodeURIComponent(g.slug) + '/report', { method: 'POST', json: { reason: reason.value, details: details.value } });
      dlg.close();
      toast('Denúncia enviada');
    } catch (ex) {
      err.textContent = ex.message;
      send.disabled = false;
    }
  });
  dlg.addEventListener('close', () => dlg.remove());
  dlg.append(form);
  document.body.append(dlg);
  dlg.showModal();
}

function field(input) {
  const l = el('label', 'field');
  l.append(input);
  return l;
}

async function ranking(g) {
  try {
    const r = await api('/games/' + encodeURIComponent(g.slug) + '/leaderboard?limit=10');
    if (!r.enabled || !r.entries.length) return;
    const sec = el('section', 'block');
    const head = el('div', 'block-head');
    head.append(el('h2', '', r.name));
    const list = el('ol', 'rank');
    for (const e of r.entries) {
      const li = el('li');
      const rn = el('span', 'rn');
      rn.append(userName(e.username, e.verified, 15));
      li.append(el('span', 'rk', String(e.rank)), rn, el('strong', '', e.score.toLocaleString('pt-BR')));
      list.append(li);
    }
    sec.append(head, list);
    if (r.me) sec.append(el('p', 'muted', `Sua posição: ${r.me.rank}º com ${r.me.score.toLocaleString('pt-BR')}`));
    root.append(sec);
  } catch {
    return;
  }
}

async function related(g) {
  if (!g.category_slug) return;
  try {
    const list = (await api('/games?category=' + encodeURIComponent(g.category_slug) + '&limit=7')).filter((x) => x.slug !== g.slug).slice(0, 6);
    if (!list.length) return;
    const sec = el('section', 'block');
    const head = el('div', 'block-head');
    head.append(el('h2', '', 'Jogos relacionados'));
    const grid = el('div', 'grid');
    grid.append(...list.map((x) => gameCard(x)));
    sec.append(head, grid);
    root.append(sec);
  } catch {
    return;
  }
}

(async () => {
  try {
    const g = await api('/games/' + encodeURIComponent(slug));
    render(g);
    api('/games/' + encodeURIComponent(g.slug) + '/visit', { method: 'POST' }).catch(() => {});
    await ranking(g);
    await reviews(g);
    await related(g);
  } catch (err) {
    if (err.status === 404) notice('Jogo não encontrado', 'Ele pode ter sido removido ou ainda não foi publicado.');
    else notice('Não foi possível carregar', err.message);
  }
})();
