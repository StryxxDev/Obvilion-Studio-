const ICONS = {
  discord: '<g fill="currentColor" stroke="none"><path d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.192.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z"/></g>',
  settings: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  play: '<polygon points="6 3 20 12 6 21 6 3"/>',
  maximize: '<path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/>',
  restart: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
  back: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" x2="12" y1="3" y2="15"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/>',
  user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" x2="15.42" y1="13.51" y2="17.49"/><line x1="15.41" x2="8.59" y1="6.51" y2="10.49"/>',
  heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
  shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>',
  sparkles: '<path d="m12 3-1.9 5.8a2 2 0 0 1-1.29 1.29L3 12l5.8 1.9a2 2 0 0 1 1.29 1.29L12 21l1.9-5.8a2 2 0 0 1 1.29-1.29L21 12l-5.8-1.9a2 2 0 0 1-1.29-1.29Z"/>',
  star: '<path d="M11.5 2.3a.6.6 0 0 1 1 0l2.9 5.9 6.5.9a.6.6 0 0 1 .3 1l-4.7 4.6 1.1 6.5a.6.6 0 0 1-.9.6L12 18.7l-5.8 3.1a.6.6 0 0 1-.9-.6l1.1-6.5L1.7 10.1a.6.6 0 0 1 .3-1l6.5-.9Z"/>',
  flag: '<path d="M4 22V4a1 1 0 0 1 1-1h13l-2 5 2 5H5"/>',
  folder: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
  home: '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  gamepad: '<line x1="6" x2="10" y1="11" y2="11"/><line x1="8" x2="8" y1="9" y2="13"/><line x1="15" x2="15.01" y1="12" y2="12"/><line x1="18" x2="18.01" y1="10" y2="10"/><path d="M17.32 5H6.68a4 4 0 0 0-3.978 3.59c-.006.052-.01.101-.017.152C2.604 9.416 2 14.456 2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.414-1.414A2 2 0 0 1 9.828 16h4.344a2 2 0 0 1 1.414.586L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3c0-1.545-.604-6.584-.685-7.258-.007-.05-.011-.1-.017-.151A4 4 0 0 0 17.32 5z"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  terminal: '<polyline points="4 17 10 11 4 5"/><line x1="12" x2="20" y1="19" y2="19"/>',
  code: '<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>',
  scroll: '<path d="M8 21h12a2 2 0 0 0 2-2v-2H10v2a2 2 0 1 1-4 0V5a2 2 0 1 0-4 0v3h4"/><path d="M19 17V5a2 2 0 0 0-2-2H4"/>',
  layers: '<path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>',
  sliders: '<line x1="21" x2="14" y1="4" y2="4"/><line x1="10" x2="3" y1="4" y2="4"/><line x1="21" x2="12" y1="12" y2="12"/><line x1="8" x2="3" y1="12" y2="12"/><line x1="21" x2="16" y1="20" y2="20"/><line x1="12" x2="3" y1="20" y2="20"/><line x1="14" x2="14" y1="2" y2="6"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="16" x2="16" y1="18" y2="22"/>',
  refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
  file: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/>',
  rocket: '<path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"/><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"/><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0"/><path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"/>',
  columns: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M12 3v18"/>',
  save: '<path d="M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7"/><path d="M7 3v4a1 1 0 0 0 1 1h7"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  chart: '<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>',
  chat: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
  smile: '<circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" x2="9.01" y1="9" y2="9"/><line x1="15" x2="15.01" y1="9" y2="9"/>',
  reply: '<polyline points="9 17 4 12 9 7"/><path d="M20 18v-2a4 4 0 0 0-4-4H4"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  pencil: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/>',
  copy: '<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  bellOff: '<path d="M8.7 3A6 6 0 0 1 18 8a21.3 21.3 0 0 0 .6 5"/><path d="M17 17H3s3-2 3-9a4.67 4.67 0 0 1 .3-1.7"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/><path d="m2 2 20 20"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  ban: '<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  userPlus: '<path d="M2 21a8 8 0 0 1 10.434-7.62"/><circle cx="10" cy="8" r="5"/><path d="M19 16v6"/><path d="M22 19h-6"/>',
  arrow: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
  dots: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  thumb: '<path d="M7 10v12"/><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>'
};

