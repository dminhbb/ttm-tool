-- Release note of REQ-20261203-10 (see AGENTS.md "Change log"): written as a migration because the hosted
-- database may only be changed with the owner's approval. Safe to run again.
INSERT INTO change_log (version, change_date, detail)
SELECT '261203.2046', DATE '2026-12-03', 'REQ-20261203-10: Siết quyền truy cập cơ sở dữ liệu Supabase'
WHERE NOT EXISTS (
  SELECT 1 FROM change_log WHERE change_date = DATE '2026-12-03' AND detail LIKE 'REQ-20261203-10:%'
);
