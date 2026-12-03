-- "Góc Pet" game (REQ-20261201-01, brd/17-game-pet.md). NEW tables only, no existing table is altered.
-- Applied to the PMS Postgres server with the owner's approval on 2026-12-02 (npm run db:migrate:local).
--
-- game_player_states  one row per player: the whole game state as JSON (egg, pets, memorial, daily active
--                     minutes of the last 60 days, login streak, buffs). Read/written only by src/modules/game.
--                     Privacy (BRD BR-09): minutes are never exposed to admin screens or reports.
-- game_feed           public feed (hatch, legendary level) + private notices that only the actor may read.
-- game_feed_prefs     per-user feed settings (muted types, hidden users, last seen entry).
-- game_rng_log        every hatch roll with the odds used (BR-08 audit). Admin only.

CREATE TABLE IF NOT EXISTS game_player_states (
  user_id            INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE DEFERRABLE INITIALLY IMMEDIATE,
  state              JSONB NOT NULL,
  last_heartbeat_at  TIMESTAMPTZ,
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS game_feed (
  id             BIGSERIAL PRIMARY KEY,
  actor_user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE DEFERRABLE INITIALLY IMMEDIATE,
  type           VARCHAR(40) NOT NULL,
  visibility     VARCHAR(10) NOT NULL CHECK (visibility IN ('public', 'private')),
  event_date     DATE NOT NULL,
  payload        JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_game_feed_event_date ON game_feed (event_date DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_game_feed_actor ON game_feed (actor_user_id);

CREATE TABLE IF NOT EXISTS game_feed_prefs (
  user_id     INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE DEFERRABLE INITIALLY IMMEDIATE,
  prefs       JSONB NOT NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS game_rng_log (
  id            BIGSERIAL PRIMARY KEY,
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE DEFERRABLE INITIALLY IMMEDIATE,
  event         VARCHAR(20) NOT NULL DEFAULT 'hatch',
  event_date    DATE NOT NULL,
  odds          JSONB NOT NULL,
  roll          DOUBLE PRECISION NOT NULL,
  variant_roll  DOUBLE PRECISION NOT NULL,
  result        VARCHAR(80) NOT NULL,
  clover        BOOLEAN NOT NULL DEFAULT false,
  forced        BOOLEAN NOT NULL DEFAULT false,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_game_rng_log_user ON game_rng_log (user_id, created_at DESC);
