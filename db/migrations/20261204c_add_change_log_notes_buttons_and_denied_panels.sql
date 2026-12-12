-- Release notes of 04/12/2026 (see AGENTS.md "Change log"): written as a migration because the hosted
-- database may only be changed with the owner's approval. Safe to run again (idempotent by date+version+detail).
-- Build stamp 261204.1132 (version.json) — change-log search UI (design Button + Reset + highlight), footer separators, denied-import panel redesign.
INSERT INTO change_log (version, change_date, detail)
SELECT '261204.1132', DATE '2026-12-04', d
FROM unnest(ARRAY[
  'Change log: nút Tìm kiếm theo design-system + nút Reset + highlight từ khoá kết quả tìm kiếm',
  'Footer: ngăn cách Release Notes với version stamp và Total visit bằng " | "',
  'Từ chối import: bố trí lại panel (text rule + 2 panel cạnh nhau bằng chiều cao + danh sách) + phân trang chung kiểu Quản trị Epic',
  'Từ chối import: làm rõ text rule NOT_EPIC_TYPE — epic-key CTNB/YCPT đã tồn tại trong hệ thống vẫn được cập nhật dữ liệu'
]) AS d
WHERE NOT EXISTS (
  SELECT 1 FROM change_log WHERE change_date = DATE '2026-12-04' AND detail = d
);
