-- Rollback the change_log table (and its index) added by 20261203_create_change_log.sql.
DROP TABLE IF EXISTS change_log;
