-- Release note of REQ-20261203-13: import of Epics re-typed to CTNB/YCPT.
-- Safe to run again.
INSERT INTO change_log (version, change_date, detail)
SELECT '261203.2346', DATE '2026-12-03', 'REQ-20261203-13: Import Epic đổi type CTNB/YCPT đúng quy tắc mới'
WHERE NOT EXISTS (
  SELECT 1 FROM change_log WHERE change_date = DATE '2026-12-03' AND detail LIKE 'REQ-20261203-13:%'
);
