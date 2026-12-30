-- Schema do OBVILION Studio (Postgres / Supabase)
-- 27 tabelas usadas pelo backend Express.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------- Usuários ----------
CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  username text NOT NULL UNIQUE,
  password_hash text,
  role text NOT NULL DEFAULT 'user',
  avatar_url text,
  email_verified boolean NOT NULL DEFAULT false,
  discord_id text UNIQUE,
  coins integer NOT NULL DEFAULT 0,
  verified boolean NOT NULL DEFAULT false,
  verified_at timestamptz,
  verified_locked boolean NOT NULL DEFAULT false,
  verified_game_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------- Categorias ----------
CREATE TABLE IF NOT EXISTS categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE
);

-- ---------- Jogos ----------
CREATE TABLE IF NOT EXISTS games (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  category_id uuid,
  cover_url text,
  banner_url text,
  featured boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'unpublished',
  play_count integer NOT NULL DEFAULT 0,
  visit_count integer NOT NULL DEFAULT 0,
  current_version_id uuid,
  published_at timestamptz,
  suspended_reason text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ---------- Versões de jogo ----------
CREATE TABLE IF NOT EXISTS game_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id uuid NOT NULL,
  version text NOT NULL,
  entry_file text,
  changelog text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'draft',
  created_by uuid NOT NULL,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (game_id, version)
);

-- ---------- Arquivos de jogo ----------
CREATE TABLE IF NOT EXISTS game_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version_id uuid NOT NULL,
  path text NOT NULL,
  size bigint NOT NULL DEFAULT 0,
  content_type text,
  sha256 text,
  UNIQUE (version_id, path)
);

-- ---------- Favoritos ----------
CREATE TABLE IF NOT EXISTS favorites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  game_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, game_id)
);

-- ---------- Histórico de partidas ----------
CREATE TABLE IF NOT EXISTS play_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  game_id uuid NOT NULL,
  play_count integer NOT NULL DEFAULT 0,
  last_played_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, game_id)
);

-- ---------- Estatísticas diárias ----------
CREATE TABLE IF NOT EXISTS game_daily_stats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id uuid NOT NULL,
  day date NOT NULL,
  plays integer NOT NULL DEFAULT 0,
  visits integer NOT NULL DEFAULT 0,
  UNIQUE (game_id, day)
);

-- ---------- Presença (jogando agora) ----------
CREATE TABLE IF NOT EXISTS game_presence (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id uuid NOT NULL,
  visitor text NOT NULL,
  last_seen timestamptz NOT NULL DEFAULT now(),
  UNIQUE (game_id, visitor)
);

-- ---------- Ajudantes de projeto ----------
CREATE TABLE IF NOT EXISTS game_helpers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id uuid NOT NULL,
  user_id uuid NOT NULL,
  role text NOT NULL DEFAULT 'helper',
  invited_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (game_id, user_id)
);

-- ---------- Pedidos de ajudante ----------
CREATE TABLE IF NOT EXISTS helper_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id uuid NOT NULL,
  from_user_id uuid NOT NULL,
  to_user_id uuid NOT NULL,
  direction text NOT NULL DEFAULT 'invite',
  message text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);

-- ---------- Avaliações ----------
CREATE TABLE IF NOT EXISTS game_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id uuid NOT NULL,
  user_id uuid NOT NULL,
  rating integer NOT NULL,
  body text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (game_id, user_id)
);

-- ---------- Votos "útil" em avaliação ----------
CREATE TABLE IF NOT EXISTS review_votes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id uuid NOT NULL,
  review_user_id uuid NOT NULL,
  voter_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (game_id, review_user_id, voter_id)
);

-- ---------- Denúncias ----------
CREATE TABLE IF NOT EXISTS game_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id uuid NOT NULL,
  user_id uuid NOT NULL,
  reason text NOT NULL,
  details text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'open',
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_by uuid,
  resolved_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS game_reports_open_unique
  ON game_reports (game_id, user_id) WHERE status = 'open';

