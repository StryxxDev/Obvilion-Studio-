// Colunas de nota média e quantidade de avaliações, reutilizadas nas listagens de jogos.
const COLUMNS = `COALESCE((SELECT ROUND(AVG(r.rating)::numeric, 1) FROM game_reviews r WHERE r.game_id = g.id), 0)::float AS rating_avg,
  (SELECT COUNT(*) FROM game_reviews r WHERE r.game_id = g.id)::int AS rating_count`;

module.exports = { COLUMNS };
