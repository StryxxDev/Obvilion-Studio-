const cfg = require('../config');

// Missões da plataforma. Progresso é calculado a partir dos dados existentes;
// o resgate de coins fica gravado em user_missions.
const DEFS = [
  { id: 'play-1', name: 'Primeira partida', description: 'Jogue qualquer jogo uma vez.', stat: 'plays', target: 1, coins: 10 },
  { id: 'play-5', name: 'Em forma', description: 'Jogue 5 partidas no total.', stat: 'plays', target: 5, coins: 25 },
  { id: 'play-25', name: 'Jogador regular', description: 'Complete 25 partidas.', stat: 'plays', target: 25, coins: 80 },
  { id: 'games-3', name: 'Curioso', description: 'Jogue 3 jogos diferentes.', stat: 'games', target: 3, coins: 20 },
  { id: 'games-5', name: 'Explorador', description: 'Jogue 5 jogos diferentes.', stat: 'games', target: 5, coins: 40 },
  { id: 'fav-1', name: 'Primeiro favorito', description: 'Favorite 1 jogo.', stat: 'favorites', target: 1, coins: 10 },
  { id: 'fav-3', name: 'Colecionador', description: 'Favorite 3 jogos.', stat: 'favorites', target: 3, coins: 30 },
  { id: 'fav-5', name: 'Fã de carteirinha', description: 'Favorite 5 jogos.', stat: 'favorites', target: 5, coins: 50 },
  { id: 'review-1', name: 'Crítico', description: 'Avalie seu primeiro jogo.', stat: 'reviews', target: 1, coins: 15 },
  { id: 'score-1', name: 'Competidor', description: 'Entre no ranking de um jogo.', stat: 'scores', target: 1, coins: 20 },
  { id: 'publish-1', name: 'Criador', description: 'Publique seu primeiro jogo no Studio.', stat: 'published', target: 1, coins: 100 },
  { id: 'helper-1', name: 'Trabalho em equipe', description: 'Aceite ou convide 1 ajudante em um projeto.', stat: 'helpers', target: 1, coins: 40 }
];

// Missões diárias: renovam à meia-noite (fuso em config.missionsTz) e só contam partidas em jogos de outras
// pessoas (o filtro de dono e ajudantes é feito em POST /api/games/:slug/play, que é quem grava daily_plays).
const DAILY = [
  { id: 'daily-play-1', name: 'Jogada do dia', description: 'Jogue 1 partida em um jogo de outra pessoa.', stat: 'plays', target: 1, coins: 5 },
  { id: 'daily-play-3', name: 'Aquecimento', description: 'Jogue 3 partidas em jogos de outras pessoas.', stat: 'plays', target: 3, coins: 10 },
  { id: 'daily-games-2', name: 'Explorador do dia', description: 'Jogue 2 jogos diferentes de outras pessoas.', stat: 'games', target: 2, coins: 15 }
];

const TODAY = '(now() AT TIME ZONE $2::text)::date';

async function dailyStats(db, userId) {
  const { rows } = await db.query(
    `SELECT COALESCE(SUM(plays), 0)::int AS plays, COUNT(*)::int AS games
       FROM daily_plays WHERE user_id = $1 AND day = ${TODAY}`,
    [userId, cfg.missionsTz]
  );
  return rows[0];
}

async function listDaily(pool, userId) {
  const stats = await dailyStats(pool, userId);
  const { rows: claimedRows } = await pool.query(
    `SELECT mission_id FROM daily_mission_claims WHERE user_id = $1 AND day = ${TODAY}`,
    [userId, cfg.missionsTz]
  );
  const claimedSet = new Set(claimedRows.map((r) => r.mission_id));
  const reset = await pool.query("SELECT (((now() AT TIME ZONE $1::text)::date + 1)::timestamp AT TIME ZONE $1::text) AS resets_at", [cfg.missionsTz]);
  const missions = DAILY.map((d) => {
    const progress = Math.min(stats[d.stat] || 0, d.target);
    const completed = progress >= d.target;
    const claimed = claimedSet.has(d.id);
    return { id: d.id, name: d.name, description: d.description, progress, target: d.target, coins: d.coins, completed, claimed, claimable: completed && !claimed, daily: true };
  });
  return { missions, resets_at: reset.rows[0] ? reset.rows[0].resets_at : null };
}