const $ = (s, root = document) => root.querySelector(s);

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}

function icon(name, size = 18) {
  const s = el('span', 'icon');
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`;
  return s;
}

// Selo de conta verificada (jogador com um jogo de 5.000+ visitas, ou concedido pela moderação).
const BADGE_PATH = 'M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z';
function verifiedBadge(size = 16) {
  const s = el('span', 'vbadge');
  s.title = 'Conta verificada';
  s.setAttribute('role', 'img');
  s.setAttribute('aria-label', 'Conta verificada');
  s.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><path d="${BADGE_PATH}" fill="#fff" stroke="#000" stroke-opacity=".4" stroke-width="1"/><g fill="#000" transform="rotate(45 12 12)"><rect x="7" y="6.5" width="10" height="4.2" rx="1"/><rect x="10.9" y="10.2" width="2.2" height="7.8" rx="1"/></g></svg>`;
  return s;
}

// Nome de usuário com o selo ao lado, quando tiver. Clicável para abrir o perfil.
function userName(username, verified, size, link) {
  const n = el(link === false ? 'span' : 'a', 'uname');
  if (n.tagName === 'A') {
    n.href = '/u/' + encodeURIComponent(username);
    n.classList.add('uname-link');
  }
  n.append(el('span', 'uname-t', username));
  if (verified) n.append(verifiedBadge(size));
  return n;
}

// Foto de perfil redonda; sem foto (ou se ela não carregar), mostra a inicial do nome.
function avatarEl(user, size = 40) {
  const a = el('span', 'avatar');
  a.style.setProperty('--s', size + 'px');
  a.style.setProperty('--h', hue(user.username || '?'));
  a.setAttribute('aria-hidden', 'true');
  const initial = (user.username || '?').charAt(0).toUpperCase();
  if (user.avatar_url) {
    const img = el('img');
    img.alt = '';
    img.src = user.avatar_url;
    img.referrerPolicy = 'no-referrer';
    img.addEventListener('error', () => { img.remove(); a.textContent = initial; });
    a.append(img);
  } else {
    a.textContent = initial;
  }
  return a;
}

// O editor de perfil só é baixado quando a pessoa abre "Editar perfil".
let profileScript;
function openProfileEditor(user) {
  if (!profileScript) {
    profileScript = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = '/js/profile.js';
      s.onload = resolve;
      s.onerror = () => { profileScript = null; reject(new Error('Não foi possível abrir o editor de perfil.')); };
      document.head.append(s);
    });
  }
  return profileScript.then(() => window.showProfileEditor(user)).catch((err) => toast(err.message));
}

function withIcon(name, label, cls, link) {
  const n = el(link ? 'a' : 'button', cls);
  if (n.tagName === 'BUTTON') n.type = 'button';
  n.append(icon(name), el('span', '', label));
  return n;
}

async function api(path, opts = {}) {
  const init = { method: opts.method || 'GET', credentials: 'same-origin', headers: {} };
  if (opts.json) {
    init.body = JSON.stringify(opts.json);
    init.headers['Content-Type'] = 'application/json';
  }
  if (opts.form) init.body = opts.form;
  let res;
  try {
    res = await fetch('/api' + path, init);
  } catch {
    throw new Error('Sem conexão com o servidor. Verifique sua internet e tente de novo.');
  }
  const text = await res.text().catch(() => '');
  let data = {};
  try { data = text ? JSON.parse(text) : {}; } catch { data = {}; }
  if (!res.ok) {
    // Se o servidor responder com algo que não é JSON (HTML de 404/500/504 da
    // camada de deploy), exibimos o status real para diagnóstico, em vez de
    // uma mensagem genérica que esconde a causa.
    const err = new Error(data.error || `O servidor respondeu com erro (HTTP ${res.status}). Tente novamente em instantes.`);
    err.status = res.status;
    err.raw = text;
    throw err;
  }
  return data;
}

function hue(text) {
  let h = 2166136261;
  for (const c of String(text)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0) % 360;
}

function ratingLabel(g) {
  const n = el('span', 'rate');
  n.append(icon('star', 14), el('span', '', g.rating_count ? g.rating_avg.toFixed(1).replace('.', ',') : 'Novo'));
  return n;
}

