-- Release note of REQ-20261203-12: redesign of the left navigation panel.
-- Safe to run again.
INSERT INTO change_log (version, change_date, detail)
SELECT '261203.2310', DATE '2026-12-03', 'REQ-20261203-12: Thiết kế lại menu trái (left panel)'
WHERE NOT EXISTS (
  SELECT 1 FROM change_log WHERE change_date = DATE '2026-12-03' AND detail LIKE 'REQ-20261203-12:%'
);
