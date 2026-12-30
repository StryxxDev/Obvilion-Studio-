// Acesso ao banco via PostgREST (API REST do Supabase) em vez de conexão direta
// ao Postgres. Planos free do Supabase não resolvem os hosts de conexão
// direta (db.<ref>.supabase.co / <ref>.pooler.supabase.co) de dentro da Vercel,
// mas o host público do PostgREST (<ref>.supabase.co/rest/v1) resolve globalmente.
const cfg = require('./config');

const BASE = (process.env.SUPABASE_URL || '').replace(/\/+$/, '') + '/rest/v1';
const KEY = process.env.SUPABASE_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';

function headers(extra) {
  return Object.assign({
    'apikey': KEY,
    'Authorization': 'Bearer ' + KEY,
    'Content-Type': 'application/json',
    'Prefer': 'return=representation'
  }, extra || {});
}

async function req(method, path, body) {
  const url = BASE + path;
  const r = await fetch(url, {
    method,
    headers: headers(),
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(10000)
  });
  const text = await r.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = null; }
  if (!r.ok) {
    const msg = (json && (json.message || json.error)) || r.statusText || ('HTTP ' + r.status);
    const err = new Error('PostgREST ' + method + ' ' + path + ': ' + msg);
    err.status = r.status;
    err.code = r.status === 409 ? '23505' : undefined;
    throw err;
  }
  return json || [];
}

// GET /rest/v1/users com filtros. Retorna array de linhas.
// O valor de um filtro pode ser "ieq.<valor>" para comparação case-insensitive.
// O campo `select` sobrescreve a seleção de colunas (default '*').
async function getUsers(where, select) {
  let path = '/users?select=' + (select || '*');
  if (where && Object.keys(where).length) {
    const filters = Object.entries(where)
      .map(([col, val]) => {
        let op = 'eq';
        let v = val;
        if (typeof val === 'string' && val.startsWith('ieq.')) { op = 'ilike'; v = val.slice(5); }
        return col + '=' + op + '.' + encodeURIComponent(v);
      })
      .join('&');
    path += '&' + filters;
  }
  return req('GET', path);
}

async function getUserByEmail(email) {
  const rows = await getUsers({ email: email });
  return rows[0] || null;
}

// Retorna o usuário com os campos usados pelo middleware loadUser.
async function getUserById(id) {
  const rows = await getUsers({ id: id }, 'id,email,username,role,avatar_url,created_at,coins,verified');
  return rows[0] || null;
}

// POST com retorno da linha inserida (Prefer: return=representation).
async function insertUser(data) {
  const rows = await req('POST', '/users', data);
  return rows[0] || null;
}

// Atualiza um usuário por id. Retorna a linha atualizada.
async function updateUser(id, data) {
  const rows = await req('PATCH', '/users?id=eq.' + encodeURIComponent(id), data);
  return rows[0] || null;
}

// Busca um usuário por username, case-insensitive (PostgREST deste Supabase
// não aceita o operador ieq; ilike sem wildcards faz igualdade case-insensitive).
async function getUserByUsername(username) {
  const rows = await req('GET', '/users?select=id,username,verified,avatar_url&username=ilike.' + encodeURIComponent(username));
  return rows[0] || null;
}

// Conta de uma tabela com filtro simples: { table, where, params }.
// where: objeto coluna->valor (suporta "ieq.") ou { col: { op, val } }.
async function count(table, where) {
  let path = '/' + table + '?select=count';
  if (where && Object.keys(where).length) {
    const filters = Object.entries(where)
      .map(([col, val]) => {
        let op = 'eq';
        let v = val;
        if (typeof val === 'string' && val.startsWith('ieq.')) { op = 'ilike'; v = val.slice(5); }
        else if (val && typeof val === 'object') { op = val.op || 'eq'; v = val.val; }
        return col + '=' + op + '.' + encodeURIComponent(v);
      })
      .join('&');
    path += '&' + filters;
  }
  const rows = await req('GET', path);
  return rows[0] && rows[0].count != null ? Number(rows[0].count) : 0;
}

async function countUsers() {
  return count('users');
}

// Lista jogos publicados de um dono, com join de versão e categoria.
async function listGamesByOwner(ownerId) {
  const select = 'id,slug,name,description,cover_url,banner_url,featured,play_count,published_at,updated_at,current_version_id,category_id';
  // PostgREST não faz JOINs; montamos por chamadas separadas.
  const games = await req('GET', '/games?select=' + select + '&owner_id=eq.' + encodeURIComponent(ownerId) + '&status=eq.published&order=published_at.desc.nullslast&limit=60');
  if (!games.length) return [];
  const versionIds = games.map((g) => g.current_version_id).filter(Boolean);
  const versions = versionIds.length
    ? await req('GET', '/game_versions?select=id,version&id=in.(' + versionIds.map((id) => encodeURIComponent(id)).join(',') + ')')
    : [];
  const versionById = new Map(versions.map((v) => [v.id, v.version]));
  const categoryIds = [...new Set(games.map((g) => g.category_id).filter(Boolean))];
  const categories = categoryIds.length
    ? await req('GET', '/categories?select=id,name,slug&id=in.(' + categoryIds.map((id) => encodeURIComponent(id)).join(',') + ')')
    : [];
  const catById = new Map(categories.map((c) => [c.id, c]));
  return games.map((g) => ({
    id: g.id,
    slug: g.slug,
    name: g.name,
    description: g.description,
    version: versionById.get(g.current_version_id) || null,
    cover_url: g.cover_url,
    banner_url: g.banner_url,
    featured: g.featured,
    play_count: g.play_count,
    published_at: g.published_at,
    updated_at: g.updated_at,
    category: catById.get(g.category_id) ? catById.get(g.category_id).name : null,
    category_slug: catById.get(g.category_id) ? catById.get(g.category_id).slug : null,
    owner: null
  }));
}

module.exports = { getUserByEmail, getUserById, getUserByUsername, insertUser, updateUser, countUsers, count, listGamesByOwner, req };
