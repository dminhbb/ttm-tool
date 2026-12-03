-- Rollback of 20261207_game_pet.sql: removes the "Góc Pet" game tables and their data. No other table is touched.
DROP TABLE IF EXISTS game_rng_log;
DROP TABLE IF EXISTS game_feed_prefs;
DROP TABLE IF EXISTS game_feed;
DROP TABLE IF EXISTS game_player_states;
