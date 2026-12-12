-- Release notes of 04/12/2026 (see AGENTS.md "Change log"): written as a migration because the hosted
-- database may only be changed with the owner's approval. Safe to run again (idempotent by date+version+detail).
-- Build stamp 261204.1007 (version.json) — Game Center menu + change-log merge/search.
INSERT INTO change_log (version, change_date, detail)
SELECT '261204.1007', DATE '2026-12-04', d
FROM unnest(ARRAY[
  'Game Center: Góc Pet chuyển về menu nhóm Game Center (icon game)',
  'Change log: gộp cột Ngày theo ngày + phân trang kiểu Quản trị Epic + tìm kiếm toàn bộ nội dung'
]) AS d
WHERE NOT EXISTS (
  SELECT 1 FROM change_log WHERE change_date = DATE '2026-12-04' AND detail = d
);
