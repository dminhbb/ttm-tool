-- Release note of REQ-20261203-11: duplicate row key on the Release Notes page.
-- Safe to run again.
INSERT INTO change_log (version, change_date, detail)
SELECT '261203.2209', DATE '2026-12-03', 'REQ-20261203-11: Sửa lỗi trùng key ở trang Release Notes'
WHERE NOT EXISTS (
  SELECT 1 FROM change_log WHERE change_date = DATE '2026-12-03' AND detail LIKE 'REQ-20261203-11:%'
);
