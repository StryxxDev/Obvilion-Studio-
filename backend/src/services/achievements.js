const cfg = require('../config');

// Conquistas são calculadas a partir de dados que já existem; nada é gravado.
const DEFS = [
  { id: 'first-play', name: 'Primeira partida', description: 'Jogue qualquer jogo.', stat: 'plays', target: 1 },
  { id: 'regular', name: 'Jogador frequente', description: 'Complete 25 partidas.', stat: 'plays', target: 25 },
  { id: 'marathon', name: 'Maratonista', description: 'Complete 100 partidas.', stat: 'plays', target: 100 },
  { id: 'explorer', name: 'Explorador', description: 'Jogue 5 jogos diferentes.', stat: 'games', target: 5 },
  { id: 'collector', name: 'Colecionador', description: 'Favorite 5 jogos.', stat: 'favorites', target: 5 },
  { id: 'critic', name: 'Crítico', description: 'Avalie seu primeiro jogo.', stat: 'reviews', target: 1 },
  { id: 'competitor', name: 'Competidor', description: 'Entre no ranking de um jogo.', stat: 'scores', target: 1 },
  { id: 'podium', name: 'No pódio', description: 'Fique entre os 3 primeiros de um ranking.', stat: 'podiums', target: 1 },
  { id: 'creator', name: 'Criador', description: 'Publique seu primeiro jogo.', stat: 'published', target: 1 }
];

async function compute(pool, userId) {
  const { rows } = await pool.query(
    `SELECT
       (SELECT COALESCE(SUM(play_count), 0) FROM play_history WHERE user_id = $1)::int AS plays,
       (SELECT COUNT(*) FROM play_history WHERE user_id = $1)::int AS games,
       (SELECT COUNT(*) FROM favorites WHERE user_id = $1)::int AS favorites,
       (SELECT COUNT(*) FROM game_reviews WHERE user_id = $1)::int AS reviews,
       (SELECT COUNT(*) FROM leaderboard_scores WHERE user_id = $1 AND hidden = false)::int AS scores,
       (SELECT COUNT(*) FROM games WHERE owner_id = $1 AND status = 'published')::int AS published,
       (SELECT COALESCE(MAX(visit_count), 0) FROM games WHERE owner_id = $1 AND status = 'published')::int AS best_visits,
       (SELECT CASE WHEN verified THEN 1 ELSE 0 END FROM users WHERE id = $1)::int AS is_verified,
       (SELECT COUNT(*) FROM leaderboard_scores s
          LEFT JOIN game_leaderboards l ON l.game_id = s.game_id
         WHERE s.user_id = $1 AND s.hidden = false AND (
           SELECT COUNT(*) FROM leaderboard_scores o
            WHERE o.game_id = s.game_id AND o.hidden = false
              AND CASE WHEN COALESCE(l.sort_order, 'desc') = 'asc' THEN o.score < s.score ELSE o.score > s.score END
         ) < 3)::int AS podiums`,
    [userId]
  );
  const stats = rows[0];
  const verifiedDef = { id: 'verified', name: 'Conta verificada', description: `Faça um jogo seu chegar a ${cfg.verifyVisits.toLocaleString('pt-BR')} visitas.`, stat: 'best_visits', target: cfg.verifyVisits };
  return [...DEFS, verifiedDef].map((d) => {
    const progress = d.id === 'verified' && stats.is_verified ? d.target : Math.min(stats[d.stat], d.target);
    return { id: d.id, name: d.name, description: d.description, progress, target: d.target, unlocked: progress >= d.target };
  });
}

module.exports = { compute };