-- ---------- Configuração de ranking ----------
CREATE TABLE IF NOT EXISTS game_leaderboards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id uuid NOT NULL UNIQUE,
  name text NOT NULL DEFAULT 'Ranking',
  sort_order text NOT NULL DEFAULT 'desc',
  min_score double precision,
  max_score double precision,
  min_seconds integer NOT NULL DEFAULT 0,
  max_per_minute integer NOT NULL DEFAULT 6,
  enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ---------- Pontuações do ranking ----------
CREATE TABLE IF NOT EXISTS leaderboard_scores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id uuid NOT NULL,
  user_id uuid NOT NULL,
  score double precision NOT NULL,
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  submissions integer NOT NULL DEFAULT 0,
  hidden boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (game_id, user_id)
);

-- ---------- Salvamentos de jogo ----------
CREATE TABLE IF NOT EXISTS game_saves (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id uuid NOT NULL,
  user_id uuid NOT NULL,
  key text NOT NULL,
  value jsonb NOT NULL,
  size integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (game_id, user_id, key)
);

-- ---------- Conversas (DM) ----------
CREATE TABLE IF NOT EXISTS conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL DEFAULT 'direct',
  name text,
  direct_key text UNIQUE,
  created_by uuid NOT NULL,
  last_message_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------- Membros de conversa ----------
CREATE TABLE IF NOT EXISTS conversation_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL,
  user_id uuid NOT NULL,
  role text NOT NULL DEFAULT 'member',
  muted boolean NOT NULL DEFAULT false,
  last_read_id bigint NOT NULL DEFAULT 0,
  visible_from_id bigint NOT NULL DEFAULT 0,
  hidden boolean NOT NULL DEFAULT false,
  joined_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (conversation_id, user_id)
);

-- ---------- Mensagens (id numérico grande) ----------
CREATE TABLE IF NOT EXISTS messages (
  id bigserial PRIMARY KEY,
  conversation_id uuid NOT NULL,
  sender_id uuid,
  kind text NOT NULL DEFAULT 'text',
  body text NOT NULL DEFAULT '',
  reply_to_id bigint,
  game_id uuid,
  deleted_at timestamptz,
  edited_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------- Reações a mensagens ----------
CREATE TABLE IF NOT EXISTS message_reactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id bigint NOT NULL,
  user_id uuid NOT NULL,
  emoji text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (message_id, user_id)
);

-- ---------- Bloqueios ----------
CREATE TABLE IF NOT EXISTS user_blocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  blocker_id uuid NOT NULL,
  blocked_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (blocker_id, blocked_id)
);

-- ---------- Seguidores ----------
CREATE TABLE IF NOT EXISTS user_follows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  follower_id uuid NOT NULL,
  followed_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (follower_id, followed_id)
);

-- ---------- Notificações ----------
CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  kind text NOT NULL,
  actor_id uuid NOT NULL,
  game_id uuid NOT NULL,
  version text,
  note text,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------- Log de auditoria ----------
CREATE TABLE IF NOT EXISTS audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  action text NOT NULL,
  target_type text NOT NULL,
  target_id text NOT NULL,
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------- Missões (persistentes) ----------
CREATE TABLE IF NOT EXISTS user_missions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  mission_id text NOT NULL,
  progress integer NOT NULL DEFAULT 0,
  completed_at timestamptz,
  claimed_at timestamptz,
  UNIQUE (user_id, mission_id)
);

-- ---------- Resgates de missão diária ----------
CREATE TABLE IF NOT EXISTS daily_mission_claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  mission_id text NOT NULL,
  day date NOT NULL,
  UNIQUE (user_id, mission_id, day)
);

