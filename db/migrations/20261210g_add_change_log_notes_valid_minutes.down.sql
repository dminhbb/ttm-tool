-- Roll back the release notes inserted by 20261210g_add_change_log_notes_valid_minutes.sql.
DELETE FROM change_log WHERE change_date = DATE '2026-12-10' AND version = '261210.1047';
