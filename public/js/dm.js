'use strict';

const root = $('#dm');
const REACTIONS = ['❤️', '😂', '😮', '😢', '👍', '🔥'];
const PICKER = ['😀', '😂', '🤣', '😊', '😍', '😘', '😎', '🤔', '😅', '😭', '😡', '🥳', '👍', '👎', '👏', '🙏', '🔥', '❤️', '💔', '✨', '🎮', '🏆', '💀', '👀', '🤝', '💯', '🎉', '😴', '🤯', '😬', '🙌', '😉'];
const POLL_MS = 3000;
const LIST_MS = 8000;
const fine = window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches;

const S = {
  me: null,
  convs: [],
  filter: '',
  activeId: '',
  active: null,
  messages: [],
  reads: {},
  typing: [],
  hasMore: false,
  replyTo: null,
  editing: null,
  selected: 0,
  sig: '',
  token: 0,
  cameFromList: false,
  pollTimer: 0,
  lastTypingPing: 0
};

// ---------- utilidades ----------
const dayKey = (d) => new Date(d).toDateString();
const hhmm = (d) => new Date(d).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

function listTime(d) {
  const t = new Date(d);
  const now = new Date();
  if (t.toDateString() === now.toDateString()) return hhmm(t);
  const diff = (now - t) / 86400000;
  if (diff < 2) return 'Ontem';
  if (diff < 7) return t.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
  return t.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

function dayLabel(d) {
  const t = new Date(d);
  const now = new Date();
  if (t.toDateString() === now.toDateString()) return 'Hoje';
  if ((now - t) / 86400000 < 2 && new Date(now - 86400000).toDateString() === t.toDateString()) return 'Ontem';
  return t.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: t.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
}

function avatar(name, kind, cls, url) {
  const a = el('span', 'dm-av' + (cls ? ' ' + cls : ''));
  a.style.setProperty('--h', hue(name || '?'));
  a.setAttribute('aria-hidden', 'true');
  const initial = (name || '?').charAt(0).toUpperCase();
  if (kind === 'group') {
    a.append(icon('users', cls === 'lg' ? 30 : cls === 'sm' ? 14 : 20));
  } else if (url) {
    const img = el('img');
    img.alt = '';
    img.src = url;
    img.referrerPolicy = 'no-referrer';
    img.addEventListener('error', () => { img.remove(); a.textContent = initial; });
    a.append(img);
  } else {
    a.textContent = initial;
  }
  return a;
}

function linkify(text) {
  const frag = document.createDocumentFragment();
  let last = 0;
  for (const m of text.matchAll(/\bhttps?:\/\/[^\s<>"']+/gi)) {
    let url = m[0];
    const trail = url.match(/[.,!?;:)\]]+$/);
    if (trail) url = url.slice(0, -trail[0].length);
    if (m.index > last) frag.append(text.slice(last, m.index));
    const a = el('a', 'dm-link', url);
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer nofollow';
    frag.append(a);
    last = m.index + url.length;
  }
  if (last < text.length) frag.append(text.slice(last));
  return frag;
}

function iconBtn(name, label, cls) {
  const b = el('button', cls || 'dm-iconbtn');
  b.type = 'button';
  b.title = label;
  b.setAttribute('aria-label', label);
  b.append(icon(name, 18));
  return b;
}

const convName = (c) => c.name || 'Conversa';

// ---------- esqueleto da tela ----------
const listPane = el('aside', 'dm-list');
const chatPane = el('section', 'dm-chat');
chatPane.dataset.state = 'empty';
root.append(listPane, chatPane);

// lista
const newBtn = iconBtn('pencil', 'Nova conversa');
const listHead = el('div', 'dm-list-head');
listHead.append(el('h1', '', 'DMs'), newBtn);
const searchBox = el('div', 'dm-search');
const searchInput = el('input');
searchInput.type = 'search';
searchInput.placeholder = 'Buscar conversas';
searchInput.setAttribute('aria-label', 'Buscar conversas');
searchBox.append(searchInput);
const convList = el('ul', 'dm-convs');
const listEmpty = el('p', 'dm-empty');
listPane.append(listHead, searchBox, convList, listEmpty);

// chat
const placeholder = el('div', 'dm-placeholder');
const ring = el('span', 'ring');
ring.append(icon('chat', 36));
const phBtn = el('button', 'btn small', 'Nova mensagem');
phBtn.type = 'button';
placeholder.append(ring, el('h2', '', 'Suas mensagens'), el('p', '', 'Converse em particular ou crie um grupo com seus amigos.'), phBtn);

const head = el('div', 'dm-head');
const backBtn = iconBtn('back', 'Voltar para as conversas', 'dm-iconbtn dm-back');
let headAv = el('span');
const headT = el('div', 'dm-head-t');
const infoBtn = iconBtn('info', 'Informações da conversa');
head.append(backBtn, headAv, headT, infoBtn);

const msgsBox = el('div', 'dm-msgs');
msgsBox.setAttribute('role', 'log');
msgsBox.setAttribute('aria-live', 'polite');
const typingLine = el('div', 'dm-typing');

// indicador de digitação animado (bolhas) + botão de rolar para o final
const typingRow = el('div', 'dm-typing-row');
typingRow.hidden = true;
const dots = el('div', 'dm-typing-bubble');
dots.append(el('i'), el('i'), el('i'));
typingRow.append(dots);

const scrollBtn = el('button', 'dm-scrolldown');
scrollBtn.type = 'button';
scrollBtn.setAttribute('aria-label', 'Rolar para o final');
scrollBtn.append(icon('arrow', 20));
chatPane.append(scrollBtn);
scrollBtn.addEventListener('click', () => msgsBox.scrollTo({ top: msgsBox.scrollHeight, behavior: 'smooth' }));
msgsBox.addEventListener('scroll', updateScrollBtn, { passive: true });

const foot = el('div', 'dm-foot');
const barSlot = el('div');
const composer = el('form', 'dm-composer');
const emojiBtn = iconBtn('smile', 'Emojis');
const input = el('textarea');
input.rows = 1;
input.maxLength = 2000;
input.placeholder = 'Mensagem…';
input.setAttribute('aria-label', 'Mensagem');
const sendBtn = el('button', 'dm-send');
sendBtn.type = 'submit';
sendBtn.title = 'Enviar';
sendBtn.setAttribute('aria-label', 'Enviar');
sendBtn.append(icon('send', 18));
composer.append(emojiBtn, input, sendBtn);
const emojiPop = el('div', 'dm-emojis');
emojiPop.hidden = true;
for (const e of PICKER) {
  const b = el('button', '', e);
  b.type = 'button';
  b.addEventListener('click', () => insertAtCursor(e));
  emojiPop.append(b);
}
const lockedNote = el('p', 'dm-locked', 'Você não pode enviar mensagens nesta conversa.');
lockedNote.hidden = true;
foot.append(barSlot, composer, lockedNote, emojiPop);
chatPane.append(placeholder, head, msgsBox, typingLine, foot);

// ---------- lista de conversas ----------
function previewText(c) {
  if (!c.last) return c.kind === 'group' ? 'Grupo criado' : 'Nova conversa';
  const l = c.last;
  if (l.kind === 'system') return l.body || '';
  if (l.deleted) return (l.mine ? 'Você apagou' : 'Mensagem apagada') + (l.mine ? ' uma mensagem' : '');
  const who = l.mine ? 'Você: ' : c.kind === 'group' && l.sender ? l.sender + ': ' : '';
  if (l.game) return who + '🎮 ' + ((l.body || '').replace(/\s+/g, ' ') || 'Compartilhou um jogo');
  return who + (l.body || '').replace(/\s+/g, ' ');
}

function renderList() {
  const q = S.filter.trim().toLowerCase();
  const items = S.convs.filter((c) => !q || convName(c).toLowerCase().includes(q));
  convList.replaceChildren(...items.map((c) => {
    const li = el('li');
    const b = el('button', 'dm-conv' + (c.id === S.activeId ? ' on' : '') + (c.unread && !c.muted ? ' unread' : ''));
    b.type = 'button';
    const top = el('div', 'dm-conv-top');
    const name = el('span', 'dm-conv-name');
    name.append(userName(convName(c), c.other && c.other.verified, 14));
    top.append(name);
    if (c.last) top.append(el('span', 'dm-conv-time', listTime(c.last.created_at)));
    const bot = el('div', 'dm-conv-bot');
    bot.append(el('span', 'dm-conv-prev', previewText(c)));
    if (c.muted) {
      const m = el('span', 'dm-muted-ic');
      m.append(icon('bellOff', 14));
      bot.append(m);
    }
    if (c.unread && !c.muted) bot.append(el('span', 'dm-pill', c.unread > 99 ? '99+' : String(c.unread)));
    const body = el('div', 'dm-conv-body');
    body.append(top, bot);
    b.append(avatar(convName(c), c.kind, '', c.other && c.other.avatar_url), body);
    b.addEventListener('click', () => openConversation(c.id));
    li.append(b);
    return li;
  }));
  listEmpty.hidden = items.length > 0;
  listEmpty.textContent = S.convs.length ? 'Nenhuma conversa com esse nome.' : 'Você ainda não tem conversas. Toque no lápis para começar.';
}

async function refreshList() {
  if (document.hidden) return;
  try {
    S.convs = await api('/dm/conversations');
    renderList();
    setDmBadge(S.convs.reduce((n, c) => n + (c.muted ? 0 : c.unread), 0));
  } catch { /* tenta de novo no próximo ciclo */ }
}

// ---------- abrir / fechar conversa ----------
function setView(view) {
  root.dataset.view = view;
  document.body.classList.toggle('dm-in-chat', view === 'chat');
}

function openConversation(id) {
  S.cameFromList = true;
  if (location.hash.slice(1) === id) load(id);
  else location.hash = id;
}

function closeConversation() {
  if (S.cameFromList && history.length > 1) history.back();
  else location.hash = '';
}

function showList() {
  S.token++;
  stopPoll();
  S.activeId = '';
  S.active = null;
  S.messages = [];
  S.replyTo = null;
  S.editing = null;
  S.selected = 0;
  S.sig = '';
  S.cameFromList = false;
  chatPane.dataset.state = 'empty';
  setView('list');
  renderList();
  refreshList();
}

window.addEventListener('hashchange', () => {
  const id = location.hash.slice(1);
  if (id) load(id);
  else showList();
});

async function load(id) {
  const token = ++S.token;
  stopPoll();
  S.activeId = id;
  S.active = null;
  S.messages = [];
  S.replyTo = null;
  S.editing = null;
  S.selected = 0;
  S.sig = '';
  chatPane.dataset.state = 'open';
  setView('chat');
  msgsBox.replaceChildren(el('p', 'dm-empty', 'Carregando…'));
  renderList();
  try {
    const [detail, page] = await Promise.all([api('/dm/conversations/' + id), api('/dm/conversations/' + id + '/messages?limit=40')]);
    if (token !== S.token) return;
    S.active = detail;
    S.messages = page.messages;
    S.hasMore = page.has_more;
    S.reads = page.reads;
    S.typing = page.typing;
    renderHeader();
    renderBar();
    renderComposerState();
    renderMessages({ bottom: true });
    markRead();
    startPoll();
    if (!fine) return;
    input.focus();
  } catch (err) {
    if (token !== S.token) return;
    toast(err.status === 404 ? 'Conversa não encontrada.' : err.message);
    location.hash = '';
  }
}

function startPoll() {
  stopPoll();
  S.pollTimer = setInterval(poll, POLL_MS);
}
function stopPoll() {
  clearInterval(S.pollTimer);
  S.pollTimer = 0;
}

async function poll() {
  if (document.hidden || !S.active) return;
  const id = S.activeId;
  try {
    const page = await api('/dm/conversations/' + id + '/messages?limit=40');
    if (id !== S.activeId) return;
    mergeMessages(page.messages);
    S.reads = page.reads;
    S.typing = page.typing;
    renderTyping();
    renderMessages();
    markRead();
  } catch (err) {
    if (err.status === 404) {
      toast('Você não está mais nessa conversa.');
      location.hash = '';
    }
  }
}

function mergeMessages(incoming) {
  const byId = new Map(S.messages.map((m) => [m.id, m]));
  for (const m of incoming) byId.set(m.id, m);
  S.messages = [...byId.values()].sort((a, b) => a.id - b.id);
}

function markRead() {
  if (document.hidden || !S.active) return;
  const last = S.messages[S.messages.length - 1];
  if (!last) return;
  const mine = S.reads[S.me.id] || 0;
  if (last.id <= mine) return;
  S.reads[S.me.id] = last.id;
  api('/dm/conversations/' + S.activeId + '/read', { method: 'POST' }).then(() => {
    const c = S.convs.find((x) => x.id === S.activeId);
    if (c) {
      c.unread = 0;
      renderList();
      setDmBadge(S.convs.reduce((n, x) => n + (x.muted ? 0 : x.unread), 0));
    }
  }).catch(() => {});
}

// ---------- cabeçalho ----------
function renderHeader() {
  const c = S.active;
  const verified = c.kind === 'direct' && c.other && c.other.verified;
  headAv.replaceWith(headAv = avatar(c.name, c.kind, '', c.other && c.other.avatar_url));
  const t = el('strong');
  t.append(userName(c.name, verified, 15));
  headT.replaceChildren(t, el('small'));
  renderTyping();
}

function renderTyping() {
  const c = S.active;
  if (!c) return;
  const small = headT.querySelector('small');
  const names = S.typing;
  let text;
  let isTyping = false;
  if (names.length) {
    isTyping = true;
    text = c.kind === 'group' ? (names.length === 1 ? names[0] + ' está digitando…' : 'Várias pessoas estão digitando…') : 'digitando…';
  } else if (c.kind === 'group') {
    text = c.members.length + ' pessoas';
  } else {
    text = c.other && c.other.verified ? 'Conta verificada' : 'Mensagem direta';
  }
  small.textContent = text;
  small.classList.toggle('typing', isTyping);
  renderTypingBubble();
}

function renderTypingBubble() {
  if (!S.active) { typingRow.hidden = true; return; }
  const names = S.typing;
  typingRow.hidden = names.length === 0;
  if (names.length && S.active.kind === 'group') {
    dots.title = names.join(', ') + ' está digitando…';
  } else {
    dots.title = 'Digitando…';
  }
}

// ---------- mensagens ----------
const nearBottom = () => msgsBox.scrollHeight - msgsBox.scrollTop - msgsBox.clientHeight < 140;

function renderMessages(opts = {}) {
  if (!S.active) return;
  const sig = JSON.stringify([S.messages, S.reads, S.hasMore, S.selected, S.active.members.length]);
  if (sig === S.sig && !opts.force) return;
  S.sig = sig;
  const stick = opts.bottom || nearBottom();
  const prevH = msgsBox.scrollHeight;
  const prevTop = msgsBox.scrollTop;
  const prevIds = new Set([...msgsBox.querySelectorAll('.dm-row')].map((n) => n.dataset.id));

  const nodes = [];
  if (S.hasMore) {
    const more = el('button', 'dm-older', 'Carregar mensagens anteriores');
    more.type = 'button';
    more.addEventListener('click', loadOlder);
    nodes.push(more);
  }
  if (!S.messages.length) nodes.push(el('p', 'dm-empty', 'Nenhuma mensagem ainda. Diga oi!'));

  const lastMine = [...S.messages].reverse().find((m) => m.kind === 'text' && !m.deleted && m.sender && m.sender.id === S.me.id);
  S.messages.forEach((m, i) => {
    const prev = S.messages[i - 1];
    const next = S.messages[i + 1];
    if (!prev || dayKey(prev.created_at) !== dayKey(m.created_at)) nodes.push(el('div', 'dm-day', dayLabel(m.created_at)));
    const node = messageNode(m, prev, next, lastMine);
    if (!prevIds.has(String(m.id))) node.classList.add('new');
    nodes.push(node);
  });
  msgsBox.replaceChildren(...nodes, typingRow);
  renderTypingBubble();

  if (stick) msgsBox.scrollTop = msgsBox.scrollHeight;
  else if (opts.keepFrom) msgsBox.scrollTop = prevTop + (msgsBox.scrollHeight - prevH);
  else msgsBox.scrollTop = prevTop;
  updateScrollBtn();
}

function nearBottom2() { return msgsBox.scrollHeight - msgsBox.scrollTop - msgsBox.clientHeight < 140; }
function updateScrollBtn() {
  const atBottom = nearBottom2();
  scrollBtn.classList.toggle('on', S.active && !atBottom);
}

async function loadOlder() {
  const first = S.messages[0];
  if (!first || !S.hasMore) return;
  try {
    const page = await api(`/dm/conversations/${S.activeId}/messages?limit=40&before=${first.id}`);
    mergeMessages(page.messages);
    S.hasMore = page.has_more;
    renderMessages({ force: true, keepFrom: true });
  } catch (err) {
    toast(err.message);
  }
}

function sameRun(a, b) {
  return a && b && a.kind === 'text' && b.kind === 'text' && a.sender && b.sender && a.sender.id === b.sender.id
    && dayKey(a.created_at) === dayKey(b.created_at) && Math.abs(new Date(b.created_at) - new Date(a.created_at)) < 5 * 60000;
}

// Cartão de jogo compartilhado (vem do botão "Enviar por DM" na página do jogo).
function gameShareCard(g) {
  if (g.unavailable) return el('div', 'dm-game gone', 'Este jogo não está mais disponível');
  const a = el('a', 'dm-game');
  a.href = '/games/' + encodeURIComponent(g.slug);
  const thumb = el('span', 'dm-game-thumb');
  if (g.cover_url) {
    const i = new Image();
    i.src = g.cover_url;
    i.alt = '';
    i.loading = 'lazy';
    i.decoding = 'async';
    thumb.append(i);
  } else {
    thumb.style.setProperty('--h', hue(g.name));
    thumb.append(el('span', 'card-initial', g.name.charAt(0).toUpperCase()));
  }
  const info = el('span', 'dm-game-info');
  info.append(el('strong', '', g.name), el('small', '', g.owner ? 'Por ' + g.owner : 'Jogo'), el('span', 'dm-game-cta', 'Ver jogo'));
  a.append(thumb, info);
  return a;
}

function messageNode(m, prev, next, lastMine) {
  if (m.kind === 'system') return el('div', 'dm-sys', m.body);
  const mine = m.sender && m.sender.id === S.me.id;
  const group = S.active.kind === 'group';
  const first = !sameRun(prev, m);
  const last = !sameRun(m, next);

  const row = el('div', 'dm-row' + (mine ? ' mine' : '') + (first ? ' first' : ''));
  row.dataset.id = String(m.id);
  if (group && !mine) row.append(last ? avatar(m.sender ? m.sender.username : '?', 'user', 'sm', m.sender && m.sender.avatar_url) : el('span', 'dm-spacer'));

  const col = el('div', 'dm-col');
  if (group && !mine && first && m.sender) {
    const w = el('div', 'dm-who');
    w.append(userName(m.sender.username, m.sender.verified, 13));
    col.append(w);
  }

  const bubble = el('div', 'dm-bubble' + (m.deleted ? ' gone' : ''));
  if (m.deleted) {
    bubble.textContent = mine ? 'Você apagou esta mensagem' : 'Mensagem apagada';
  } else {
    if (m.reply) {
      const q = el('button', 'dm-quote');
      q.type = 'button';
      q.append(el('b', '', m.reply.username || 'Mensagem'), el('span', '', m.reply.deleted ? 'Mensagem apagada' : m.reply.body || ''));
      q.addEventListener('click', (e) => { e.stopPropagation(); jumpTo(m.reply.id); });
      bubble.append(q);
    }
    if (m.game) {
      bubble.classList.add('has-game');
      bubble.append(gameShareCard(m.game));
    }
    if (m.body) bubble.append(linkify(m.body));
    bubble.addEventListener('click', (e) => {
      if (e.target.closest('a')) return;
      S.selected = S.selected === m.id ? 0 : m.id;
      renderMessages({ force: true });
    });
    bubble.addEventListener('dblclick', () => react(m, '❤️'));
  }
  col.append(bubble);

  if (m.reactions && m.reactions.length) {
    const rs = el('div', 'dm-reacts');
    for (const r of m.reactions) {
      const b = el('button', 'dm-react' + (r.mine ? ' me' : ''));
      b.type = 'button';
      b.append(el('span', '', r.emoji));
      if (r.count > 1) b.append(el('i', '', String(r.count)));
      b.addEventListener('click', () => react(m, r.emoji));
      rs.append(b);
    }
    col.append(rs);
  }

  if (S.selected === m.id && !m.deleted) col.append(actionBar(m, mine));

  if (last || m === lastMine) {
    const bits = [hhmm(m.created_at)];
    if (m.edited_at) bits.push('editada');
    if (m === lastMine) bits.push(seenText(m));
    col.append(el('div', 'dm-meta', bits.join(' · ')));
  }
  row.append(col);
  return row;
}

function seenText(m) {
  const others = S.active.members.filter((x) => x.id !== S.me.id);
  const seen = others.filter((x) => (S.reads[x.id] || 0) >= m.id).length;
  if (S.active.kind === 'direct') return seen ? 'Visto' : 'Enviada';
  return seen ? `Visto por ${seen}` : 'Enviada';
}

function jumpTo(id) {
  const n = msgsBox.querySelector(`[data-id="${id}"] .dm-bubble`);
  if (!n) return toast('Essa mensagem é mais antiga. Carregue o histórico para vê-la.');
  n.scrollIntoView({ block: 'center', behavior: 'smooth' });
  n.animate([{ outline: '2px solid currentColor' }, { outline: '2px solid transparent' }], { duration: 1200 });
}

function actionBar(m, mine) {
  const bar = el('div', 'dm-actions');
  const myReact = (m.reactions.find((r) => r.mine) || {}).emoji;
  for (const e of REACTIONS) {
    const b = el('button', 'em' + (myReact === e ? ' on' : ''), e);
    b.type = 'button';
    b.setAttribute('aria-label', 'Reagir com ' + e);
    b.addEventListener('click', () => react(m, e));
    bar.append(b);
  }
  const act = (name, label, fn, cls) => {
    const b = el('button', 'dm-act' + (cls ? ' ' + cls : ''));
    b.type = 'button';
    b.append(icon(name, 15), el('span', '', label));
    b.addEventListener('click', fn);
    bar.append(b);
  };
  if (S.active.can_send) act('reply', 'Responder', () => startReply(m));
  act('copy', 'Copiar', async () => {
    try { await navigator.clipboard.writeText(m.body); toast('Copiado'); } catch { toast('Não foi possível copiar'); }
    deselect();
  });
  if (mine) act('pencil', 'Editar', () => startEdit(m));
  const canMod = S.active.kind === 'group' && (S.active.role === 'owner' || S.active.role === 'admin');
  if (mine || canMod) {
    act('trash', 'Apagar', async () => {
      if (!confirm('Apagar esta mensagem para todos?')) return;
      try {
        await api('/dm/messages/' + m.id, { method: 'DELETE' });
        deselect();
        await poll();
      } catch (err) { toast(err.message); }
    }, 'danger');
  }
  return bar;
}

function deselect() {
  S.selected = 0;
  renderMessages({ force: true });
}

async function react(m, emoji) {
  try {
    const upd = await api('/dm/messages/' + m.id + '/reaction', { method: 'PUT', json: { emoji } });
    mergeMessages([upd]);
    S.selected = 0;
    renderMessages({ force: true });
  } catch (err) { toast(err.message); }
}

// ---------- campo de envio ----------
function renderBar() {
  barSlot.replaceChildren();
  const target = S.editing || S.replyTo;
  if (!target) return;
  const bar = el('div', 'dm-bar');
  const t = el('div');
  if (S.editing) t.append(el('b', '', 'Editando mensagem'), el('span', '', S.editing.body));
  else t.append(el('b', '', 'Respondendo a ' + (S.replyTo.sender ? S.replyTo.sender.username : 'mensagem')), el('span', '', S.replyTo.body || ''));
  const x = iconBtn('x', 'Cancelar');
  x.addEventListener('click', () => {
    if (S.editing) input.value = '';
    S.editing = null;
    S.replyTo = null;
    renderBar();
    autoGrow();
  });
  bar.append(t, x);
  barSlot.append(bar);
}

function renderComposerState() {
  const ok = S.active && S.active.can_send;
  composer.hidden = !ok;
  lockedNote.hidden = ok;
  emojiPop.hidden = true;
}

function startReply(m) {
  S.editing = null;
  S.replyTo = m;
  S.selected = 0;
  renderBar();
  renderMessages({ force: true });
  input.focus();
}

function startEdit(m) {
  S.replyTo = null;
  S.editing = m;
  S.selected = 0;
  input.value = m.body;
  renderBar();
  autoGrow();
  renderMessages({ force: true });
  input.focus();
}

function insertAtCursor(text) {
  const a = input.selectionStart ?? input.value.length;
  const b = input.selectionEnd ?? input.value.length;
  input.value = input.value.slice(0, a) + text + input.value.slice(b);
  input.selectionStart = input.selectionEnd = a + text.length;
  input.focus();
  autoGrow();
}

function autoGrow() {
  input.style.height = 'auto';
  input.style.height = Math.min(input.scrollHeight, 140) + 'px';
}

input.addEventListener('input', () => {
  autoGrow();
  const now = Date.now();
  if (S.active && input.value && !S.editing && now - S.lastTypingPing > 3000) {
    S.lastTypingPing = now;
    api('/dm/conversations/' + S.activeId + '/typing', { method: 'POST' }).catch(() => {});
  }
});

input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && fine && !e.isComposing) {
    e.preventDefault();
    composer.requestSubmit();
  }
  if (e.key === 'Escape') {
    S.editing = null;
    S.replyTo = null;
    renderBar();
  }
});

emojiBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  emojiPop.hidden = !emojiPop.hidden;
});
document.addEventListener('click', (e) => {
  if (!emojiPop.hidden && !emojiPop.contains(e.target)) emojiPop.hidden = true;
});

composer.addEventListener('submit', async (e) => {
  e.preventDefault();
  const body = input.value.trim();
  if (!body || !S.active || sendBtn.disabled) return;
  sendBtn.disabled = true;
  const editing = S.editing;
  const replyTo = S.replyTo;
  try {
    const msg = editing
      ? await api('/dm/messages/' + editing.id, { method: 'PATCH', json: { body } })
      : await api('/dm/conversations/' + S.activeId + '/messages', { method: 'POST', json: { body, reply_to: replyTo ? replyTo.id : undefined } });
    input.value = '';
    S.editing = null;
    S.replyTo = null;
    renderBar();
    autoGrow();
    mergeMessages([msg]);
    S.reads[S.me.id] = Math.max(S.reads[S.me.id] || 0, msg.id);
    renderMessages({ force: true, bottom: !editing });
    emojiPop.hidden = true;
    refreshList();
  } catch (err) {
    toast(err.message);
  } finally {
    sendBtn.disabled = false;
    if (fine) input.focus();
  }
});

// ---------- diálogos ----------
function dialog(cls) {
  const dlg = el('dialog', 'dialog dm-dialog ' + (cls || ''));
  dlg.addEventListener('close', () => dlg.remove());
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  document.body.append(dlg);
  return dlg;
}

