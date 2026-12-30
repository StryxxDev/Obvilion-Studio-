// Avisa quem segue o criador quando um jogo é publicado pela primeira vez ou ganha uma nova versão.
// Não repete o aviso do mesmo jogo para a mesma pessoa em 30 minutos (evita spam de publicações seguidas)
// e pula quem bloqueou o criador (ou foi bloqueado por ele).
async function notifyFollowers(db, { ownerId, gameId, version, kind, note }) {
  const { rowCount } = await db.query(
    `INSERT INTO notifications (user_id, kind, actor_id, game_id, version, note)
     SELECT f.follower_id, $3, $1, $2, $4, $5
       FROM user_follows f
      WHERE f.followed_id = $1
        AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE (b.blocker_id = f.follower_id AND b.blocked_id = $1) OR (b.blocker_id = $1 AND b.blocked_id = f.follower_id))
        AND NOT EXISTS (SELECT 1 FROM notifications n WHERE n.user_id = f.follower_id AND n.game_id = $2 AND n.kind = $3 AND n.created_at > now() - interval '30 minutes')`,
    [ownerId, gameId, kind, String(version || '').slice(0, 40), String(note || '').slice(0, 300)]
  );
  return rowCount;
}

module.exports = { notifyFollowers };
