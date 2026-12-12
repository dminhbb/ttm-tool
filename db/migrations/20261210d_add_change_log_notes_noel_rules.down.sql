-- Roll back the release notes inserted by 20261210d_add_change_log_notes_noel_rules.sql.
DELETE FROM change_log WHERE change_date = DATE '2026-12-09' AND version = '261209.1900';
