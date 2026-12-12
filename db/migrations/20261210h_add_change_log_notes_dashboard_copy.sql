-- Release notes of build 261210.1416 (REQ-20261210-04, REQ-20261210-05). Written as a migration
-- because on the company PC DB_CONNECTION=local points at the shared UAT database (AGENTS.md § "Change log").
-- Idempotent-by-date: inserts nothing if 2026-12-10 already has rows for this build.
INSERT INTO change_log (version, change_date, detail)
SELECT v.version, v.change_date::date, v.detail
FROM (VALUES
  ('261210.1416', '2026-12-10', 'REQ-20261210-04: TTM Dashboard 2 "Của tôi" tính chỉ số theo "Quyền xem" cho user không phải PM/SM dự án nào — funnel và chart giờ hiển thị số liệu theo các Dự án và Epic lẻ user được gán quyền xem; user là PM/SM từ 1 dự án trở lên giữ nguyên (chỉ Epic thật); không thay đổi đánh giá/xếp loại user'),
  ('261210.1416', '2026-12-10', 'REQ-20261210-05: Cấp lại mật khẩu ở Quản trị user — sau khi tạo mật khẩu ngẫu nhiên mới tự động copy vào clipboard và hiện thông báo "Đã copy mật khẩu mới vào clipboard", áp dụng cả popup edit user lẫn popup Cấp lại mật khẩu từ tab Yêu cầu cấp lại mật khẩu')
) AS v(version, change_date, detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log c WHERE c.change_date = DATE '2026-12-10' AND c.version = '261210.1416');