function dialogHead(title, dlg) {
  const h = el('div', 'row-h');
  const close = iconBtn('x', 'Fechar');
  close.addEventListener('click', () => dlg.close());
  h.append(el('h2', '', title), close);
  return h;
}

function personRow(u, opts = {}) {
  // linha só de exibição vira <div>: não pode haver botão dentro de botão
  const b = el(opts.static ? 'div' : 'button', 'dm-person' + (opts.selected ? ' sel' : ''));
  if (!opts.static) b.type = 'button';
  const g = el('span', 'grow');
  const n = el('span');
  n.append(userName(u.username, u.verified, 14));
  g.append(n);
  if (opts.sub) g.append(el('small', '', opts.sub));
  b.append(avatar(u.username, 'user', 'sm', u.avatar_url), g);
  if (opts.tick) {
    const t = el('span', 'tick');
    if (opts.selected) t.append(icon('check', 13));
    b.append(t);
  }
  return b;
}

// Busca de pessoas com atraso curto; devolve um controle com o campo e a lista.
function peopleSearch(onPick, isSelected, tick) {
  const wrap = el('div');
  const q = el('input');
  q.type = 'search';
  q.placeholder = 'Buscar pessoas';
  q.setAttribute('aria-label', 'Buscar pessoas');
  q.autocomplete = 'off';
  const list = el('ul', 'dm-people');
  wrap.append(q, list);
  let timer;
  let seq = 0;
  const run = async () => {
    const my = ++seq;
    try {
      const rows = await api('/dm/users?q=' + encodeURIComponent(q.value.trim()));
      if (my !== seq) return;
      list.replaceChildren(...rows.map((u) => {
        const li = el('li');
        const b = personRow(u, { selected: isSelected(u), tick });
        b.addEventListener('click', () => onPick(u, b));
        li.append(b);
        return li;
      }));
      if (!rows.length) list.append(el('li', 'dm-empty', q.value.trim() ? 'Ninguém encontrado.' : 'Digite um nome para buscar.'));
    } catch (err) {
      list.replaceChildren(el('li', 'dm-empty', err.message));
    }
  };
  q.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 220); });
  run();
  return { wrap, input: q, refresh: run };
}