function gameCard(g, compact) {
  const a = el('a', 'card' + (compact ? ' compact' : ''));
  a.href = '/games/' + encodeURIComponent(g.slug);
  const media = el('div', 'card-media');
  if (g.cover_url) {
    const img = new Image();
    img.src = g.cover_url;
    img.alt = 'Capa de ' + g.name;
    img.decoding = 'async';
    img.loading = 'lazy';
    media.append(img);
  } else {
    media.style.setProperty('--h', hue(g.name));
    media.append(el('span', 'card-initial', g.name.charAt(0).toUpperCase()));
  }
  const body = el('div', 'card-body');
  const meta = el('div', 'card-meta');
  if (g.category) meta.append(el('span', 'tag', g.category));
  meta.append(ratingLabel(g));
  body.append(el('h3', 'card-title', g.name), meta);
  a.append(media, body);
  return a;
}

const fmtDate = (d) => {
  if (!d) return '—';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
};

// Aviso curto, um por vez: um novo troca o anterior em vez de empilhar.
let toastTimer = 0;
function toast(msg, ms) {
  document.querySelectorAll('.toast[data-toast]').forEach((n) => n.remove());
  const t = el('div', 'toast', msg);
  t.dataset.toast = '1';
  t.setAttribute('role', 'status');
  document.body.append(t);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.remove(), ms || 2600);
}

const DISCORD_URL = 'https://discord.gg/nHZ7UDahnY';

function discordLink() {
  const a = withIcon('discord', 'Discord', 'alink', true);
  a.href = DISCORD_URL;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.title = 'Entrar no nosso Discord';
  a.setAttribute('aria-label', 'Entrar no nosso Discord');
  return a;
}

// Menu do usuário: botão de três traços que abre Meus jogos, Discord, Admin (se tiver) e Sair, com animação.
let closeUserMenu = null;
const ROLE_LABELS = { admin: 'Administrador', moderator: 'Moderador', developer: 'Desenvolvedor', user: 'Jogador' };

function buildUserMenu(user) {
  if (closeUserMenu) closeUserMenu(); // mountAuth pode rodar de novo na mesma página: não acumular ouvintes
  const wrap = el('div', 'menu-wrap');
  const btn = el('button', 'menu-btn');
  btn.type = 'button';
  btn.setAttribute('aria-label', 'Abrir menu');
  btn.setAttribute('aria-haspopup', 'true');
  btn.setAttribute('aria-expanded', 'false');
  btn.setAttribute('aria-controls', 'main-menu');
  const bars = el('span', 'bars');
  bars.setAttribute('aria-hidden', 'true');
  bars.append(el('i'), el('i'), el('i'));
  btn.append(bars);

  const panel = el('div', 'menu-panel');
  panel.id = 'main-menu';
  panel.setAttribute('role', 'menu');

  const who = el('div', 'menu-user');
  who.append(avatarEl(user, 40));
  const info = el('div', 'menu-who');
  const strong = el('strong');
  strong.append(userName(user.username, user.verified, 15));
  info.append(strong, el('small', '', user.verified ? 'Conta verificada' : (ROLE_LABELS[user.role] || 'Jogador')));
  who.append(info);
  panel.append(who);

  const items = [];
  const link = (name, label, href, extra) => {
    const a = withIcon(name, label, 'menu-item', true);
    a.href = href;
    a.setAttribute('role', 'menuitem');
    if (extra) extra(a);
    items.push(a);
    return a;
  };
  link('user', 'Meu perfil', '/u/' + encodeURIComponent(user.username));
  const edit = withIcon('pencil', 'Editar perfil', 'menu-item');
  edit.setAttribute('role', 'menuitem');
  edit.addEventListener('click', () => {
    setOpen(false);
    openProfileEditor(user);
  });
  items.push(edit);
  link('heart', 'Meus jogos', '/library');
  link('bell', 'Seguindo', '/seguindo');
  link('settings', 'Configurações', '/configuracoes');
  link('discord', 'Discord', DISCORD_URL, (a) => {
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
  });
  if (user.role === 'admin' || user.role === 'moderator') link('shield', 'Admin', '/admin');
  const out = withIcon('logout', 'Sair', 'menu-item menu-out');
  out.setAttribute('role', 'menuitem');
  out.addEventListener('click', async () => {
    out.disabled = true;
    await api('/auth/logout', { method: 'POST' }).catch(() => {});
    location.reload();
  });
  items.push(out);
  items.forEach((it, i) => it.style.setProperty('--i', String(i + 1)));
  who.style.setProperty('--i', '0');
  panel.append(...items.slice(0, -1), el('div', 'menu-sep'), out);

  const setOpen = (open, refocus) => {
    panel.classList.toggle('open', open);
    btn.setAttribute('aria-expanded', String(open));
    btn.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
    if (!open && refocus) btn.focus();
  };
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    setOpen(!panel.classList.contains('open'));
  });
  const onDoc = (e) => { if (!wrap.contains(e.target)) setOpen(false); };
  const onKey = (e) => {
    if (e.key === 'Escape' && panel.classList.contains('open')) setOpen(false, true);
    // setas movem o foco entre os itens quando o menu está aberto
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && panel.classList.contains('open')) {
      e.preventDefault();
      const i = items.indexOf(document.activeElement);
      const next = e.key === 'ArrowDown' ? (i + 1) % items.length : (i <= 0 ? items.length - 1 : i - 1);
      items[next].focus();
    }
  };
  document.addEventListener('click', onDoc);
  document.addEventListener('keydown', onKey);
  closeUserMenu = () => {
    document.removeEventListener('click', onDoc);
    document.removeEventListener('keydown', onKey);
    closeUserMenu = null;
  };
  wrap.append(btn, panel);
  return wrap;
}

