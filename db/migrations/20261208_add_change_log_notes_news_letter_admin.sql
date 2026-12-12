-- Release note of REQ-20261208: mở rộng quyền "Bản tin" cho ADMIN gửi/sửa/xóa bài.
-- Safe to run again.
INSERT INTO change_log (version, change_date, detail)
SELECT '261208.1534', DATE '2026-12-08', 'REQ-20261208: Mở rộng quyền "Bản tin": ADMIN được gửi/sửa/xóa bài'
WHERE NOT EXISTS (
  SELECT 1 FROM change_log WHERE change_date = DATE '2026-12-08' AND detail LIKE 'REQ-20261208:%'
);
