-- Roll back the release notes inserted by 20261210b_add_change_log_notes_noel.sql.
DELETE FROM change_log WHERE change_date = DATE '2026-12-09' AND version = '261209.1730';
