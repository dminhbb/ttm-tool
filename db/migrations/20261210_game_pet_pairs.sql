-- "Góc Pet" Noel pairing (REQ-20261209-01, brd/17-game-pet.md v0.7). NEW table only, no existing table is altered.
--
-- game_pet_pairs  one row per pairing between a pet of one player (requester) and a pet of another player (target).
--                 status 'pending' = request waiting for the target owner, 'active' = both agreed (the pair walks
--                 together and gives one baby every 30 days until one owner ends it), 'ended' = declined, cancelled,
--                 ended by an owner, expired after the event, or dropped by the system.
--                 Pets are identified by the ids kept in game_player_states.state (JSON), so they are plain text here.
--                 "A pet is in at most one open pair" is checked by the application under a global advisory lock
--                 (a pet can be the requester of one row and the target of another, which one index cannot see).
-- Run it with the application owner role; on Supabase the default privileges migration (20261209) keeps anon and
-- authenticated away from the new table.
CREATE TABLE IF NOT EXISTS game_pet_pairs (
  id                 BIGSERIAL PRIMARY KEY,
  status             VARCHAR(10) NOT NULL CHECK (status IN ('pending', 'active', 'ended')),
  requester_user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE DEFERRABLE INITIALLY IMMEDIATE,
  requester_pet_id   VARCHAR(80) NOT NULL,
  target_user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE DEFERRABLE INITIALLY IMMEDIATE,
  target_pet_id      VARCHAR(80) NOT NULL,
  requested_on       DATE NOT NULL,
  started_on         DATE,
  next_birth_on      DATE,
  births_count       INTEGER NOT NULL DEFAULT 0,
  ended_on           DATE,
  ended_by           VARCHAR(20),
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT game_pet_pairs_two_owners CHECK (requester_user_id <> target_user_id)
);
CREATE INDEX IF NOT EXISTS idx_game_pet_pairs_open ON game_pet_pairs (status) WHERE status <> 'ended';
CREATE INDEX IF NOT EXISTS idx_game_pet_pairs_requester ON game_pet_pairs (requester_user_id);
CREATE INDEX IF NOT EXISTS idx_game_pet_pairs_target ON game_pet_pairs (target_user_id);
