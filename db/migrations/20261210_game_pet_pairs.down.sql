-- Rollback of 20261210_game_pet_pairs.sql: removes the Noel pairing table and its data. Pets that were born from a pair
-- stay in the owners' collections (they live in game_player_states). No other table is touched.
DROP TABLE IF EXISTS game_pet_pairs;