async function claimDaily(pool, userId, def) {
  const stats = await dailyStats(pool, userId);
  if (Math.min(stats[def.stat] || 0, def.target) < def.target) {
    const err = new Error('Missão ainda não concluída.');
    err.status = 400;
    throw err;
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // A chave (usuário, missão, dia) garante um único resgate por dia, mesmo com requisições simultâneas.
    const marked = await client.query(
      `INSERT INTO daily_mission_claims (user_id, mission_id, day) VALUES ($1, $2, ${TODAY.replace('$2', '$3')})
       ON CONFLICT DO NOTHING`,
      [userId, def.id, cfg.missionsTz]
    );
    if (!marked.rowCount) {
      const err = new Error('Recompensa de hoje já resgatada.');
      err.status = 400;
      throw err;
    }
    const { rows } = await client.query('UPDATE users SET coins = coins + $2 WHERE id = $1 RETURNING coins', [userId, def.coins]);
    await client.query('COMMIT');
    return { coins: rows[0].coins, awarded: def.coins, mission_id: def.id };
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

async function statsFor(pool, userId) {
  const { rows } = await pool.query(
    `SELECT
       (SELECT COALESCE(SUM(play_count), 0) FROM play_history WHERE user_id = $1)::int AS plays,
       (SELECT COUNT(*) FROM play_history WHERE user_id = $1)::int AS games,
       (SELECT COUNT(*) FROM favorites WHERE user_id = $1)::int AS favorites,
       (SELECT COUNT(*) FROM game_reviews WHERE user_id = $1)::int AS reviews,
       (SELECT COUNT(*) FROM leaderboard_scores WHERE user_id = $1 AND hidden = false)::int AS scores,
       (SELECT COUNT(*) FROM games WHERE owner_id = $1 AND status = 'published')::int AS published,
       (SELECT COUNT(*) FROM game_helpers WHERE user_id = $1 OR invited_by = $1)::int AS helpers`,
    [userId]
  );
  return rows[0];
}

async function list(pool, userId) {
  const stats = await statsFor(pool, userId);
  const { rows: saved } = await pool.query(
    'SELECT mission_id, progress, completed_at, claimed_at FROM user_missions WHERE user_id = $1',
    [userId]
  );
  const byId = new Map(saved.map((r) => [r.mission_id, r]));
  return DEFS.map((d) => {
    const progress = Math.min(stats[d.stat] || 0, d.target);
    const row = byId.get(d.id);
    const completed = progress >= d.target;
    const claimed = !!(row && row.claimed_at);
    return {
      id: d.id,
      name: d.name,
      description: d.description,
      progress,
      target: d.target,
      coins: d.coins,
      completed,
      claimed,
      claimable: completed && !claimed
    };
  });
}

async function claim(pool, userId, missionId) {
  const daily = DAILY.find((d) => d.id === missionId);
  if (daily) return claimDaily(pool, userId, daily);
  const def = DEFS.find((d) => d.id === missionId);
  if (!def) {
    const err = new Error('Missão não encontrada.');
    err.status = 404;
    throw err;
  }
  const stats = await statsFor(pool, userId);
  const progress = Math.min(stats[def.stat] || 0, def.target);
  if (progress < def.target) {
    const err = new Error('Missão ainda não concluída.');
    err.status = 400;
    throw err;
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const existing = await client.query(
      'SELECT claimed_at FROM user_missions WHERE user_id = $1 AND mission_id = $2 FOR UPDATE',
      [userId, missionId]
    );
    if (existing.rows[0] && existing.rows[0].claimed_at) {
      const err = new Error('Recompensa já resgatada.');
      err.status = 400;
      throw err;
    }
    // Se duas requisições chegam juntas, só a que realmente gravou o resgate (rowCount = 1) paga as coins.
    const marked = await client.query(
      `INSERT INTO user_missions (user_id, mission_id, progress, completed_at, claimed_at)
       VALUES ($1, $2, $3, now(), now())
       ON CONFLICT (user_id, mission_id) DO UPDATE
         SET progress = EXCLUDED.progress,
             completed_at = COALESCE(user_missions.completed_at, now()),
             claimed_at = now()
       WHERE user_missions.claimed_at IS NULL`,
      [userId, missionId, progress]
    );
    if (!marked.rowCount) {
      const err = new Error('Recompensa já resgatada.');
      err.status = 400;
      throw err;
    }
    const { rows } = await client.query(
      'UPDATE users SET coins = coins + $2 WHERE id = $1 RETURNING coins',
      [userId, def.coins]
    );
    await client.query('COMMIT');
    return { coins: rows[0].coins, awarded: def.coins, mission_id: missionId };
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

module.exports = { DEFS, DAILY, list, listDaily, claim };
