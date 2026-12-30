const cfg = require('../config');

// Chamado a cada visita contada: se o jogo chegou ao mínimo, o dono ganha o selo (uma única vez).
// Quem teve o selo removido pela moderação (verified_locked) não ganha de novo sozinho.
async function grantIfEligible(db, ownerId, gameId, visits) {
  if (visits < cfg.verifyVisits) return false;
  const { rowCount } = await db.query(
    `UPDATE users SET verified = true, verified_at = now(), verified_game_id = $2
      WHERE id = $1 AND verified = false AND verified_locked = false`,
    [ownerId, gameId]
  );
  if (!rowCount) return false;
  await db.query(
    "INSERT INTO audit_logs (user_id, action, target_type, target_id, meta) VALUES ($1,'user.verified','user',$2,$3)",
    [ownerId, String(ownerId), { game_id: gameId, visits, auto: true }]
  );
  return true;
}

module.exports = { grantIfEligible };