// Sininho: abre /seguindo e mostra quantas novidades de quem você segue ainda não foram vistas.
function buildFeedBell() {
  const a = el('a', 'bell-link');
  a.href = '/seguindo';
  a.title = 'Novidades de quem você segue';
  a.setAttribute('aria-label', 'Novidades de quem você segue');
  a.append(icon('bell', 20));
  const badge = el('b', 'bell-badge');
  badge.hidden = true;
  a.append(badge);
  const paint = (n) => {
    badge.hidden = !n;
    badge.textContent = n > 99 ? '99+' : String(n || '');
    a.setAttribute('aria-label', n ? `Seguindo, ${n} novidade${n === 1 ? '' : 's'}` : 'Novidades de quem você segue');
  };
  a.paint = paint;
  let timer = 0;
  const check = async () => {
    if (document.hidden) return;
    try {
      paint((await api('/social/unread')).unread);
    } catch (err) {
      if (err.status === 401) clearInterval(timer);
    }
  };
  check();
  timer = setInterval(check, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  window.setFeedBadge = paint;
  return a;
}

// Seletor de idioma (PT / EN / ES / FR) ao lado do menu de três traços.
const LANG_KEY = 'obvilion:lang';
const LANGS = [
  { code: 'pt', label: 'Português', short: 'PT' },
  { code: 'en', label: 'English', short: 'EN' },
  { code: 'es', label: 'Español', short: 'ES' },
  { code: 'fr', label: 'Français', short: 'FR' }
];
function getLang() {
  try {
    const v = localStorage.getItem(LANG_KEY);
    if (LANGS.some((l) => l.code === v)) return v;
  } catch { /* ignore */ }
  return 'pt';
}
function setLang(code) {
  try { localStorage.setItem(LANG_KEY, code); } catch { /* ignore */ }
  document.documentElement.lang = code === 'pt' ? 'pt-BR' : code;
  document.documentElement.dataset.lang = code;
}
setLang(getLang());

function buildLangMenu() {
  const wrap = el('div', 'lang-wrap');
  const btn = el('button', 'lang-btn');
  btn.type = 'button';
  btn.setAttribute('aria-label', 'Idioma');
  btn.setAttribute('aria-haspopup', 'true');
  btn.setAttribute('aria-expanded', 'false');
  const cur = LANGS.find((l) => l.code === getLang()) || LANGS[0];
  btn.append(icon('globe', 18), el('span', 'lang-short', cur.short));

  const panel = el('div', 'lang-panel');
  panel.setAttribute('role', 'menu');
  panel.hidden = true;

  const setOpen = (open) => {
    panel.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
  };

  LANGS.forEach((l) => {
    const b = el('button', 'lang-item' + (l.code === cur.code ? ' on' : ''));
    b.type = 'button';
    b.setAttribute('role', 'menuitem');
    b.append(el('span', 'lang-code', l.short), el('span', '', l.label));
    b.addEventListener('click', () => {
      setLang(l.code);
      setOpen(false);
      btn.querySelector('.lang-short').textContent = l.short;
      panel.querySelectorAll('.lang-item').forEach((n) => n.classList.toggle('on', n === b));
      toast(l.code === 'pt' ? 'Idioma: Português' : l.code === 'en' ? 'Language: English' : l.code === 'es' ? 'Idioma: Español' : 'Langue : Français');
    });
    panel.append(b);
  });

  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    setOpen(panel.hidden);
  });
  document.addEventListener('click', (e) => {
    if (!wrap.contains(e.target)) setOpen(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') setOpen(false);
  });

  wrap.append(btn, panel);
  return wrap;
}

