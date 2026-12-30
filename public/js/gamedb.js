function openGameDb(project, onBack) {
  const root = $('#studio');
  const base = `/studio/projects/${project.id}/db`;
  let tab = 'overview';
  let ai = { enabled: false };
  let stats = { entries: 0, saves: 0, enabled: false, name: 'Ranking' };

  const act = (label, fn, cls) => {
    const b = el('button', cls || 'bsec', label);
    b.type = 'button';
    b.addEventListener('click', async () => {
      b.disabled = true;
      try { await fn(); } catch (err) { toast(err.message); } finally { b.disabled = false; }
    });
    return b;
  };
  const fieldOf = (label, node) => {
    const l = el('label', 'field', label);
    l.append(node);
    return l;
  };
  const inp = (attrs) => {
    const i = document.createElement(attrs.tag || 'input');
    for (const [k, v] of Object.entries(attrs)) if (k !== 'tag') i.setAttribute(k, v);
    return i;
  };

  async function loadStats() {
    try {
      const [lb, saves] = await Promise.all([
        api(base + '/leaderboard').catch(() => ({ settings: {}, entries: [] })),
        api(base + '/saves').catch(() => [])
      ]);
      stats = {
        entries: (lb.entries || []).length,
        saves: (saves || []).length,
        enabled: !!(lb.settings && lb.settings.enabled),
        name: (lb.settings && lb.settings.name) || 'Ranking'
      };
    } catch {
      stats = { entries: 0, saves: 0, enabled: false, name: 'Ranking' };
    }
  }

  function header() {
    const head = el('div', 'db-head');
    const left = el('div', 'db-head-left');
    const mark = el('span', 'db-mark');
    mark.append(icon('layers', 20));
    left.append(mark, el('div', '', null));
    left.lastChild.append(
      el('h1', '', 'Minhas Databases'),
      el('p', 'muted', 'Gerencie ranking, dados salvos e integração do jogo.')
    );
    const back = withIcon('back', project.name, 'bsec');
    back.addEventListener('click', onBack);
    head.append(left, back);
    return head;
  }

  function tiles() {
    const grid = el('div', 'db-tiles');
    const tile = (value, label, sub) => {
      const t = el('div', 'db-tile');
      t.append(el('span', 'db-tile-label', label));
      t.append(el('strong', '', String(value)));
      if (sub) t.append(el('span', 'db-tile-sub', sub));
      return t;
    };
    grid.append(
      tile(1, 'Total de Databases', stats.enabled ? '1 online' : '0 online'),
      tile(stats.entries, 'Entradas no ranking', stats.enabled ? 'ranking ativo' : 'ranking off'),
      tile(stats.saves, 'Dados salvos', 'chaves de jogadores'),
      tile(stats.enabled ? '100%' : '0%', 'Status', stats.enabled ? 'completo' : 'pendente')
    );
    return grid;
  }

  function toolbar() {
    const bar = el('div', 'db-toolbar');
    const search = inp({ type: 'search', placeholder: 'Pesquisar databases...', 'aria-label': 'Pesquisar' });
    search.className = 'db-search';
    search.addEventListener('input', () => {
      const q = search.value.trim().toLowerCase();
      root.querySelectorAll('.db-card').forEach((c) => {
        c.hidden = q && !c.dataset.name.includes(q);
      });
    });
    const filters = el('div', 'db-filters');
    filters.append(el('span', 'db-chip', 'Todos os Períodos'), el('span', 'db-chip', 'Mais Recente'));
    bar.append(search, filters);
    return bar;
  }

  async function overviewTab(box) {
    await loadStats();
    box.append(tiles(), toolbar());

    const list = el('div', 'db-list');
    if (!stats.enabled && !stats.entries && !stats.saves) {
      const empty = el('div', 'db-empty');
      empty.append(
        el('h2', '', 'Nenhuma database ainda'),
        el('p', 'muted', 'Crie a database deste jogo para ranking, dados salvos e integração no código.'),
        act('+  Nova Database', async () => {
          await api(base + '/leaderboard/settings', {
            method: 'PUT',
            json: {
              name: 'Ranking',
              sort_order: 'desc',
              min_score: '',
              max_score: '',
              min_seconds: 0,
              max_per_minute: 10,
              enabled: true
            }
          });
          toast('Database criada');
          tab = 'ranking';
          paint();
        }, 'btn')
      );
      list.append(empty);
    } else {
      const card = el('button', 'db-card');
      card.type = 'button';
      card.dataset.name = (stats.name + ' ranking saves ' + project.name).toLowerCase();
      const av = el('span', 'db-card-av');
      av.append(icon('layers', 18));
      const meta = el('span', 'db-card-meta');
      meta.append(
        el('strong', '', stats.name || 'Database do jogo'),
        el('small', '', `PostgreSQL · ${stats.enabled ? 'online' : 'pausada'} · ${stats.entries} entradas · ${stats.saves} saves`)
      );
      const badge = el('span', 'db-badge ' + (stats.enabled ? 'on' : 'off'), stats.enabled ? 'Ativa' : 'Off');
      card.append(av, meta, badge);
      card.addEventListener('click', () => { tab = 'ranking'; paint(); });
      list.append(card);

      const actions = el('div', 'db-actions');
      actions.append(
        act('Abrir ranking', async () => { tab = 'ranking'; paint(); }, 'btn small'),
        act('Dados salvos', async () => { tab = 'saves'; paint(); }, 'bsec'),
        act('Integração', async () => { tab = 'guide'; paint(); }, 'bsec')
      );
      list.append(actions);
    }
    box.append(list);
  }

  async function rankingTab(box) {
    const data = await api(base + '/leaderboard');
    const s = data.settings;
    const name = inp({ maxlength: 40 });
    name.value = s.name;
    const order = inp({ tag: 'select' });
    order.append(
      new Option('Maior pontuação é melhor', 'desc', false, s.sort_order === 'desc'),
      new Option('Menor valor é melhor (ex.: tempo)', 'asc', false, s.sort_order === 'asc')
    );
    const min = inp({ type: 'number', step: 'any' });
    min.value = s.min_score ?? '';
    const max = inp({ type: 'number', step: 'any' });
    max.value = s.max_score ?? '';
    const secs = inp({ type: 'number', min: '0', max: '86400' });
    secs.value = s.min_seconds;
    const perMin = inp({ type: 'number', min: '1', max: '60' });
    perMin.value = s.max_per_minute;
    const enabled = inp({ type: 'checkbox' });
    enabled.checked = s.enabled;
    const err = el('p', 'err');
    err.setAttribute('role', 'alert');

    const form = el('div', 'form');
    const r1 = el('div', 'row2');
    r1.append(fieldOf('Nome do ranking', name), fieldOf('Ordem', order));
    const r2 = el('div', 'row2');
    r2.append(fieldOf('Pontuação mínima aceita', min), fieldOf('Pontuação máxima aceita', max));
    const r3 = el('div', 'row2');
    r3.append(fieldOf('Segundos mínimos de partida', secs), fieldOf('Envios por minuto (por jogador)', perMin));
    const en = el('label', 'check');
    en.append(enabled, document.createTextNode(' Ranking ativo'));
    const save = act('Salvar regras', async () => {
      err.textContent = '';
      try {
        await api(base + '/leaderboard/settings', {
          method: 'PUT',
          json: {
            name: name.value,
            sort_order: order.value,
            min_score: min.value,
            max_score: max.value,
            min_seconds: secs.value,
            max_per_minute: perMin.value,
            enabled: enabled.checked
          }
        });
        toast('Regras salvas');
      } catch (ex) { err.textContent = ex.message; }
    }, 'btn small');
    form.append(r1, r2, r3, en, err, save);

    const rules = el('div', 'panel');
    rules.append(
      el('h2', '', 'Regras do ranking'),
      el('p', 'muted', 'O navegador do jogador pode ser manipulado. Estes limites são conferidos no servidor.'),
      form
    );
    box.append(rules);

    if (ai.enabled) {
      const p = el('div', 'panel');
      p.append(el('h2', '', 'Configurar com IA'));
      p.append(el('p', 'muted small', 'Descreva como o jogo pontua. A IA sugere as regras e você confere antes de aplicar.'));
      const desc = inp({ tag: 'textarea', maxlength: 2000 });
      desc.placeholder = 'Ex.: corrida infinita, ganha 10 pontos por moeda e 1 por metro';
      const path = inp({ placeholder: 'js/game.js (opcional)' });
      const out = el('div', 'ai-out');
      const ask = act('Gerar sugestão', async () => {
        out.textContent = 'Analisando...';
        try {
          const r = await api(base + '/leaderboard/suggest', { method: 'POST', json: { description: desc.value, path: path.value } });
          out.replaceChildren();
          out.append(el('p', '', r.explanation));
          const t = r.settings;
          out.append(el('p', 'muted', `Ordem: ${t.sort_order}, mínimo: ${t.min_score ?? 'sem'}, máximo: ${t.max_score ?? 'sem'}`));
          out.append(act('Preencher formulário com a sugestão', async () => {
            name.value = t.name;
            order.value = t.sort_order;
            min.value = t.min_score ?? '';
            max.value = t.max_score ?? '';
            secs.value = t.min_seconds;
            perMin.value = t.max_per_minute;
            toast('Conferir e clicar em Salvar regras');
          }, 'btn small'));
        } catch (ex) { out.textContent = ex.message; }
      }, 'btn small');
      p.append(fieldOf('Como o jogo pontua', desc), fieldOf('Arquivo (opcional)', path), ask, out);
      box.append(p);
    }

    const entries = el('div', 'panel');
    entries.append(el('h2', '', `Entradas (${data.entries.length})`));
    const tools = el('div', 'vtools');
    const exp = el('a', 'bsec', 'Exportar CSV');
    exp.href = `/api${base}/leaderboard/export`;
    exp.setAttribute('download', '');
    tools.append(exp, act('Zerar ranking', async () => {
      if (prompt(`Isso apaga todas as entradas. Digite ${project.slug} para confirmar.`) !== project.slug) return;
      await api(base + '/leaderboard/reset', { method: 'POST', json: { confirm: project.slug } });
      paint();
    }));
    entries.append(tools);
    if (!data.entries.length) entries.append(el('p', 'muted', 'Nenhuma pontuação registrada ainda.'));
    data.entries.forEach((e, i) => {
      const row = el('div', 'arow');
      const left = el('div', 'pinfo');
      left.append(
        el('strong', '', `${e.hidden ? '-' : i + 1}. ${e.username}`),
        el('span', 'muted', `${e.submissions} envio(s), ${new Date(e.updated_at).toLocaleString('pt-BR')}${e.hidden ? ', oculto' : ''}`)
      );
      const score = inp({ type: 'number', step: 'any', 'aria-label': 'Pontuação de ' + e.username });
      score.value = e.score;
      score.className = 'score-input';
      const t = el('div', 'vtools');
      t.append(
        score,
        act('Salvar', async () => {
          await api(`${base}/leaderboard/entries/${e.user_id}`, { method: 'PATCH', json: { score: score.value } });
          toast('Pontuação alterada');
          paint();
        }),
        act(e.hidden ? 'Mostrar' : 'Ocultar', async () => {
          await api(`${base}/leaderboard/entries/${e.user_id}`, { method: 'PATCH', json: { hidden: !e.hidden } });
          paint();
        }),
        act('Excluir', async () => {
          if (!confirm(`Excluir a entrada de ${e.username}?`)) return;
          await api(`${base}/leaderboard/entries/${e.user_id}`, { method: 'DELETE' });
          paint();
        })
      );
      row.append(left, t);
      entries.append(row);
    });
    box.append(entries);
  }

  async function savesTab(box) {
    const rows = await api(base + '/saves');
    const p = el('div', 'panel');
    p.append(
      el('h2', '', `Dados salvos dos jogadores (${rows.length})`),
      el('p', 'muted', 'Dados que o jogo guarda com Obvilion.save (progresso, configurações). Até 50 chaves de 16 KB por jogador.')
    );
    if (!rows.length) p.append(el('p', 'muted', 'Nenhum dado salvo ainda.'));
    for (const r of rows) {
      const row = el('div', 'arow');
      const left = el('div', 'pinfo');
      left.append(
        el('strong', '', `${r.username}: ${r.key}`),
        el('span', 'muted', `${r.size} B, ${new Date(r.updated_at).toLocaleString('pt-BR')}`)
      );
      const t = el('div', 'vtools');
      t.append(act('Excluir', async () => {
        if (!confirm('Excluir este dado do jogador?')) return;
        await api(`${base}/saves?user=${r.user_id}&key=${encodeURIComponent(r.key)}`, { method: 'DELETE' });
        paint();
      }));
      row.append(left, t);
      p.append(row);
    }
    box.append(p);
  }

  function guideTab(box) {
    const code = `<script src="/obvilion.js"></script>
<script>
  // ao terminar a partida
  Obvilion.submitScore(1500, { fase: 3 })
    .then(function (r) { console.log('Posição', r.rank, 'Melhor', r.score); })
    .catch(function (e) { console.log(e.message); });

  // ranking e dados salvos
  Obvilion.getLeaderboard(10).then(function (r) { console.log(r.entries); });
  Obvilion.save('progresso', { nivel: 5 });
  Obvilion.load('progresso').then(function (r) { console.log(r.value); });
</script>`;
    const p = el('div', 'panel');
    p.append(
      el('h2', '', 'Como usar no seu jogo'),
      el('p', 'muted', 'Cole no HTML do jogo. Funciona dentro do player da Obvilion, com o jogador logado.')
    );
    const pre = el('pre', 'ai-out');
    pre.textContent = code;
    p.append(pre, act('Copiar código', async () => {
      await navigator.clipboard.writeText(code);
      toast('Código copiado');
    }));
    box.append(p);
  }

  async function paint() {
    const defs = [
      ['overview', 'Visão geral', overviewTab],
      ['ranking', 'Ranking', rankingTab],
      ['saves', 'Dados salvos', savesTab],
      ['guide', 'Integração', guideTab]
    ];
    const tabs = el('div', 'ws-tabs db-tabs');
    tabs.setAttribute('role', 'tablist');
    tabs.append(...defs.map(([key, label]) => {
      const b = el('button', '', label);
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(tab === key));
      if (tab === key) b.classList.add('active');
      b.addEventListener('click', () => { tab = key; paint(); });
      return b;
    }));
    const box = el('div', 'db-body');
    root.replaceChildren(header(), tabs, box);
    try {
      await defs.find((d) => d[0] === tab)[2](box);
    } catch (err) {
      box.append(el('p', 'err', err.message));
    }
  }

  api('/studio/assistant/status').then((s) => { ai = s; }).catch(() => {}).finally(paint);
}
