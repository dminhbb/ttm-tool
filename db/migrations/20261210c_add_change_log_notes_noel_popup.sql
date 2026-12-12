-- Release notes of build 261209.1800 (REQ-20261209-02, Góc Pet: popup thông báo cập nhật Noel). Written as a migration
-- instead of a direct INSERT because on the company PC DB_CONNECTION=local points at the shared UAT database
-- (AGENTS.md § "Change log"). Idempotent-by-date: inserts nothing if 2026-12-09 already has rows for this build.
INSERT INTO change_log (version, change_date, detail)
SELECT v.version, v.change_date::date, v.detail
FROM (VALUES
  ('261209.1800', '2026-12-09', 'REQ-20261209-02: Góc Pet: popup thông báo cập nhật Noel hiện một lần cho mỗi người đăng nhập từ 06:00 ngày 10/12/2026')
) AS v(version, change_date, detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log c WHERE c.change_date = DATE '2026-12-09' AND c.version = '261209.1800');