function newChatDialog() {
  const dlg = dialog();
  let mode = 'direct';
  const picked = new Map();
  const tabs = el('div', 'dm-tabs');
  tabs.setAttribute('role', 'tablist');
  const tDirect = el('button', 'dm-tab', 'Direta');
  const tGroup = el('button', 'dm-tab', 'Novo grupo');
  for (const t of [tDirect, tGroup]) { t.type = 'button'; t.setAttribute('role', 'tab'); }
  tabs.append(tDirect, tGroup);
  const body = el('div');

  const start = async (payload) => {
    try {
      const r = await api('/dm/conversations', { method: 'POST', json: payload });
      dlg.close();
      openConversation(r.id);
    } catch (err) { toast(err.message); }
  };

  const paint = () => {
    tDirect.setAttribute('aria-selected', String(mode === 'direct'));
    tGroup.setAttribute('aria-selected', String(mode === 'group'));
    body.replaceChildren();
    if (mode === 'direct') {
      const s = peopleSearch((u) => start({ kind: 'direct', user: u.username }), () => false, false);
      body.append(s.wrap);
      return;
    }
    const name = el('input');
    name.type = 'text';
    name.placeholder = 'Nome do grupo';
    name.maxLength = 50;
    name.setAttribute('aria-label', 'Nome do grupo');
    const chips = el('div', 'dm-chips');
    const create = el('button', 'btn', 'Criar grupo');
    create.type = 'button';
    const sync = () => {
      chips.replaceChildren(...[...picked.values()].map((u) => {
        const c = el('span', 'dm-chip');
        const x = el('button');
        x.type = 'button';
        x.setAttribute('aria-label', 'Remover ' + u.username);
        x.append(icon('x', 12));
        x.addEventListener('click', () => { picked.delete(u.id); sync(); s.refresh(); });
        c.append(el('span', '', u.username), x);
        return c;
      }));
      create.disabled = !name.value.trim() || picked.size < 2;
    };
    const s = peopleSearch((u) => {
      if (picked.has(u.id)) picked.delete(u.id);
      else picked.set(u.id, u);
      sync();
      s.refresh();
    }, (u) => picked.has(u.id), true);
    name.addEventListener('input', sync);
    create.addEventListener('click', () => start({ kind: 'group', name: name.value.trim(), users: [...picked.values()].map((u) => u.username) }));
    const hint = el('p', 'muted small', 'Escolha pelo menos 2 pessoas.');
    body.append(name, hint, chips, s.wrap, el('div', 'dm-list-actions'));
    body.lastChild.append(create);
    sync();
  };
  tDirect.addEventListener('click', () => { mode = 'direct'; paint(); });
  tGroup.addEventListener('click', () => { mode = 'group'; paint(); });
  dlg.append(dialogHead('Nova conversa', dlg), tabs, body);
  paint();
  dlg.showModal();
}