-- ---------- Partidas diárias (para missões) ----------
CREATE TABLE IF NOT EXISTS daily_plays (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  game_id uuid NOT NULL,
  day date NOT NULL,
  plays integer NOT NULL DEFAULT 0,
  last_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, game_id, day)
);

-- ---------- Uso do assistente de IA ----------
CREATE TABLE IF NOT EXISTS ai_usage (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  day date NOT NULL,
  count integer NOT NULL DEFAULT 0,
  UNIQUE (user_id, day)
);

-- ---------- Restrições de chave estrangeira ----------
ALTER TABLE users ADD CONSTRAINT users_verified_game_fk FOREIGN KEY (verified_game_id) REFERENCES games(id) ON DELETE SET NULL;

ALTER TABLE games ADD CONSTRAINT games_owner_fk FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE games ADD CONSTRAINT games_category_fk FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL;
ALTER TABLE games ADD CONSTRAINT games_current_version_fk FOREIGN KEY (current_version_id) REFERENCES game_versions(id) ON DELETE SET NULL;

ALTER TABLE game_versions ADD CONSTRAINT game_versions_game_fk FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE;
ALTER TABLE game_versions ADD CONSTRAINT game_versions_created_by_fk FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE game_files ADD CONSTRAINT game_files_version_fk FOREIGN KEY (version_id) REFERENCES game_versions(id) ON DELETE CASCADE;

ALTER TABLE favorites ADD CONSTRAINT favorites_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE favorites ADD CONSTRAINT favorites_game_fk FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE;

ALTER TABLE play_history ADD CONSTRAINT play_history_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE play_history ADD CONSTRAINT play_history_game_fk FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE;

