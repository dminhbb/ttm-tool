-- Back-fill the change_log table with the recent entries from daily_change_log.md so the
-- /change-log page is not empty on first deploy. Each INSERT is ONE change item ("mỗi đầu mục
-- thay đổi là 1 bullet"); the page groups rows by change_date. version = the build stamp of the
-- release that shipped each change (from version.json / the daily_change_log.md commit context).
-- This seed is idempotent-by-date: it only inserts rows for a change_date when that date has no
-- rows yet (a later, fuller write for the same date replaces the bullet set via the down file).

INSERT INTO change_log (version, change_date, detail)
SELECT '261203.1707', DATE '2026-12-03',
       detail
FROM (VALUES
  ('Left panel: hover menu icon đồng bộ — item thường + pinned nền đen, trigger popup (Time to Market tool, Game Center, Quản trị hệ thống, Cấu hình module TTM) nền accent xanh; bỏ item "Game 2" khỏi Game Center; pin "Quản lý User" + "Thống kê truy cập" trong Quản trị hệ thống.'),
  ('Bản tin trang chủ: hiển thị 3 bài viết mới nhất, mỗi bài 1 panel (card) — thay vì 1 bài full-page; endpoint mới /api/news-letter/latest.'),
  ('Quản trị Epic: dropdown Status đổi sang SearchableMultiSelect (như "Loại epic") với 6 pinned: To do, In PO, Design, In Progress, R4GOLIVE, Released.')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-12-03');

INSERT INTO change_log (version, change_date, detail)
SELECT '261202.2246', DATE '2026-12-02',
       detail
FROM (VALUES
  ('Ma trận phân quyền thành cây module accordion giống left menu (5 nhánh cấp 1, "Khác" chứa orphan); Góc Pet là item level 2 dưới Game Center.'),
  ('Hover menu icon = icon trắng / nền đen; bỏ gạch ngang thừa; "Hệ thống" → "Chức năng"; pinned submenu nền đậm hơn.'),
  ('Bấm logo về trang chủ /ttm-dashboard-2; default theme chuyển sang IAS; float button tìm nhanh Epic (kính lúp).'),
  ('Left panel gom menu theo module: "Bản tin", Time to Market tool, Project Management, Quản trị hệ thống; submenu mở bằng hover, sắp xếp A-Z + pinned; tiền tố module "TTM/ " vào page title.'),
  ('Góc Pet đợt 1-2 + popup ra mắt + chống gian lận đổi giờ (server time UTC+7).')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-12-02');

INSERT INTO change_log (version, change_date, detail)
SELECT '261201.1200', DATE '2026-12-01',
       detail
FROM (VALUES
  ('Thêm trường Epic_Extra_Day: import + scoring pass/fail + hiển thị (+N) ở mốc cuối stripe thực tế; bump SCORING_CODE_VERSION → scoring-39.'),
  ('Popup Thông tin Epic: title 2 dòng + ẩn toggle "Giao việc" khi chưa giao việc; sửa mapping baseline R4G mục tiêu.')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-12-01');

INSERT INTO change_log (version, change_date, detail)
SELECT '261130.1800', DATE '2026-11-30',
       detail
FROM (VALUES
  ('Sửa dữ liệu Phân loại Epic bị gán sai CT-Lv34/CT-Lv12 (migration dùng translate() lỗi đa byte) → script backfill locale-independent; bump scoring-38.'),
  ('Cột Epic màn Quản trị Epic thêm ngân sách TTM (TTM-CNTT/E2E: x/y ngày); xoá hoàn toàn giao diện "MB Theme".')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-11-30');

INSERT INTO change_log (version, change_date, detail)
SELECT '261127.1700', DATE '2026-11-27',
       detail
FROM (VALUES
  ('Dropdown dùng chung có tìm kiếm / A-Z / Pinned items (SearchableMultiSelect) cho "Loại Epic", "Đơn vị yêu cầu", "Nhận xét"; Báo cáo Epic start sớm: Project/PM/SM chọn nhiều.'),
  ('Sửa 4 lỗi Xuất dữ liệu Quản trị Epic (XLSX + PDF); sửa lỗi Import Smart export (tách phân loại, lệch schema, id tài khoản).'),
  ('Fix Docker build OCP dev (npm ci --ignore-scripts); sidebar line phụ "Project Management MB"; MB Theme mặc định mở nhưng thu gọn được.')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-11-27');
