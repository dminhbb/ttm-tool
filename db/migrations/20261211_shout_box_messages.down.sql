-- Rollback of 20261211_shout_box_messages.sql: removes the Shout box table and all its messages.
-- No other table is touched.
DROP TABLE IF EXISTS shout_box_messages;
