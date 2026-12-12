-- Release notes của build 261211.1513 (REQ-20261211-02, QLDALÔ). Viết dạng migration để cả hai DB đều có
-- cùng dòng qua db:migrate (máy công ty DB_CONNECTION=local trỏ DB UAT dùng chung — AGENTS.md § "Change log").
-- Idempotent-by-date: không insert gì nếu 2026-12-11 đã có dòng cho build này.
INSERT INTO change_log (version, change_date, detail)
SELECT v.version, v.change_date::date, v.detail
FROM (VALUES
  ('261211.1513', '2026-12-11', 'REQ-20261211-02: QLDALÔ — nâng cấp Shout box: đổi tên "QLDALÔ" + icon /public/messenger-icon.png; giảm 20% cỡ + đưa 2 nút float (QLDALÔ & "Tìm nhanh Epic") gần nhau; popup rộng +20% cao +70%; tin hiển thị {username}:{content} inline (mình căn phải, khác căn trái, font nhỏ, bỏ border); thu hồi tin của mình trong 24h (~~Đã thu hồi~~); tag @username gạch dưới + mention_flag tự mở popup & scroll')
) AS v(version, change_date, detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log c WHERE c.change_date = DATE '2026-12-11' AND c.version = '261211.1513');
