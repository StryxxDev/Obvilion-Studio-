const vm = require('vm');
const path = require('path').posix;

const TEXT = /\.(html?|css|m?js|json|txt|md|xml)$/i;
const MAX_OUT = 20000;

function bad(message) {
  const err = new Error(message);
  err.terminal = true;
  return err;
}

function tokenize(line) {
  const out = [];
  const re = /"([^"]*)"|'([^']*)'|(>>|>)|([^\s"'>]+)/g;
  let m;
  while ((m = re.exec(line))) {
    if (m[1] !== undefined) out.push({ t: m[1], q: true });
    else if (m[2] !== undefined) out.push({ t: m[2], q: true });
    else out.push({ t: m[3] || m[4], q: false });
  }
  return out;
}

const norm = (p) => String(p || '').replace(/^\.?\//, '').replace(/\/+$/, '');
const fmt = (n) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`);

const HELP = [
  'Terminal do Studio. Opera só nos arquivos desta versão e não executa programas.',
  '',
  'ls [pasta]          lista arquivos e pastas',
  'tree                mostra a árvore completa',
  'cat <arquivo>       mostra o conteúdo de um arquivo de texto',
  'grep <texto> [pasta]  procura texto nos arquivos',
  'find <trecho>       procura arquivos pelo nome',
  'head [-n N] <arquivo>  primeiras linhas (padrão 10)',
  'tail [-n N] <arquivo>  últimas linhas (padrão 10)',
  'wc <arquivo>        conta linhas, palavras e bytes',
  'open <arquivo>      abre o arquivo no editor',
  'du                  total de arquivos e tamanho',
  'status              versão, arquivo inicial e modo',
  'check               valida JS, JSON e referências do HTML inicial',
  'touch <arquivo>     cria um arquivo vazio',
  'cp <origem> <destino>   copia um arquivo de texto',
  'mv <origem> <destino>   move ou renomeia',
  'rm <arquivo>        exclui; rm -r <pasta> exclui a pasta inteira',
  'echo "texto" > arq  grava texto (>> acrescenta)',
  'entry <arquivo>     define o arquivo inicial (.html)',
  'clear               limpa a tela (ou Ctrl+L)',
  '',
  'Dicas: Tab completa comandos e caminhos; setas navegam pelo histórico.'
].join('\n');

async function run(line, ctx) {
  const toks = tokenize(line);
  if (!toks.length) return '';
  const cmd = toks[0].t;
  const rest = toks.slice(1);
  const args = rest.filter((x) => x.q || (x.t !== '>' && x.t !== '>>')).map((x) => x.t);
  const files = ctx.files;
  const has = (p) => files.some((f) => f.path === p);
  const mutate = () => {
    if (!ctx.editable) throw bad('esta versão é somente leitura. Crie um rascunho a partir dela.');
  };
  const need = (n, usage) => {
    if (args.length < n) throw bad(`uso: ${usage}`);
  };

  switch (cmd) {
    case 'help':
      return HELP;
    case 'status':
      return `versão ${ctx.version}\nmodo: ${ctx.editable ? 'rascunho (editável)' : 'somente leitura'}\narquivo inicial: ${ctx.entry || 'não definido'}`;
    case 'pwd':
      return `/v${ctx.version}`;
    case 'mkdir':
      return 'pastas são criadas automaticamente ao criar um arquivo dentro delas.';
    case 'du':
      return `${files.length} arquivos, ${fmt(files.reduce((n, f) => n + f.size, 0))}`;
    case 'ls': {
      const dir = norm(args[0]);
      const seen = new Map();
      for (const f of files) {
        if (dir && !f.path.startsWith(dir + '/')) continue;
        const r = dir ? f.path.slice(dir.length + 1) : f.path;
        const name = r.split('/')[0];
        seen.set(name, r.includes('/') ? { dir: true } : { size: f.size });
      }
      if (!seen.size) throw bad('pasta não encontrada.');
      return [...seen.entries()]
        .sort((a, b) => (b[1].dir ? 1 : 0) - (a[1].dir ? 1 : 0) || a[0].localeCompare(b[0]))
        .map(([n, i]) => (i.dir ? `${n}/` : `${n}  ${fmt(i.size)}`))
        .join('\n');
    }
    case 'tree': {
      const printed = new Set();
      const lines = [];
      for (const f of [...files].sort((a, b) => a.path.localeCompare(b.path))) {
        const parts = f.path.split('/');
        for (let i = 0; i < parts.length - 1; i++) {
          const d = parts.slice(0, i + 1).join('/');
          if (!printed.has(d)) {
            printed.add(d);
            lines.push('  '.repeat(i) + parts[i] + '/');
          }
        }
        lines.push('  '.repeat(parts.length - 1) + parts[parts.length - 1]);
      }
      return lines.join('\n') || 'nenhum arquivo.';
    }
    case 'cat': {
      need(1, 'cat <arquivo>');
      const p = norm(args[0]);
      if (!has(p)) throw bad('arquivo não encontrado.');
      const text = await ctx.read(p);
      return text.length > 60000 ? text.slice(0, 60000) + '\n[saída cortada]' : text;
    }
    case 'find': {
      need(1, 'find <trecho>');
      const q = args[0].toLowerCase();
      return files.filter((f) => f.path.toLowerCase().includes(q)).map((f) => f.path).join('\n') || 'nada encontrado.';
    }
    case 'head':
    case 'tail': {
      need(1, `${cmd} [-n N] <arquivo>`);
      let n = 10;
      let file = args[0];
      if (args[0] === '-n') {
        n = parseInt(args[1], 10);
        file = args[2];
        if (!(n > 0) || !file) throw bad(`uso: ${cmd} -n <número> <arquivo>`);
      }
      const p = norm(file);
      if (!has(p)) throw bad('arquivo não encontrado.');
      const rows = (await ctx.read(p)).replace(/\n$/, '').split('\n');
      n = Math.min(n, 500);
      return (cmd === 'head' ? rows.slice(0, n) : rows.slice(-n)).join('\n');
    }
    case 'wc': {
      need(1, 'wc <arquivo>');
      const p = norm(args[0]);
      if (!has(p)) throw bad('arquivo não encontrado.');
      const text = await ctx.read(p);
      const words = text.trim() ? text.trim().split(/\s+/).length : 0;
      return `${text ? text.replace(/\n$/, '').split('\n').length : 0} linhas, ${words} palavras, ${Buffer.byteLength(text)} bytes`;
    }
    case 'grep': {
      need(1, 'grep <texto> [pasta]');
      const q = args[0].toLowerCase();
      const dir = norm(args[1]);
      const out = [];
      let scanned = 0;
      for (const f of files) {
        if (!TEXT.test(f.path) || f.size > 200 * 1024 || (dir && !f.path.startsWith(dir + '/'))) continue;
        if (++scanned > 200 || out.length >= 60) break;
        (await ctx.read(f.path)).split('\n').forEach((l, i) => {
          if (out.length < 60 && l.toLowerCase().includes(q)) out.push(`${f.path}:${i + 1}: ${l.trim().slice(0, 160)}`);
        });
      }
      return out.join('\n') || 'nenhuma ocorrência.';
    }
    case 'touch': {
      need(1, 'touch <arquivo>');
      mutate();
      const p = norm(args[0]);
      if (!has(p)) await ctx.write(p, '');
      return '';
    }
    case 'cp': {
      need(2, 'cp <origem> <destino>');
      mutate();
      const a = norm(args[0]);
      if (!has(a)) throw bad('origem não encontrada.');
      await ctx.write(norm(args[1]), await ctx.read(a));
      return '';
    }
    case 'mv': {
      need(2, 'mv <origem> <destino>');
      mutate();
      const a = norm(args[0]);
      if (!has(a)) throw bad('origem não encontrada.');
      await ctx.move(a, norm(args[1]));
      return '';
    }
    case 'rm': {
      mutate();
      const recursive = args[0] === '-r';
      const target = norm(recursive ? args[1] : args[0]);
      if (!target) throw bad('uso: rm <arquivo> | rm -r <pasta>');
      const hit = recursive ? files.filter((f) => f.path.startsWith(target + '/')) : files.filter((f) => f.path === target);
      if (!hit.length) throw bad('nada encontrado para excluir.');
      for (const f of hit) await ctx.del(f.path);
      return `${hit.length} arquivo(s) excluído(s).`;
    }
    case 'echo': {
      const ri = rest.findIndex((x) => !x.q && (x.t === '>' || x.t === '>>'));
      const text = (ri < 0 ? rest : rest.slice(0, ri)).map((x) => x.t).join(' ');
      if (ri < 0) return text;
      mutate();
      const target = norm(rest[ri + 1] && rest[ri + 1].t);
      if (!target) throw bad('uso: echo "texto" > arquivo');
      const append = rest[ri].t === '>>' && has(target);
      await ctx.write(target, (append ? await ctx.read(target) : '') + text + '\n');
      return '';
    }
    case 'entry': {
      need(1, 'entry <arquivo.html>');
      mutate();
      const p = norm(args[0]);
      if (!has(p) || !/\.html?$/i.test(p)) throw bad('informe um arquivo .html existente.');
      await ctx.setEntry(p);
      return `arquivo inicial: ${p}`;
    }
    case 'check': {
      const problems = [];
      let checked = 0;
      let skipped = 0;
      for (const f of files.slice(0, 300)) {
        if (f.size > 1024 * 1024) continue;
        if (/\.js$/i.test(f.path)) {
          const src = await ctx.read(f.path);
          if (/^\s*(import|export)\s/m.test(src)) {
            skipped++;
            continue;
          }
          checked++;
          try {
            new vm.Script(src, { filename: f.path });
          } catch (e) {
            problems.push(`${f.path}: ${e.message}`);
          }
        } else if (/\.json$/i.test(f.path)) {
          checked++;
          try {
            JSON.parse(await ctx.read(f.path));
          } catch (e) {
            problems.push(`${f.path}: ${e.message}`);
          }
        }
      }
      if (!ctx.entry) problems.push('arquivo inicial não definido.');
      else if (!has(ctx.entry)) problems.push(`arquivo inicial ausente: ${ctx.entry}`);
      else {
        const html = await ctx.read(ctx.entry);
        const base = path.dirname(ctx.entry);
        const re = /(?:src|href)\s*=\s*["']([^"'#?]+)["']/gi;
        let m;
        while ((m = re.exec(html))) {
          const ref = m[1].trim();
          if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|\/)/i.test(ref)) continue;
          const target = path.normalize(path.join(base, ref));
          if (!has(target)) problems.push(`${ctx.entry}: referência sem arquivo (${ref})`);
        }
      }
      const head = `${checked} arquivo(s) verificado(s)${skipped ? `, ${skipped} módulo(s) ES não analisado(s)` : ''}.`;
      return problems.length ? `${head}\n${problems.length} problema(s):\n${problems.join('\n')}` : `${head} Nenhum problema encontrado.`;
    }
    default:
      throw bad(`comando não encontrado: ${cmd}. Este terminal não executa programas. Digite help.`);
  }
}

async function exec(line, ctx) {
  const out = await run(line, ctx);
  return out.length > MAX_OUT ? out.slice(0, MAX_OUT) + '\n[saída cortada]' : out;
}

module.exports = { exec };
