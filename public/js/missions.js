// Missões do jogador (aba "Missões" da página Jogos). Usa helpers de common.js: el, api, toast, withIcon.
async function renderMissions() {
  const box = el('div', 'missions-view');
  const head = el('div', 'sx-welcome');
  const coinsEl = el('strong', 'coins-badge', '…');
  head.append(
    el('h2', '', 'Missões'),
    el('p', 'muted', 'Complete missões para ganhar coins. O progresso usa suas partidas, favoritos, avaliações e publicações.')
  );
  const coinRow = el('div', 'coins-row');
  coinRow.append(el('span', '', 'Seus coins: '), coinsEl);
  head.append(coinRow);
  box.append(head);

  const dailyHead = el('div', 'sx-welcome');
  const dailyNote = el('p', 'muted small', '');
  dailyHead.append(el('h3', '', 'Missões diárias'), dailyNote);
  const dailyList = el('div', 'missions-list');
  const onceHead = el('div', 'sx-welcome');
  onceHead.append(el('h3', '', 'Missões únicas'));
  const list = el('div', 'missions-list');
  box.append(dailyHead, dailyList, onceHead, list);

  const card = (m, paint) => {
    const c = el('div', 'mission-card' + (m.claimed ? ' claimed' : m.claimable ? ' claimable' : m.completed ? ' done' : ''));
    const top = el('div', 'mission-top');
    top.append(el('strong', '', m.name), el('span', 'mission-coins', '+' + m.coins + ' coins'));
    const bar = el('div', 'mission-bar');
    const fill = el('div', 'mission-fill');
    fill.style.width = Math.round((m.progress / m.target) * 100) + '%';
    bar.append(fill);
    c.append(top, el('p', 'muted small', m.description), bar, el('small', 'muted', m.progress + ' / ' + m.target));
    if (m.claimable) {
      const btn = withIcon('sparkles', 'Resgatar', 'btn small');
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        try {
          const r = await api(`/me/missions/${m.id}/claim`, { method: 'POST' });
          toast('+' + r.awarded + ' coins!');
          paint();
        } catch (ex) {
          toast(ex.message);
          btn.disabled = false;
        }
      });
      c.append(btn);
    } else if (m.claimed) {
      c.append(el('span', 'tag st-published', m.daily ? 'Resgatado hoje' : 'Resgatado'));
    }
    return c;
  };

  async function paint() {
    try {
      const data = await api('/me/missions');
      coinsEl.textContent = String(data.coins);
      const daily = data.daily || [];
      dailyHead.hidden = dailyList.hidden = onceHead.hidden = !daily.length;
      const when = data.daily_resets_at ? new Date(data.daily_resets_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
      dailyNote.textContent = 'Só contam partidas em jogos de outras pessoas: jogar o seu próprio jogo (ou um projeto em que você é ajudante) não conta.' + (when ? ` Renovam todo dia às ${when}.` : '');
      dailyList.replaceChildren(...daily.map((m) => card(m, paint)));
      list.replaceChildren(...data.missions.map((m) => card(m, paint)));
    } catch (ex) {
      if (ex.status === 401) {
        // Sem login não há progresso para mostrar.
        const a = el('a', 'btn small', 'Entrar para ver minhas missões');
        a.href = '/login?next=' + encodeURIComponent('/jogos#missoes');
        const msg = el('div', 'sx-welcome');
        msg.append(el('h3', '', 'Entre na sua conta'), el('p', 'muted', 'As missões e os coins ficam salvos na sua conta.'), a);
        box.replaceChildren(msg);
      } else {
        list.replaceChildren(el('p', 'err', ex.message));
      }
    }
  }
  await paint();
  return box;
}

