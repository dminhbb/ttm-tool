-- Release notes của build 261211.1548 (REQ-20261211-03, QLDALÔ). Viết dạng migration để cả hai DB đều có
-- cùng dòng qua db:migrate (máy công ty DB_CONNECTION=local trỏ DB UAT dùng chung — AGENTS.md § "Change log").
-- Idempotent-by-date: không insert gì nếu 2026-12-11 đã có dòng cho build này.
INSERT INTO change_log (version, change_date, detail)
SELECT v.version, v.change_date::date, v.detail
FROM (VALUES
  ('261211.1548', '2026-12-11', 'REQ-20261211-03: QLDALÔ — nút float trắng + icon MessengerLogo xanh, đặt trên nút Tìm nhanh Epic không đè; tin xếp mới nhất ở dưới; giảm chờ gửi còn 5s, nút hiện WAIT (giữ icon) có progress đổ đầy rồi thành SEND; tin đã thu hồi bỏ nền, tin của mình nền xám, tin người khác có nền, đoạn chat tag mình viền đỏ, giờ phút hiển thị nhạt ngoài khung chat; chiều cao tối đa popup giới hạn 80% chiều cao khung nhìn')
) AS v(version, change_date, detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log c WHERE c.change_date = DATE '2026-12-11' AND c.version = '261211.1548');