async function mountAuth(slot) {
  let user = null;
  try {
    user = await api('/auth/me');
  } catch {
    user = null;
  }
  slot.replaceChildren();
  if (!user) {
    const a = el('a', 'btn small', 'Entrar');
    a.href = '/login?next=' + encodeURIComponent(location.pathname + location.search);
    slot.append(buildLangMenu(), discordLink(), a);
    return null;
  }
  slot.append(buildFeedBell(), buildLangMenu(), buildUserMenu(user));
  if (user.verified) {
    const key = 'obvilion:verified:' + user.id;
    let seen = false;
    try { seen = localStorage.getItem(key) === '1'; localStorage.setItem(key, '1'); } catch { seen = true; }
    if (!seen) toast('Parabéns! Sua conta agora é verificada 🔨', 6000);
  }
  return user;
}

const authSlot = document.getElementById('auth-slot');
if (authSlot && !authSlot.dataset.manual) mountAuth(authSlot);


// ---------- preferências (guardadas só neste navegador) ----------
const PREFS_KEY = 'obvilion:prefs';
const PREF_DEFAULTS = {
  theme: 'dark', text: 'normal', motion: 'on', grid: 'on', glow: 'on', density: 'comfy', contrast: 'normal',
  cardsize: 'm', cardrate: 'on', cardcat: 'on', sortdef: 'recent', autofull: 'off',
  dockhide: 'off', docklabels: 'on', haptics: 'off', shortcuts: 'on',
  codesize: 'm', lines: 'on', termsize: 'm'
};
function loadPrefs() {
  try {
    return { ...PREF_DEFAULTS, ...JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') };
  } catch {
    return { ...PREF_DEFAULTS };
  }
}
function resolveTheme(t) {
  if (t === 'light') return 'light';
  if (t === 'auto') return window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  return 'dark';
}
function applyPrefs(p) {
  const d = document.documentElement;
  for (const k of Object.keys(PREF_DEFAULTS)) if (k !== 'theme') d.dataset[k] = p[k];
  d.dataset.theme = resolveTheme(p.theme);
  const meta = document.querySelector('meta[name=theme-color]');
  if (meta) meta.content = d.dataset.theme === 'light' ? '#f4f4f4' : '#000000';
}
function storePrefs(p) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(p));
  } catch { /* armazenamento bloqueado: a preferência vale só nesta visita */ }
  applyPrefs(p);
}
function savePref(key, value) {
  storePrefs({ ...loadPrefs(), [key]: value });
}
function resetPrefs() {
  storePrefs({ ...PREF_DEFAULTS });
}
applyPrefs(loadPrefs());
if (window.matchMedia) {
  matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => applyPrefs(loadPrefs()));
}

// Atalhos de teclado: "/" abre a busca e "," abre as configurações.
document.addEventListener('keydown', (e) => {
  if (loadPrefs().shortcuts !== 'on' || e.ctrlKey || e.metaKey || e.altKey) return;
  const t = e.target;
  if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
  if (document.getElementById('player')) return;
  if (e.key === '/' && location.pathname !== '/buscar') { e.preventDefault(); location.href = '/buscar'; }
  if (e.key === ',' && !location.pathname.startsWith('/configuracoes')) location.href = '/configuracoes';
});

