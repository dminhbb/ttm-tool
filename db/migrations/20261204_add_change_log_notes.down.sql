-- Roll back the release notes inserted by 20261204_add_change_log_notes.sql.
DELETE FROM change_log WHERE change_date = DATE '2026-12-04' AND version = '261204.0803';
