-- Release notes of build 261210.1616 (REQ-20261210-06). Written as a migration
-- because on the company PC DB_CONNECTION=local points at the shared UAT database (AGENTS.md § "Change log").
-- Idempotent-by-date: inserts nothing if 2026-12-10 already has rows for this build.
INSERT INTO change_log (version, change_date, detail)
SELECT v.version, v.change_date::date, v.detail
FROM (VALUES
  ('261210.1616', '2026-12-10', 'REQ-20261210-06: Tab "Lịch sử cảnh báo" ở cuối danh sách tab của popup "Thông tin Epic" — popup này là nơi duy nhất hiện thông tin chi tiết 1 Epic (thay cho popup "Epic history" tách rời); icon cảnh báo của Epic mở thẳng tab này khi Epic có lịch sử cảnh báo'),
  ('261210.1616', '2026-12-10', 'REQ-20261210-06: Đổi tiêu đề màn Chuẩn hoá dữ liệu thành "TTM/ Sửa thông tin khai báo"'),
  ('261210.1616', '2026-12-10', 'REQ-20261210-06: TTM Dashboard 2 — đổi tên layer L04a của biểu đồ Phễu thành "Ready for Golive"'),
  ('261210.1616', '2026-12-10', 'REQ-20261210-06: Đổi tên cột Review thành Comment ở Quản trị Epic và Bảng danh sách Epic (Chuẩn hoá dữ liệu)'),
  ('261210.1616', '2026-12-10', 'REQ-20261210-06: Đổi tên menu left panel của màn Chuẩn hoá dữ liệu thành "Sửa thông tin khai báo"'),
  ('261210.1616', '2026-12-10', 'REQ-20261210-06: TTM Dashboard 2 — số đếm của layer L04a/L04b hiện trong layer khi đủ chỗ; tên dài vẫn đưa ra ngoài bằng mũi tên trỏ vào')
) AS v(version, change_date, detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log c WHERE c.change_date = DATE '2026-12-10' AND c.version = '261210.1616');
