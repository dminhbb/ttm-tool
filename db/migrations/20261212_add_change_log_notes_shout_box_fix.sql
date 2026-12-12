-- Release notes của build 261212.1848 (REQ-20261212-01, sửa QLDALÔ). Viết dạng migration để cả hai DB đều có
-- cùng dòng qua db:migrate (máy công ty DB_CONNECTION=local trỏ DB UAT dùng chung — AGENTS.md § "Change log").
-- Idempotent-by-date: không insert gì nếu 2026-12-12 đã có dòng cho build này.
INSERT INTO change_log (version, change_date, detail)
SELECT v.version, v.change_date::date, v.detail
FROM (VALUES
  ('261212.1848', '2026-12-12', 'REQ-20261212-01: QLDALÔ — sửa lỗi khung chat chỉ hiện 50 tin cũ nhất (nay luôn hiện 50 tin mới nhất, tin mới nhất ở dưới)'),
  ('261212.1848', '2026-12-12', 'REQ-20261212-01: QLDALÔ — mỗi người chỉ có một đánh dấu tag, luôn ở đoạn chat tag mới nhất; popup tự mở, cuộn tới đoạn chat đó rồi tự xoá đánh dấu')
) AS v(version, change_date, detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log c WHERE c.change_date = DATE '2026-12-12' AND c.version = '261212.1848');
