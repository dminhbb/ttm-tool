-- Release notes of build 261204.0803 (REQ-20261203-10, Góc Pet: luật mới). Written as a migration instead of a direct
-- INSERT because on the company PC DB_CONNECTION=local points at the shared UAT database (AGENTS.md § "Change log").
-- Idempotent-by-date: inserts nothing if 2026-12-04 already has rows for this build.
INSERT INTO change_log (version, change_date, detail)
SELECT v.version, v.change_date::date, v.detail
FROM (VALUES
  ('261204.0803', '2026-12-04', 'REQ-20261203-10: Góc Pet: trứng nở sau 3 ngày hợp lệ liên tiếp (trước là 5)'),
  ('261204.0803', '2026-12-04', 'REQ-20261203-10: Góc Pet: lên Lv2/3/4/5 cần 3/5/7/9 ngày được cho ăn liên tiếp; lỡ 1 ngày thì chuỗi về 0, level giữ nguyên'),
  ('261204.0803', '2026-12-04', 'REQ-20261203-10: Góc Pet: đóng băng pet từ Lv3 để ấp trứng mới, mỗi lúc nuôi 1 pet, bộ sưu tập tối đa 5 pet; pet Lv5 không cần ăn'),
  ('261204.0803', '2026-12-04', 'REQ-20261203-10: Góc Pet: Bảng tin công khai tin lên mọi level')
) AS v(version, change_date, detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log c WHERE c.change_date = DATE '2026-12-04' AND c.version = '261204.0803');