async function infoDialog() {
  if (!S.active) return;
  const dlg = dialog();
  const paint = async () => {
    let c;
    try { c = await api('/dm/conversations/' + S.activeId); } catch (err) { dlg.close(); toast(err.message); return; }
    S.active = c;
    renderHeader();
    renderComposerState();
    const manage = c.kind === 'group' && (c.role === 'owner' || c.role === 'admin');
    const frag = el('div');
    frag.append(dialogHead(c.kind === 'group' ? 'Informações do grupo' : 'Informações', dlg));

    const top = el('div', 'dm-info-top');
    const nm = el('strong');
    nm.append(userName(c.name, c.kind === 'direct' && c.other && c.other.verified, 16));
    top.append(avatar(c.name, c.kind, 'lg', c.other && c.other.avatar_url), nm);
    frag.append(top);

    if (manage) {
      const sec = el('div', 'dm-section');
      sec.append(el('h3', '', 'Nome do grupo'));
      const form = el('form', 'actions');
      const name = el('input');
      name.type = 'text';
      name.value = c.name;
      name.maxLength = 50;
      name.setAttribute('aria-label', 'Nome do grupo');
      const save = el('button', 'btn small', 'Salvar');
      save.type = 'submit';
      form.append(name, save);
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        try { await api('/dm/conversations/' + c.id, { method: 'PATCH', json: { name: name.value } }); toast('Nome atualizado'); await poll(); await paint(); refreshList(); } catch (err) { toast(err.message); }
      });
      sec.append(form);
      frag.append(sec);
    }

    if (c.kind === 'group') {
      const sec = el('div', 'dm-section');
      sec.append(el('h3', '', `Pessoas (${c.members.length})`));
      const ul = el('ul', 'dm-people');
      for (const m of c.members) {
        const li = el('li');
        const row = personRow(m, { sub: m.id === c.me ? 'Você' : '', static: true });
        if (m.role !== 'member') row.append(el('span', 'dm-role', m.role === 'owner' ? 'Dono' : 'Admin'));
        if (m.id !== c.me && m.role !== 'owner') {
          if (c.role === 'owner') {
            const b = el('button', 'dm-minibtn', m.role === 'admin' ? 'Tirar admin' : 'Tornar admin');
            b.type = 'button';
            b.addEventListener('click', async (e) => {
              e.stopPropagation();
              try { await api(`/dm/conversations/${c.id}/members/${m.id}/role`, { method: 'POST', json: { role: m.role === 'admin' ? 'member' : 'admin' } }); await paint(); } catch (err) { toast(err.message); }
            });
            row.append(b);
          }
          if (manage && (m.role === 'member' || c.role === 'owner')) {
            const b = el('button', 'dm-minibtn danger', 'Remover');
            b.type = 'button';
            b.addEventListener('click', async (e) => {
              e.stopPropagation();
              if (!confirm(`Remover ${m.username} do grupo?`)) return;
              try { await api(`/dm/conversations/${c.id}/members/${m.id}`, { method: 'DELETE' }); await poll(); await paint(); } catch (err) { toast(err.message); }
            });
            row.append(b);
          }
        }
        li.append(row);
        ul.append(li);
      }
      sec.append(ul);
      frag.append(sec);

      if (manage) {
        const add = el('div', 'dm-section');
        add.append(el('h3', '', 'Adicionar pessoas'));
        const have = new Set(c.members.map((m) => m.id));
        const s = peopleSearch(async (u) => {
          if (have.has(u.id)) return toast(u.username + ' já está no grupo');
          try { await api(`/dm/conversations/${c.id}/members`, { method: 'POST', json: { users: [u.username] } }); toast(u.username + ' foi adicionado'); await poll(); await paint(); } catch (err) { toast(err.message); }
        }, (u) => have.has(u.id), false);
        add.append(s.wrap);
        frag.append(add);
      }
    }

    const actions = el('div', 'dm-list-actions');
    const act = (name, label, fn, cls) => {
      const b = el('button', 'bsec' + (cls ? ' ' + cls : ''));
      b.type = 'button';
      b.append(icon(name, 18), el('span', '', label));
      b.addEventListener('click', fn);
      actions.append(b);
    };
    act(c.muted ? 'bell' : 'bellOff', c.muted ? 'Reativar notificações' : 'Silenciar conversa', async () => {
      try { await api('/dm/conversations/' + c.id, { method: 'PATCH', json: { muted: !c.muted } }); await paint(); refreshList(); } catch (err) { toast(err.message); }
    });
    if (c.kind === 'direct' && c.other) {
      act('ban', c.blocked_by_me ? 'Desbloquear' : 'Bloquear', async () => {
        if (!c.blocked_by_me && !confirm(`Bloquear ${c.other.username}? Vocês não poderão trocar mensagens.`)) return;
        try {
          await api('/dm/blocks/' + c.other.id, { method: c.blocked_by_me ? 'DELETE' : 'PUT' });
          toast(c.blocked_by_me ? 'Desbloqueado' : 'Bloqueado');
          await paint();
        } catch (err) { toast(err.message); }
      }, c.blocked_by_me ? '' : 'danger');
    }
    act(c.kind === 'group' ? 'logout' : 'trash', c.kind === 'group' ? 'Sair do grupo' : 'Apagar conversa', async () => {
      const msg = c.kind === 'group' ? 'Sair deste grupo?' : 'Apagar esta conversa para você? Quem está do outro lado continua vendo o histórico.';
      if (!confirm(msg)) return;
      try {
        await api('/dm/conversations/' + c.id, { method: 'DELETE' });
        dlg.close();
        S.cameFromList = false;
        location.hash = '';
        refreshList();
      } catch (err) { toast(err.message); }
    }, 'danger');
    frag.append(actions);
    dlg.replaceChildren(frag);
  };
  await paint();
  dlg.showModal();
}

