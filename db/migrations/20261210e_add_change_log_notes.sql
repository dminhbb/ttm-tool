-- Release notes of build 261210.0843 (REQ-20261210-01: viền Noel toàn app, check version AGENTS.md,
-- đổi menu icon, merge origin/uat). Written as a migration instead of a direct INSERT because on the
-- company PC DB_CONNECTION=local points at the shared UAT database (AGENTS.md § "Change log").
-- Idempotent-by-date: inserts nothing if 2026-12-10 already has rows for this build.
INSERT INTO change_log (version, change_date, detail)
SELECT v.version, v.change_date::date, v.detail
FROM (VALUES
  ('261210.0843', '2026-12-10', 'REQ-20261210-01: Viền sọc đỏ trắng Noel cho toàn ứng dụng — viền mép dưới màn hình trên mọi trang, tự bật từ 10/12/2026 tới hết 1/1/2027'),
  ('261210.0843', '2026-12-10', 'REQ-20261210-01: AGENTS.md thêm cơ chế check version trước khi code — kiểm tra git giữa local và GitLab, cảnh báo + khuyến nghị merge khi local lạc hậu để tránh xung đột/mất code'),
  ('261210.0843', '2026-12-10', 'REQ-20261210-01: Đổi menu icon left panel — Time to Market tool dùng icon circles-three, Project Management dùng icon book-open-text'),
  ('261210.0843', '2026-12-10', 'REQ-20261210-01: Merge origin/uat vào nhánh uat-minhnd7 (kéo tính năng Góc Pet Noel về nhánh phát triển)')
) AS v(version, change_date, detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log c WHERE c.change_date = DATE '2026-12-10' AND c.version = '261210.0843');