// Dock de navegação flutuante (todas as páginas, menos o player em tela cheia).
function mountDock() {
  if (document.getElementById('player') || document.querySelector('.dock')) return;
  const items = [
    ['home', 'Início', '/', (p) => p === '/' || p === '/index.html'],
    ['code', 'Studio', '/studio', (p) => p.startsWith('/studio')],
    ['gamepad', 'Jogos', '/jogos', (p) => p.startsWith('/jogos') || p.startsWith('/games') || p === '/library'],
    ['chat', 'DMs', '/mensagens', (p) => p.startsWith('/mensagens')],
    ['settings', 'Ajustes', '/configuracoes', (p) => p.startsWith('/configuracoes')],
    ['search', 'Buscar', '/buscar', (p) => p.startsWith('/buscar')]
  ];
  const nav = el('nav', 'dock');
  nav.setAttribute('aria-label', 'Navegação principal');
  const pill = el('i', 'dock-pill');
  pill.setAttribute('aria-hidden', 'true');
  nav.append(pill);
  const path = location.pathname;
  for (const [ic, label, href, match] of items) {
    const a = el('a');
    a.href = href;
    a.append(icon(ic, 22), el('span', '', label));
    if (match(path)) a.setAttribute('aria-current', 'page');
    nav.append(a);
  }
  nav.addEventListener('click', (e) => {
    if (e.target.closest('a') && loadPrefs().haptics === 'on' && navigator.vibrate) navigator.vibrate(12);
  });
  // opcional: esconde a barra ao rolar para baixo e mostra ao rolar para cima
  let lastY = window.scrollY;
  window.addEventListener('scroll', () => {
    const y = window.scrollY;
    const hide = loadPrefs().dockhide === 'on' && y > lastY && y > 120;
    nav.classList.toggle('is-hidden', hide);
    lastY = y;
  }, { passive: true });
  document.body.append(nav);

  // A pílula de destaque desliza da aba onde você estava até a aba atual.
  const links = [...nav.querySelectorAll('a')];
  const cur = links.findIndex((a) => a.getAttribute('aria-current') === 'page');
  const place = (i) => {
    const a = links[i];
    pill.style.opacity = a ? '1' : '0';
    if (!a) return;
    pill.style.width = a.offsetWidth + 'px';
    pill.style.transform = 'translateX(' + a.offsetLeft + 'px)';
  };
  let prev = -1;
  try { const v = sessionStorage.getItem('obvilion:dock'); prev = v === null ? -1 : Number(v); } catch { prev = -1; }
  pill.style.transition = 'none';
  place(links[prev] && cur >= 0 ? prev : cur);
  pill.getBoundingClientRect();
  requestAnimationFrame(() => { pill.style.transition = ''; place(cur); });
  try { sessionStorage.setItem('obvilion:dock', String(cur)); } catch { /* sem armazenamento */ }
  window.addEventListener('resize', () => { pill.style.transition = 'none'; place(cur); });
  mountDmBadge(nav.querySelector('a[href="/mensagens"] .icon'));
}

// Selo de mensagens não lidas no ícone de DMs (só para quem está logado; confere a cada 30 s).
let dmBadge = null;
let dmTimer = 0;
function setDmBadge(n) {
  if (!dmBadge) return;
  dmBadge.hidden = !n;
  dmBadge.textContent = n > 99 ? '99+' : String(n || '');
  const a = dmBadge.closest('a');
  if (a) a.setAttribute('aria-label', n ? `DMs, ${n} não lida${n === 1 ? '' : 's'}` : 'DMs');
}
function mountDmBadge(holder) {
  if (!holder) return;
  dmBadge = el('b', 'dock-badge');
  dmBadge.hidden = true;
  holder.append(dmBadge);
  const check = async () => {
    if (document.hidden) return;
    try {
      setDmBadge((await api('/dm/unread')).unread);
    } catch (err) {
      if (err.status === 401) clearInterval(dmTimer); // deslogado: não adianta perguntar de novo
    }
  };
  check();
  dmTimer = setInterval(check, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
}
mountDock();