// ---------- ligações ----------
newBtn.addEventListener('click', newChatDialog);
phBtn.addEventListener('click', newChatDialog);
backBtn.addEventListener('click', closeConversation);
infoBtn.addEventListener('click', infoDialog);
searchInput.addEventListener('input', () => { S.filter = searchInput.value; renderList(); });
document.addEventListener('click', (e) => {
  // toque fora de uma mensagem fecha a barra de ações
  if (S.selected && !e.target.closest('.dm-bubble, .dm-actions')) deselect();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  refreshList();
  if (S.active) poll();
});

(async () => {
  S.me = await mountAuth($('#auth-slot'));
  if (!S.me) {
    location.href = '/login?next=' + encodeURIComponent('/mensagens');
    return;
  }
  await refreshList();
  setInterval(refreshList, LIST_MS);

  // /mensagens?u=nome abre (ou cria) a conversa direta com essa pessoa
  const want = new URLSearchParams(location.search).get('u');
  if (want) {
    history.replaceState(null, '', '/mensagens');
    try {
      const r = await api('/dm/conversations', { method: 'POST', json: { kind: 'direct', user: want } });
      openConversation(r.id);
      return;
    } catch (err) { toast(err.message); }
  }
  const id = location.hash.slice(1);
  if (id) load(id);
  else showList();
})();
