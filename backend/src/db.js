// Acesso ao banco via PostgREST RPC (função exec_sql no Supabase) em vez de
// conexão direta ao Postgres. Planos free do Supabase não resolvem os hosts
// de conexão direta (db.<ref>.supabase.co / <ref>.pooler.supabase.co) de dentro
// da Vercel, mas o host público do PostgREST (<ref>.supabase.co/rest/v1)
// resolve globalmente. Esta classe implementa a mesma API do pg.Pool
// (query / connect / end) que os routes usam.
const cfg = require('./config');

const BASE = (process.env.SUPABASE_URL || '').replace(/\/+$/, '') + '/rest/v1';
const KEY = process.env.SUPABASE_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';

async function run(sql, params) {
  const body = { sql: String(sql || ''), params: params || [] };
  const r = await fetch(BASE + '/rpc/exec_sql', {
    method: 'POST',
    headers: {
      'apikey': KEY,
      'Authorization': 'Bearer ' + KEY,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30000)
  });
  const text = await r.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  if (!r.ok) {
    const msg = (data && (data.message || data.error)) || r.statusText || ('HTTP ' + r.status);
    const err = new Error('DB ' + msg);
    err.status = r.status;
    throw err;
  }
  return {
    rows: data && Array.isArray(data.rows) ? data.rows : [],
    rowCount: data && data.rowCount != null ? Number(data.rowCount) : 0
  };
}

// Comandos de controle de transação não são executáveis via RPC (cada chamada
// é uma conexão própria); eles são aceitos e ignorados para manter a API.
const TRANSACTION_CMDS = new Set(['BEGIN', 'START', 'COMMIT', 'ROLLBACK', 'END', 'SAVEPOINT', 'RELEASE']);

async function query(sql, params) {
  const head = String(sql || '').trim().split(/\s+/)[0].toUpperCase();
  if (TRANSACTION_CMDS.has(head)) return { rows: [], rowCount: 0 };
  return run(sql, params);
}

const pool = {
  query,
  connect() {
    return Promise.resolve({ query, release() {} });
  },
  end() {
    return Promise.resolve();
  }
};

module.exports = pool;
