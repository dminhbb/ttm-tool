-- Release notes of build 261209.1900 (REQ-20261209-03, Góc Pet: chỉnh luật quà Noel). Written as a migration instead of a
-- direct INSERT because on the company PC DB_CONNECTION=local points at the shared UAT database (AGENTS.md § "Change log").
-- Idempotent-by-date: inserts nothing if 2026-12-09 already has rows for this build.
INSERT INTO change_log (version, change_date, detail)
SELECT v.version, v.change_date::date, v.detail
FROM (VALUES
  ('261209.1900', '2026-12-09', 'REQ-20261209-03: Góc Pet Noel: tặng 1 lượt quay quà khi vào TTM lần đầu trong mùa Noel, sau đó cứ 2 ngày làm việc liên tiếp có thêm 1 lượt'),
  ('261209.1900', '2026-12-09', 'REQ-20261209-03: Góc Pet Noel: quay quà ra Chúc bạn may mắn lần sau (32%), mũ Noel (32%), khăn Noel (32%) hoặc xe tuần lộc (4%)')
) AS v(version, change_date, detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log c WHERE c.change_date = DATE '2026-12-09' AND c.version = '261209.1900');