ALTER TABLE game_daily_stats ADD CONSTRAINT game_daily_stats_game_fk FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE;
ALTER TABLE game_presence ADD CONSTRAINT game_presence_game_fk FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE;
ALTER TABLE game_helpers ADD CONSTRAINT game_helpers_game_fk FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE;
ALTER TABLE game_helpers ADD CONSTRAINT game_helpers_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE game_helpers ADD CONSTRAINT game_helpers_invited_by_fk FOREIGN KEY (invited_by) REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE helper_requests ADD CONSTRAINT helper_requests_game_fk FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE;
ALTER TABLE helper_requests ADD CONSTRAINT helper_requests_from_fk FOREIGN KEY (from_user_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE helper_requests ADD CONSTRAINT helper_requests_to_fk FOREIGN KEY (to_user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE game_reviews ADD CONSTRAINT game_reviews_game_fk FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE;
ALTER TABLE game_reviews ADD CONSTRAINT game_reviews_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE review_votes ADD CONSTRAINT review_votes_game_fk FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE;
ALTER TABLE review_votes ADD CONSTRAINT review_votes_review_user_fk FOREIGN KEY (review_user_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE review_votes ADD CONSTRAINT review_votes_voter_fk FOREIGN KEY (voter_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE game_reports ADD CONSTRAINT game_reports_game_fk FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE;
ALTER TABLE game_reports ADD CONSTRAINT game_reports_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE game_reports ADD CONSTRAINT game_reports_resolved_by_fk FOREIGN KEY (resolved_by) REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE game_leaderboards ADD CONSTRAINT game_leaderboards_game_fk FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE;

ALTER TABLE leaderboard_scores ADD CONSTRAINT leaderboard_scores_game_fk FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE;
ALTER TABLE leaderboard_scores ADD CONSTRAINT leaderboard_scores_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE game_saves ADD CONSTRAINT game_saves_game_fk FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE;
ALTER TABLE game_saves ADD CONSTRAINT game_saves_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE conversations ADD CONSTRAINT conversations_created_by_fk FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE conversation_members ADD CONSTRAINT conversation_members_conversation_fk FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE;
ALTER TABLE conversation_members ADD CONSTRAINT conversation_members_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE messages ADD CONSTRAINT messages_conversation_fk FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE;
ALTER TABLE messages ADD CONSTRAINT messages_sender_fk FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE messages ADD CONSTRAINT messages_reply_fk FOREIGN KEY (reply_to_id) REFERENCES messages(id) ON DELETE CASCADE;
ALTER TABLE messages ADD CONSTRAINT messages_game_fk FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE SET NULL;

ALTER TABLE message_reactions ADD CONSTRAINT message_reactions_message_fk FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE;
ALTER TABLE message_reactions ADD CONSTRAINT message_reactions_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE user_blocks ADD CONSTRAINT user_blocks_blocker_fk FOREIGN KEY (blocker_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE user_blocks ADD CONSTRAINT user_blocks_blocked_fk FOREIGN KEY (blocked_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE user_follows ADD CONSTRAINT user_follows_follower_fk FOREIGN KEY (follower_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE user_follows ADD CONSTRAINT user_follows_followed_fk FOREIGN KEY (followed_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE notifications ADD CONSTRAINT notifications_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE notifications ADD CONSTRAINT notifications_actor_fk FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE notifications ADD CONSTRAINT notifications_game_fk FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE;

ALTER TABLE audit_logs ADD CONSTRAINT audit_logs_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE user_missions ADD CONSTRAINT user_missions_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE daily_mission_claims ADD CONSTRAINT daily_mission_claims_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE daily_plays ADD CONSTRAINT daily_plays_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE daily_plays ADD CONSTRAINT daily_plays_game_fk FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE;
ALTER TABLE ai_usage ADD CONSTRAINT ai_usage_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

-- ---------- Indexes de busca ----------
CREATE INDEX IF NOT EXISTS games_status_idx ON games (status);
CREATE INDEX IF NOT EXISTS games_owner_idx ON games (owner_id);
CREATE INDEX IF NOT EXISTS games_category_idx ON games (category_id);
CREATE INDEX IF NOT EXISTS game_versions_game_idx ON game_versions (game_id);
CREATE INDEX IF NOT EXISTS game_files_version_idx ON game_files (version_id);
CREATE INDEX IF NOT EXISTS favorites_user_idx ON favorites (user_id);
CREATE INDEX IF NOT EXISTS play_history_user_idx ON play_history (user_id);
CREATE INDEX IF NOT EXISTS game_daily_stats_game_idx ON game_daily_stats (game_id, day);
CREATE INDEX IF NOT EXISTS game_presence_game_idx ON game_presence (game_id);
CREATE INDEX IF NOT EXISTS game_helpers_game_idx ON game_helpers (game_id);
CREATE INDEX IF NOT EXISTS helper_requests_to_idx ON helper_requests (to_user_id, status);
CREATE INDEX IF NOT EXISTS game_reviews_game_idx ON game_reviews (game_id);
CREATE INDEX IF NOT EXISTS game_reports_status_idx ON game_reports (status);
CREATE INDEX IF NOT EXISTS leaderboard_scores_game_idx ON leaderboard_scores (game_id, hidden);
CREATE INDEX IF NOT EXISTS game_saves_game_idx ON game_saves (game_id);
CREATE INDEX IF NOT EXISTS conversations_direct_key_idx ON conversations (direct_key);
CREATE INDEX IF NOT EXISTS conversation_members_user_idx ON conversation_members (user_id);
CREATE INDEX IF NOT EXISTS messages_conversation_idx ON messages (conversation_id, id);
CREATE INDEX IF NOT EXISTS message_reactions_message_idx ON message_reactions (message_id);
CREATE INDEX IF NOT EXISTS user_blocks_blocker_idx ON user_blocks (blocker_id);
CREATE INDEX IF NOT EXISTS user_follows_followed_idx ON user_follows (followed_id);
CREATE INDEX IF NOT EXISTS notifications_user_idx ON notifications (user_id, read_at);
CREATE INDEX IF NOT EXISTS audit_logs_target_idx ON audit_logs (target_type, target_id);
