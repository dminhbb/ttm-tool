-- Release notes of build 261210.1019 (REQ-20261210-02, Góc Pet: quà tặng riêng). Written as a migration instead of a direct INSERT
-- because on the company PC DB_CONNECTION=local points at the shared UAT database (AGENTS.md § "Change log").
-- Idempotent: inserts nothing if 2026-12-10 already has rows for this build.
INSERT INTO change_log (version, change_date, detail)
SELECT v.version, v.change_date::date, v.detail
FROM (VALUES
  ('261210.1019', '2026-12-10', 'REQ-20261210-02: Góc Pet: quà tặng riêng cho maiptp và linhtm10')
) AS v(version, change_date, detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log c WHERE c.change_date = DATE '2026-12-10' AND c.version = '261210.1019');
