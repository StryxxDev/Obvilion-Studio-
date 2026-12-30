const AdmZip = require('adm-zip');
const crypto = require('crypto');
const mime = require('mime-types');
const cfg = require('../config');

const ALLOWED = new Set([
  'html','htm','css','js','mjs','json','txt','md','xml','wasm','map',
  'png','jpg','jpeg','gif','webp','avif','svg','ico',
  'mp3','ogg','wav','m4a','mp4','webm',
  'woff','woff2','ttf','otf','glb','gltf','bin','atlas','tmx','tsx'
]);

function fail(message) {
  const err = new Error(message);
  err.status = 400;
  return err;
}

function cleanPath(name) {
  const p = name.replace(/^\.\//, '');
  if (!p || p.includes('\0') || p.includes('\\') || p.startsWith('/') || /^[a-zA-Z]:/.test(p)) throw fail(`Caminho inválido: ${name}`);
  const parts = p.split('/');
  if (parts.some((s) => s === '..' || s === '.' || s === '')) throw fail(`Caminho inválido: ${name}`);
  if (parts.some((s) => s.startsWith('.'))) return null;
  return parts.join('/');
}

function extract(buffer) {
  if (buffer.length > cfg.limits.zipBytes) throw fail('ZIP maior que o limite permitido.');
  let zip;
  try {
    zip = new AdmZip(buffer);
  } catch {
    throw fail('Arquivo ZIP inválido ou corrompido.');
  }
  const entries = zip.getEntries().filter((e) => !e.isDirectory && !e.entryName.startsWith('__MACOSX/'));
  if (!entries.length) throw fail('O ZIP está vazio.');
  if (entries.length > cfg.limits.files) throw fail('Arquivos demais no ZIP.');

  let total = 0;
  const declared = entries.map((e) => {
    const size = e.header.size;
    if (size > cfg.limits.fileBytes) throw fail(`Arquivo grande demais: ${e.entryName}`);
    total += size;
    return { entry: e, path: cleanPath(e.entryName), size };
  }).filter((f) => f.path);
  if (total > cfg.limits.totalBytes) throw fail('Conteúdo descompactado maior que o limite permitido.');

  if (!declared.length) throw fail('O ZIP não tem nenhum arquivo utilizável (arquivos que começam com ponto são ignorados).');
  const prefix = commonRoot(declared.map((f) => f.path));
  const seen = new Set();
  return declared.map((f) => {
    const rel = prefix ? f.path.slice(prefix.length) : f.path;
    const ext = rel.split('.').pop().toLowerCase();
    if (!rel.includes('.') || !ALLOWED.has(ext)) throw fail(`Tipo de arquivo não permitido: ${rel}`);
    if (seen.has(rel.toLowerCase())) throw fail(`Arquivo duplicado no ZIP: ${rel}`);
    seen.add(rel.toLowerCase());
    const data = f.entry.getData();
    if (data.length !== f.size) throw fail(`Tamanho inconsistente: ${rel}`);
    return {
      path: rel,
      data,
      size: data.length,
      contentType: mime.lookup(ext) || 'application/octet-stream',
      sha256: crypto.createHash('sha256').update(data).digest('hex')
    };
  });
}

function commonRoot(paths) {
  const first = paths[0].split('/');
  if (first.length < 2) return '';
  const root = first[0] + '/';
  return paths.every((p) => p.startsWith(root)) ? root : '';
}

module.exports = { extract, cleanPath, fail, ALLOWED };
