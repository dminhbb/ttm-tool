-- Release note of REQ-20261203-12 (follow-up): larger level-1 menu icons.
-- Safe to run again.
INSERT INTO change_log (version, change_date, detail)
SELECT '261203.2333', DATE '2026-12-03', 'REQ-20261203-12: Phóng to icon menu cấp 1'
WHERE NOT EXISTS (
  SELECT 1 FROM change_log WHERE change_date = DATE '2026-12-03' AND detail = 'REQ-20261203-12: Phóng to icon menu cấp 1'
);
