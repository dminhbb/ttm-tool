-- Release notes của build 261212.1910 (REQ-20261212-03, MCP calculate_ttm_baseline). Viết dạng migration để cả hai DB đều có
-- cùng dòng qua db:migrate (AGENTS.md § "Change log"). Idempotent-by-date: không insert gì nếu 2026-12-12 đã có dòng cho build này.
INSERT INTO change_log (version, change_date, detail)
SELECT v.version, v.change_date::date, v.detail
FROM (VALUES
  ('261212.1910', '2026-12-12', 'REQ-20261212-03: MCP — thêm công cụ calculate_ttm_baseline: chatbot lấy baseline các khâu (DESIGN, DEV, TEST, Pentest & Change), ngày R4G và Golive dự kiến từ Loại yêu cầu, Requirement level, Start date (một hoặc nhiều bộ), cùng kết quả với màn TTM Calculator')
) AS v(version, change_date, detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log c WHERE c.change_date = DATE '2026-12-12' AND c.version = '261212.1910');
