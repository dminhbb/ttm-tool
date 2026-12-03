-- Back-fill the change_log table with the historical entries from daily_change_log.md and its
-- archives (archive-2026-09.md, archive-2026-10.md) so the /change-log page shows the full
-- product history, not just the recent days. Each INSERT is ONE change item ("mỗi đầu mục thay
-- đổi là 1 bullet"); the page groups rows by (change_date, version). version here is a
-- placeholder build stamp of the form yymmdd.1200 (the actual historical build stamps of these
-- old dates are not tracked in version.json), one per change_date. The down file deletes the
-- rows by date.

INSERT INTO change_log (version, change_date, detail)
SELECT '260922.1200', DATE '2026-09-22', detail
FROM (VALUES
  ('Dashboard 2 (beta)'),
  ('Sửa lỗi import file CSV'),
  ('Update rule Sai lệch dữ liệu')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-09-22');

INSERT INTO change_log (version, change_date, detail)
SELECT '260923.1200', DATE '2026-09-23', detail
FROM (VALUES
  ('Dashboard 2 (beta)'),
  ('Pink theme'),
  ('Fix Dashboard 2'),
  ('Đơn vị yêu cầu (Requesting Unit)'),
  ('Rule TTM-CNTT-QA')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-09-23');

INSERT INTO change_log (version, change_date, detail)
SELECT '260924.1200', DATE '2026-09-24', detail
FROM (VALUES
  ('Thu hẹp rule "Chờ golive" + thêm 2 widget Dashboard New + sort bảng ma trận Dashboard 2 + format % 1 số thập phân'),
  ('Đổi rule TTM-E2E sang tính tới R4G Date (thay vì Due Date) + rule "Trục Release" mới'),
  ('Thiết lập `daily_change_log.md`'),
  ('Sửa lỗi phát hiện ở Dashboard 2 / TTM-CNTT-QA sau khi pull code mới')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-09-24');

INSERT INTO change_log (version, change_date, detail)
SELECT '260925.1200', DATE '2026-09-25', detail
FROM (VALUES
  ('Sửa lỗi `invalid input syntax for type json` khi import file "Export theo lớp dữ liệu"'),
  ('Dọn sạch 16 lỗi `eslint` có sẵn trong `src`'),
  ('Thêm filter PM/SM + Đơn vị yêu cầu ở Dashboard 2, sửa `Tooltip` dùng chung để không bị che/tràn màn hình'),
  ('Chuyển 4 widget TTM/QA-Index (QLDA/PM) lên header dùng chung của AppShell + thêm tooltip'),
  ('Tách TTM-Index/QA-Index thành 2 loại "(QLDA)" (toàn công ty) và "(PM)" (theo phân quyền) + cache "(QLDA)" sau mỗi import')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-09-25');

INSERT INTO change_log (version, change_date, detail)
SELECT '260926.1200', DATE '2026-09-26', detail
FROM (VALUES
  ('Tinh chỉnh giao diện Visit Counter Panel ([`src/components/settings/VisitCounterPanel.tsx`](file:///d:/git/ttm-tool/src/components/settings/VisitCounterPanel.tsx))'),
  ('Triển khai tính năng Visit Counter (Bộ đếm truy cập ứng dụng & màn hình)'),
  ('CSDL & Migrations'),
  ('Dịch vụ Backend & Tích hợp Authentication'),
  ('API Routes'),
  ('Tracking tự động tại Client'),
  ('Giao diện Page Footer chung (`SystemStatusFooter`)'),
  ('Panel "Thống kê truy cập (Visit counter)" trong Cấu hình ứng dụng'),
  ('Tài liệu sản phẩm & Markdown'),
  ('Ngừng dùng Aiven'),
  ('Tự tạo cache 1 lần/ngày + panel "Theo dõi cache dữ liệu"'),
  ('TTM Dashboard (`/dashboard-new`) đọc từ `epic_alert_row_cache` thay vì tính lại trực tiếp'),
  ('Tăng tốc load Quản trị Epic (`/epic-alerts-15`)'),
  ('Nâng cấp Quản trị Epic, TTM Dashboard & Tài liệu sản phẩm'),
  ('Mặc định lọc loại bỏ `Cancelled` trên Quản trị Epic (`/epic-alerts-15`)'),
  ('Mặc định mở rộng (expanded) Section ''Theo Phân loại Epic'' trên TTM Dashboard'),
  ('Thiết lập mặc định vào TTM Dashboard sau khi đăng nhập'),
  ('Bổ sung tab "Chờ golive" và thiết kế Switch Pills cho Danh sách Epic trong PM/SM View'),
  ('Cập nhật tài liệu sản phẩm và các markdown liên quan'),
  ('Loại bỏ các Epic có trạng thái `Cancelled` khỏi mọi tính toán trên màn hình TTM Dashboard (Lead view & PM/SM view)'),
  ('Ẩn menu item "Dashboard" trên menu bên trái (Left Sidebar)'),
  ('Nâng cấp TTM Dashboard: Cải tiến PM/SM View toàn diện và bổ sung 2 Widget TTM-Index/QA-Index (QLDA) trên Header'),
  ('Widget TTM-Index (QLDA) & QA-Index (QLDA) trên Header Banner'),
  ('Tối ưu hóa và đồng bộ trải nghiệm cho PM/SM View (`OPERATIONAL`)'),
  ('Ẩn bộ lọc PM/SM'),
  ('Đưa toàn bộ 9 KPI Widgets từ Lead View vào PM/SM View'),
  ('Tái thiết kế 5 Widget của "Phễu Tiến độ Epic theo Giai đoạn"'),
  ('Bổ sung "Ma trận Phân bổ Tiến độ Epic Đa chiều" vào PM/SM View'),
  ('Bổ sung Section Biểu đồ Donut "Theo Phân loại Epic"'),
  ('Tinh gọn danh sách Epic'),
  ('Lọc nhiều PM/SM khi chuyển tiếp sang Quản trị Epic'),
  ('Chuẩn hóa thông báo Toast và di chuyển thông báo thành công trên toàn bộ tính năng Quản trị'),
  ('Bổ sung liên kết mở popup Quản trị Epic cho toàn bộ chỉ số trong Ma trận Phân bổ Tiến độ Đa chiều'),
  ('Đổi tên màn hình Dashboard New thành TTM dashboard'),
  ('Tinh gọn thanh công cụ bộ lọc (Filters toolbar) trên Dashboard New'),
  ('Triển khai tính năng In-Page Popup Modal Quản trị Epic trong Dashboard New'),
  ('Chế độ hiển thị nhúng `embedded=true`'),
  ('Component EpicAlertsIframeModal'),
  ('Tích hợp điểm mở Modal trên Dashboard New'),
  ('Cụm KPI Cards'),
  ('Ma trận Phân bổ Tiến độ Đa chiều'),
  ('5 Section Biểu đồ Donut'),
  ('Triệt tiêu hiện tượng rung giật (layout shift) và tinh chỉnh tương tác Biểu đồ Donut'),
  ('Giữ nguyên 100% độ rõ (không làm mờ các item khác)'),
  ('Triệt tiêu hoàn toàn hiện tượng rung giật/rung lắc khi hover'),
  ('Nâng cấp tương tác biểu đồ Donut: Hover Tooltip % và Highlight hai chiều'),
  ('Tương tác biểu đồ Donut'),
  ('Triển khai cải tiến toàn diện Dashboard New (User Selector phân cấp, Lazy Loading & 5 Section Biểu đồ Donut)'),
  ('Phân cấp User Switcher'),
  ('Component DonutChartCard chuẩn thiết kế'),
  ('Cơ chế Lazy Loading & 5 Section phân tích LEAD'),
  ('Bổ sung title `Filters:` ở thanh bộ lọc toolbar và đồng bộ tuyệt đối font style/size'),
  ('Title `Filters:` ở toolbar bộ lọc'),
  ('Đồng bộ Typography giữa Filters, Quick filters và Bộ lọc nâng cao'),
  ('Đồng bộ Typography và ép thẳng hàng 1 dòng duy nhất cho cụm Quick Filters'),
  ('Sửa font style và font size của title Quick filters'),
  ('Bố trí tất cả các nút Quick Filters trên cùng một hàng ngang duy nhất'),
  ('Chuẩn hóa giao diện Quick Filters theo section "Bộ lọc nâng cao..." & đổi màu chữ Toast sang White'),
  ('Giao diện Quick Filters'),
  ('Toast message'),
  ('Triển khai hệ thống Toast message, bổ sung Quick Filter `not Epics in PO` và màn hình `Epic in PO` vào Ma trận phân quyền'),
  ('Hệ thống Toast message'),
  ('Nâng cấp thanh Quick Filters'),
  ('Ma trận phân quyền (Permission Matrix)'),
  ('Khắc phục lỗi React Hydration Mismatch & chuyển nút Lưu/Đặt lại bộ lọc sang dạng icon-only'),
  ('Khắc phục lỗi Hydration'),
  ('Nút icon-only'),
  ('Bổ sung Quick Filters, Lưu trạng thái Filter và đưa 6 Stat Widgets lên đầu trang "Quản trị Epic"'),
  ('Quick Filters'),
  ('Lưu & Đặt lại trạng thái bộ lọc (Local Storage)'),
  ('Đưa 6 Stat Widgets lên vị trí trên cùng'),
  ('Đồng bộ hóa & dùng chung component bộ lọc cho màn hình Dashboard New'),
  ('Nâng cấp Tooltip thông minh & sửa hover tooltip ở 4 widget chỉ số đầu trang "Quản trị Epic"'),
  ('Không vượt ra ngoài khung cửa sổ'),
  ('Không che lấp đối tượng hover'),
  ('Quan trọng — đã sửa dữ liệu cũ'),
  ('Thêm nút "Tổng hợp lại dữ liệu cache" (SUPERADMIN-only) ở "Quản trị nguồn dữ liệu"'),
  ('Chưa làm'),
  ('Lỗi phát hiện (đã sửa)'),
  ('Lỗi phụ đi kèm (đã sửa luôn)'),
  ('Báo cáo Epic (`/reports`)'),
  ('Dashboard New (`/dashboard-new`, kể cả `/dashboard` cũ qua `dashboard-service.ts`)')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-09-26');

INSERT INTO change_log (version, change_date, detail)
SELECT '260927.1200', DATE '2026-09-27', detail
FROM (VALUES
  ('Tối ưu tỷ lệ 40/60 & Responsive tối đa cho màn hình Thống kê truy cập (`/visit-stats`)'),
  ('Panel "Lượt truy cập theo 4 màn hình chức năng"'),
  ('Header bảng Domain'),
  ('Responsive chống tràn ngang'),
  ('Tái cấu trúc bố cục giao diện màn hình Thống kê truy cập (`/visit-stats`)'),
  ('Hàng 1'),
  ('Khắc phục lỗi giãn hình/chữ của biểu đồ đường'),
  ('Hàng 2'),
  ('Hàng 3'),
  ('Bảng người dùng của từng Domain'),
  ('Chuyển "Thống kê truy cập" (Visit Counter) thành menu riêng, mở cho mọi role')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-09-27');

INSERT INTO change_log (version, change_date, detail)
SELECT '260928.1200', DATE '2026-09-28', detail
FROM (VALUES
  ('Sửa các vấn đề từ review sau khi pull (mục 1–4)'),
  ('Quản lý Domain: cột "Dự án trong Domain" + chọn nhiều dự án khi Thêm/Sửa Domain'),
  ('Quản trị Epic: sửa "chớp 2 lần" khi mở từ màn khác (deep-link, vd. từ TTM dashboard)'),
  ('Quản trị Epic (`/epic-alerts-15`): nhóm "Ngoài phạm vi TTM-CNTT" + option lọc mới'),
  ('MCP Server: mở rộng phạm vi cho AI chatbot'),
  ('Cấu hình cảnh báo: Sắp xếp lại giao diện panel "Phạm vi dữ liệu cho TTM"'),
  ('"Phạm vi dữ liệu cho TTM" — gate theo khoảng ngày R4G cho TTM-Index/QA-Index, panel Admin, Advanced Filters ở Dashboard 2, tài liệu rule TTM-Index (Phase 2+3, đã thảo luận & thống nhất thiết kế trước khi làm)'),
  ('Schema'),
  ('Lõi tính toán'),
  ('Áp dụng vào pipeline tính TTM-CNTT'),
  ('Cache'),
  ('Badge "Nhận xét"'),
  ('Panel Admin'),
  ('Dashboard 2'),
  ('Deep-link mang filter sang Quản trị Epic'),
  ('Không đụng tới'),
  ('Tài liệu'),
  ('Backup')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-09-28');

INSERT INTO change_log (version, change_date, detail)
SELECT '260929.1200', DATE '2026-09-29', detail
FROM (VALUES
  ('Triển khai Epic Scoring Service — M1–M3 (chạy song song, màn hình vẫn dùng logic cũ)'),
  ('Thiết kế Epic Scoring Service (bản nháp, chưa áp dụng vào tính toán)')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-09-29');

INSERT INTO change_log (version, change_date, detail)
SELECT '260930.1200', DATE '2026-09-30', detail
FROM (VALUES
  ('Quy ước "TTM-CNTT" = "TTM-CNTT (QLDA)"'),
  ('Cơ cấu lại 3 chỉ số TTM-CNTT (QLDA), TTM-CNTT (QA), TTM-E2E'),
  ('Cập nhật tài liệu Giới thiệu Sản phẩm (`public/docs/Product_brochures.html`)'),
  ('Tạo tài liệu Giới thiệu Sản phẩm (`public/docs/Product_brochures.html`)'),
  ('Quản trị Epic — hàng Filters gọn 1 dòng + multi-select'),
  ('TTM dashboard'),
  ('Epic Scoring Service — M4: chuyển màn hình sang Scoring Service (công tắc chế độ, mặc định vẫn là logic cũ)')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-09-30');

INSERT INTO change_log (version, change_date, detail)
SELECT '261001.1200', DATE '2026-10-01', detail
FROM (VALUES
  ('Bộ lọc "Đơn vị yêu cầu" — chọn nhiều + tìm free-text'),
  ('Bộ lọc PM/SM có ô tìm free-text'),
  ('Giao diện'),
  ('TTM Dashboard — widget "Fail TTM-CNTT (QLDA)"'),
  ('TTM Dashboard — Ma trận Phân bổ: tách cột "Fail TTM"'),
  ('Scoring Service — đổi rule theo quyết định 01/10'),
  ('Sai lệch dữ liệu xét trước'),
  ('"Sai Status" vẫn tính Đạt'),
  ('TTM-E2E'),
  ('Sửa 3 lỗi từ review commit `b0b1b39`'),
  ('Phân quyền user (bảo mật)'),
  ('6 bộ lọc sub-link của TTM Dashboard trả danh sách rỗng ở luồng cache'),
  ('"Chờ golive" bị "Giải trình Golive" che'),
  ('Scoring Service — rule mới "Chờ golive" (`RELEASE_WAITING_GOLIVE`)'),
  ('TTM Dashboard — widget "Chờ golive"'),
  ('TTM Dashboard — widget "Tổng số Epic"'),
  ('Widget TTM-E2E toàn công ty'),
  ('Cập nhật tài liệu'),
  ('Fix bảo mật — chặn leo thang đặc quyền khi gán Role user'),
  ('TTM Dashboard — widget "Tổng số Epic"'),
  ('TTM Dashboard — widget "Cảnh báo muộn" → "Chậm tiến độ"'),
  ('TTM Dashboard — bảng "Ma trận Phân bổ Tiến độ Epic Đa chiều"')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-10-01');

INSERT INTO change_log (version, change_date, detail)
SELECT '261003.1200', DATE '2026-10-03', detail
FROM (VALUES
  ('TTM Dashboard 2 — sửa số liệu phễu, accordion, popup Quản trị Epic'),
  ('Layer 2 "Lọc Cancelled" luôn = 0'),
  ('Một định nghĩa duy nhất cho mọi tầng/nhóm'),
  ('Nhóm 5AB chỉ còn Fail thật (Trễ R4G)'),
  ('Xem dưới quyền'),
  ('Popup Quản trị Epic'),
  ('Accordion'),
  ('Sửa lỗi lưu ma trận phân quyền cho role SUPERVISOR trên tính năng "Báo cáo Epic" (`/admin/permissions`)'),
  ('Nguyên nhân'),
  ('Khắc phục'),
  ('Điều chỉnh tốc độ Accordion 1.5s & Đồng bộ chính xác tiêu chí lọc sang Popup Quản trị Epic (`/ttm-dashboard-2`)'),
  ('Tốc độ Animation Accordion 1.5s (`duration-[1500ms]`)'),
  ('Đồng bộ bộ lọc chính xác khi mở Quản trị Epic từ Popup Diễn giải'),
  ('Hiệu ứng Accordion 0.7s, Tăng 100% kích thước Modal Diễn giải & Popup Nhúng Quản trị Epic (`/ttm-dashboard-2`)'),
  ('Hiệu ứng Accordion 0.7x (`transition-all duration-700 ease-in-out`)'),
  ('Tăng 100% kích thước Popup Diễn giải số liệu'),
  ('Nút "Xem danh sách các Epic" mở Popup Quản trị Epic nhúng trong trang'),
  ('Cải tiến hiển thị động & Đưa toàn bộ text của nhóm nhỏ ra Callout Line (`/ttm-dashboard-2`)'),
  ('Mặc định ẩn Panel 2 & 3 (Full-width ban đầu)'),
  ('Đưa toàn bộ Text + Số liệu của nhóm nhỏ ra ngoài đường kẻ Callout Line'),
  ('Cập nhật tài liệu'),
  ('Nâng cấp Layout 2 cột tương tác & Phễu phân nhánh tỉ lệ diện tích (`/ttm-dashboard-2`)'),
  ('Bổ sung Layer 4 chia 2 nửa vào Panel 1'),
  ('Bố cục 2 cột gọn gàng'),
  ('Tỉ lệ diện tích động (Min 20% - Max 80%)'),
  ('Đường chỉ dẫn gập khúc (Callout pointer line)'),
  ('Khớp khít nắp 3D bằng `<clipPath>`'),
  ('Cập nhật tài liệu'),
  ('Hoàn thiện TTM Dashboard 2 (`/ttm-dashboard-2`) theo thiết kế phễu phân nhánh'),
  ('Khớp kín hình học nắp nón (Conical Lids Geometry)'),
  ('Banner đầu trang & Xem dưới quyền User'),
  ('Tương tác Popup chỉ mở khi Chuột Phải'),
  ('Mã định vị ID góc trái Popup'),
  ('Khu vực 2 Panel phễu phân nhánh (Tách từ Layer 3)'),
  ('Panel 2A (Bên trái) - Epic Hoàn thành'),
  ('Panel 2B (Bên phải) - Epic Chưa hoàn thành'),
  ('Tài liệu đặc tả'),
  ('Cải tiến giao diện TTM Dashboard 2 (`/ttm-dashboard-2`)'),
  ('Văn bản bên trong mỗi Layer'),
  ('Thanh bộ lọc 1 dòng'),
  ('Popup chi tiết & Công thức (Modal)'),
  ('Khung nhìn Full-width & Bỏ layer đáy'),
  ('Thêm màn hình mới TTM Dashboard 2 (`/ttm-dashboard-2`)'),
  ('Layer 1 (Tổng Epic nguồn)'),
  ('Layer 2 (Lọc Cancelled)'),
  ('Layer 3 (Lọc Sai lệch dữ liệu)')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-10-03');

INSERT INTO change_log (version, change_date, detail)
SELECT '261004.1200', DATE '2026-10-04', detail
FROM (VALUES
  ('TTM Dashboard 2 — thêm widget row, Ma trận Phân bổ và Pie chart'),
  ('Tên tiêu chí L01–L05bb + công thức % mới của TTM-CNTT (QLDA) / TTM-CNTT (QA)'),
  ('Phễu chỉ tính trong "Phạm vi dữ liệu cho TTM"'),
  ('Công thức'),
  ('Scoring Engine — Chất lượng dữ liệu'),
  ('R1'),
  ('Cache cho TTM Dashboard 2'),
  ('Phạm vi dữ liệu role ADMIN'),
  ('Báo cáo Epic áp dụng phạm vi dữ liệu'),
  ('Thống kê truy cập'),
  ('Banner thông báo'),
  ('Quản trị nguồn dữ liệu')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-10-04');

INSERT INTO change_log (version, change_date, detail)
SELECT '261005.1200', DATE '2026-10-05', detail
FROM (VALUES
  ('Tinh chỉnh giao diện & Bảng màu 2 nhóm Widget KPI - TTM Dashboard 2'),
  ('Tinh chỉnh tỷ lệ Font & Bố cục 3 tầng thẻ KPI - TTM Dashboard 2'),
  ('Tái thiết kế hàng widget KPI theo phong cách Enterprise Banking / IT Control Tower - TTM Dashboard 2'),
  ('Chuẩn hóa hiển thị Epic ngoại lệ & Dự án không tính TTM trong Quản trị Epic'),
  ('Nâng cấp Toggle Epic ngoại lệ & Chuẩn hóa Widget dạng Capsule Pill - TTM Dashboard 2'),
  ('Component PillToggle & BooleanPillToggle'),
  ('Form Epic ngoại lệ'),
  ('Hàng widget KPI TTM Dashboard 2'),
  ('Widget "Fail TTM-CNTT"'),
  ('Giảm độ tương phản Funnel Chart'),
  ('Tinh chỉnh giao diện hàng widget KPI - TTM Dashboard 2'),
  ('Cập nhật màu nhóm widget bên trái thành Navy - TTM Dashboard 2'),
  ('Cập nhật màu chủ đạo hàng widget KPI - TTM Dashboard 2'),
  ('Chuẩn hóa màu sắc & Typography hàng widget KPI - TTM Dashboard 2'),
  ('Tinh chỉnh hàng widget KPI - TTM Dashboard 2 (Thanh tiến độ Metric Gauge & Giảm chiều cao)'),
  ('Tối ưu thiết kế hàng widget KPI (Phương án 2 - TTM Dashboard 2)'),
  ('Ma trận / pie theo PM/SM (TTM Dashboard 2)'),
  ('"Xem dưới quyền" theo phạm vi dữ liệu'),
  ('Chỉ số khi mẫu số = 0 hiển thị "—"'),
  ('R8 không áp dụng với Reopened'),
  ('Khoá rebuild cache'),
  ('Ma trận phân quyền chặn đúng quyền "Xem" trang'),
  ('Left panel — gom menu Quản trị vào 2 popup submenu'),
  ('Left panel — chốt phạm vi role của 2 nhóm menu'),
  ('Ma trận phân quyền — bắt đầu điều khiển menu left panel'),
  ('Fix lưu ma trận báo lỗi `"TTM Dashboard 2" chỉ có quyền Xem, không có Thêm/Sửa/Xóa`'),
  ('Epic ngoại lệ (black listed epics) + rule L02 mới'),
  ('Schema'),
  ('Popup "Epic ngoại lệ"'),
  ('Duyệt Epic'),
  ('Chấm đen'),
  ('L02 = L01 − Cancelled − Epic ngoại lệ − Epic thuộc dự án `Time to Market = N`'),
  ('Cache'),
  ('Lưu ý dữ liệu'),
  ('Menu popup — đồng bộ font'),
  ('Scoring Engine — R8 theo ngày + workflow status'),
  ('R8'),
  ('Workflow'),
  ('TTM Dashboard 2 — Ma trận Phân bổ'),
  ('Chỉ số TTM-E2E dùng cùng công thức TTM-CNTT'),
  ('Scoring Engine — R8 áp dụng cả với status được miễn'),
  ('Scoring Engine — R1 "Thiếu Start Date" áp dụng cả với Pending'),
  ('Tài liệu tra cứu rule Sai lệch dữ liệu'),
  ('Màn hình mặc định sau khi đăng nhập = TTM Dashboard 2 cho mọi role'),
  ('MCP — `get_ttm_dashboard` trả số liệu TTM Dashboard 2')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-10-05');

INSERT INTO change_log (version, change_date, detail)
SELECT '261006.1200', DATE '2026-10-06', detail
FROM (VALUES
  ('Hàng widget KPI — TTM Dashboard 2: đồng bộ cỡ chữ, tách màu 2 nhóm'),
  ('Lease tạo lại cache — tự phục hồi khi lượt đang chạy bị chết giữa chừng'),
  ('Mở URL gốc `/` không còn toast "không có quyền"'),
  ('PM/SM trùng tên trong một Epic ("An, An") chỉ đếm một lần'),
  ('Quản trị Epic — bảng danh sách rộng thêm 10% (1540 → 1694px)'),
  ('Popup Quản trị Epic (drill-down từ TTM Dashboard 2) phủ gần hết khung nhìn'),
  ('3 widget chỉ số — TTM Dashboard 2'),
  ('Popup TTM Dashboard 2')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-10-06');

INSERT INTO change_log (version, change_date, detail)
SELECT '261008.1200', DATE '2026-10-08', detail
FROM (VALUES
  ('Scoring Engine — R8 áp dụng cả khi R4G Date ở tương lai'),
  ('MCP tuân theo Ma trận phân quyền'),
  ('Đổi Domain của dự án → tạo lại cache'),
  ('Review các commit 05–06/10 (a2dfa0f … 147cffd) — sửa đối chiếu Scoring + cập nhật tài liệu'),
  ('Đối chiếu Scoring Service'),
  ('Tài liệu sản phẩm'),
  ('Giới thiệu sản phẩm'),
  ('Markdown'),
  ('Ghi nhận khi review')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-10-08');

INSERT INTO change_log (version, change_date, detail)
SELECT '261009.1200', DATE '2026-10-09', detail
FROM (VALUES
  ('Cập nhật Tooltip và các trường thuộc tính tab Details trong Popup Duyệt Epic (`EpicBrowserModal.tsx`)'),
  ('Sử dụng Hover Tooltip chung'),
  ('Cập nhật thuộc tính tab Details'),
  ('Bổ sung Badge nhận xét TTM-CNTT (`Pass TTM-CNTT` / `Fail TTM-CNTT`) trong Popup Duyệt Epic (`EpicBrowserModal.tsx`)'),
  ('Tái thiết kế giao diện Popup "Duyệt Epic" (`EpicBrowserModal.tsx`) theo chuẩn Jira Issue View'),
  ('Header & Nút toggle đơn'),
  ('Tab Details'),
  ('Bỏ tab Description'),
  ('Tab "Issues in Epic" & Bảng phân cấp 4 cột'),
  ('Panel "Giải trình Fail TTM" mới'),
  ('Bổ sung 10 trường mới vào CSV import adapter và bảng `issues`'),
  ('Trường status trước đó'),
  ('9 trường thông tin vai trò nguyên nhân Fail TTM-CNTT & Ghi chú'),
  ('Cập nhật Import Engine & Adapters'),
  ('Cập nhật Mô tả Schema & Tài liệu'),
  ('PMS Project Core — 5 migration expand-only + DB local trên Docker (CHƯA áp dụng lên Supabase)'),
  ('Lý do'),
  ('5 migration mới'),
  ('TTM không bị ảnh hưởng'),
  ('Trigger `trg_projects_fill_project_code`'),
  ('Sửa 3 migration lịch sử để `db:init` chạy được trên DB trắng'),
  ('DB local trên Docker'),
  ('Kiểm chứng'),
  ('CHƯA làm'),
  ('HLAD kiến trúc PMS + wave 1 cô lập module (không đổi schema, không đổi API/response/behavior của TTM)'),
  ('`docs/architecture/PMS-HLAD.md`'),
  ('`src/modules/{iam,ttm,integration}/public.ts`'),
  ('6 route chuyển sang facade'),
  ('Enforcement'),
  ('Validation'),
  ('Ghi chú môi trường (máy này)'),
  ('Chưa làm (theo đúng kế hoạch)'),
  ('Review commit `b788207` ("Fix bug rules") và sửa các điểm phát hiện'),
  ('R8 — ghi rõ quy định "R4G Date không được khai báo trước"'),
  ('Tạo lại cache khi đổi tên dự án / PM-SM'),
  ('Bớt tạo lại cache thừa'),
  ('`scheduleDerivedCacheRefresh(source)`'),
  ('MCP ↔ Ma trận phân quyền'),
  ('Scoring Engine — R10 "R4G Date ở tương lai"'),
  ('Chuẩn popup chung cho toàn ứng dụng'),
  ('Bỏ `confirm()` / `alert()` / `prompt()` của trình duyệt'),
  ('TTM Dashboard 2 — popup của dòng "Chưa gán Domain" / "Chưa gán PM/SM" liệt kê sai Epic'),
  ('Epic ngoại lệ — Scoring Service không xét, widget TTM Dashboard 2 không đếm'),
  ('Scoring Service'),
  ('TTM Dashboard 2'),
  ('Cần "Tạo lại cache"')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-10-09');

INSERT INTO change_log (version, change_date, detail)
SELECT '261010.1200', DATE '2026-10-10', detail
FROM (VALUES
  ('Cấu hình cảnh báo: Bổ sung panel ''Phạm vi rule Sai lệch dữ liệu'', cập nhật Scoring Service và thu gọn các panel (`/admin/status-alert-rules`)'),
  ('Màn hình Cấu hình cảnh báo (`StatusAlertRulesSettings.tsx`)'),
  ('Scoring Service (`parameters.ts`, `registry.ts`, `data-quality.ts`, `scoring.test.ts`)'),
  ('Backend API & Service (`anomaly-scope-config-service.ts`, `api/anomaly-scope-config/route.ts`)'),
  ('Bổ sung khuyến nghị ''Thiếu lý do Fail TTM'' & Cải tiến TTM Dashboard 2, Quản trị Epic và Duyệt Epic'),
  ('Scoring Service (`src/lib/scoring/rules/recommendations.ts`, `catalog.ts`, `registry.ts`, `types.ts`, `src/lib/scoring-facts-service.ts`)'),
  ('Quản trị Epic (`/epic-alerts-15`) & Bộ lọc (`ScoringBadges.tsx`, `epic-row-verdicts.ts`, `scoring/select.ts`)'),
  ('TTM Dashboard 2 (`DashboardInsights.tsx`, `ttm-funnel-summary.ts`, `ttm-dashboard-2-cache-service.ts`)'),
  ('Popup Duyệt Epic (`EpicBrowserModal.tsx`, `epic-browser-service.ts`)'),
  ('Cải tiến Popup Duyệt Epic (`EpicBrowserModal.tsx`) & Giám sát tiến trình Cache toàn hệ thống'),
  ('Thêm trường Created Date'),
  ('Popup cảnh báo khi toggle ''Epic ngoại lệ'''),
  ('Thông báo Toast & Chỉ báo Cache toàn hệ thống'),
  ('Tối ưu triệt để tốc độ mở Popup Duyệt Epic'),
  ('Gỡ font `.otf` bản quyền và `mockup.rar` khỏi git'),
  ('NGOẠI LỆ CÓ CHỦ ĐÍCH'),
  ('CHƯA XỬ LÝ XONG'),
  ('Đóng gói đợt IAS Design System thành nhánh `feature/ias-design-system-adoption`'),
  ('IAS Design System — Nhịp B/Task 10-13 + Task 14: codemod token toàn app, dọn doc, đóng đợt'),
  ('Codemod'),
  ('Hạ sàn lint từ 12px về 11px'),
  ('Task 13'),
  ('Hoàn tác một thay đổi của chính codemod'),
  ('Kết quả'),
  ('Task 14'),
  ('IAS Design System — Nhịp B/Task 10 (phần 1): sửa tràn chữ ở KPI strip của `/dashboard-new`'),
  ('Chuẩn hoá toàn bộ giao diện theo IAS Design System — Nhịp A: dựng bộ design system (Task 1-9)'),
  ('Cửa gate font'),
  ('Tầng token 3 tầng'),
  ('Brand mới `ias` làm mặc định'),
  ('Sửa lỗi font toàn app'),
  ('Type scale + sàn 12px'),
  ('Primitive'),
  ('Tooltip cho ô bị cắt'),
  ('Dọn CSS leak chéo route'),
  ('Lint chống tái phát'),
  ('Kết quả contrast WCAG AA'),
  ('Tài liệu'),
  ('Chưa làm — Nhịp B (Task 10-13)'),
  ('Mockup Quản lý dự án: bỏ luồng phê duyệt + sửa icon vỡ + làm lại bảng danh mục'),
  ('Bỏ hết phần phê duyệt'),
  ('Nguyên nhân mockup trông vỡ'),
  ('Bảng danh mục dự án (màn 02) làm lại cho đúng tính chất quản lý danh mục'),
  ('Verify'),
  ('Mockup HTML module Quản lý dự án (`projects/business/mockup/`) — 11 màn hình, dựng theo skill `ias-design`'),
  ('Mục đích'),
  ('Làm lại nền tảng theo MB Internal Design System'),
  ('Template bắt buộc đã áp'),
  ('File'),
  ('Verify'),
  ('Cần chủ sở hữu quyết định')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-10-10');

INSERT INTO change_log (version, change_date, detail)
SELECT '261011.1200', DATE '2026-10-11', detail
FROM (VALUES
  ('Chuyển đổi biểu đồ section ''Theo PM/SM'' từ Donut sang Horizontal Bar Chart (`/ttm-dashboard-2`)'),
  ('Scoring Service: sửa rule R5 "Thiếu Requirement Level" (`scoring-15` → `scoring-16`, branch `feature/r5-requirement-level`)'),
  ('Dọn lint + footer màn hình login + cập nhật tài liệu/schema'),
  ('Lint'),
  ('`SystemStatusFooter.tsx`'),
  ('`db/schema.sql`'),
  ('`scripts/migrate-db.js`'),
  ('Tài liệu'),
  ('Merge `main` vào `feature/ias-design-system-adoption`'),
  ('Nợ thiết kế của code mới từ `main`')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-10-11');

INSERT INTO change_log (version, change_date, detail)
SELECT '261012.1200', DATE '2026-10-12', detail
FROM (VALUES
  ('Chuẩn hoá dữ liệu — chỉnh giao diện'),
  ('Màn hình mới "Chuẩn hoá dữ liệu"'),
  ('Sửa 2 lỗi review bộ code pull (PM/SM theo component)'),
  ('Import CSV ở "Quản trị nguồn dữ liệu" không còn báo lỗi chung chung "Có lỗi xảy ra khi gọi API import."'),
  ('Sửa 7 vấn đề từ đợt review bộ code pull ngày 12/10'),
  ('R5 "Thiếu Requirement Level"'),
  ('TTM Dashboard 2 — dropdown bộ lọc trong suốt ở theme khác IAS'),
  ('TTM Dashboard 2 — "Theo Domain nghiệp vụ"'),
  ('TTM Dashboard 2 — bộ lọc Component'),
  ('PM/SM của Epic tính theo component được gán — áp dụng toàn ứng dụng'),
  ('"Theo PM/SM" và Ma trận phân bổ (chiều PM/SM) chia trung bình'),
  ('Quản trị Epic — lọc PM/SM có thêm "(Chưa gán PM/SM)"'),
  ('R1 "Thiếu Start Date" — miễn Epic Pending trước đó là To Do / In PO')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-10-12');

INSERT INTO change_log (version, change_date, detail)
SELECT '261013.1200', DATE '2026-10-13', detail
FROM (VALUES
  ('Chuẩn hoá dữ liệu — thêm 2 bảng, đổi thứ tự'),
  ('Chuẩn hoá dữ liệu — mô tả rule theo engine đang bật'),
  ('Chuẩn hoá dữ liệu — nhẹ hơn mỗi request'),
  ('Chuẩn hoá dữ liệu — bộ lọc danh sách gửi dạng tham số lặp'),
  ('Donut TTM Dashboard 2')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-10-13');

INSERT INTO change_log (version, change_date, detail)
SELECT '261014.1200', DATE '2026-10-14', detail
FROM (VALUES
  ('Từ chối import — bảng mới'),
  ('Epic deletion'),
  ('Đã xóa 42 Epic trên Supabase'),
  ('Import adapter từ chối Epic'),
  ('Panel "Từ chối import"'),
  ('Từ chối import tách thành tab riêng'),
  ('Tab Từ chối import — sửa bố cục'),
  ('Tab Từ chối import — bỏ ô tìm kiếm bị lặp'),
  ('TTM Dashboard 2 — pie chart 10 item'),
  ('Dashboard Lead view cho tất cả user'),
  ('Scoring Service (`scoring-19`)'),
  ('Phòng chịu trách nhiệm chính — `main_fail_dept`')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-10-14');

INSERT INTO change_log (version, change_date, detail)
SELECT '261016.1200', DATE '2026-10-16', detail
FROM (VALUES
  ('Quản trị Epic — cột "Nhận xét" rút gọn thành chip icon'),
  ('Sửa theo review bộ code pull 16/10'),
  ('Quản trị Epic — bảng 1x4 cột Nhận xét và cột PASS độc lập'),
  ('Cập nhật hiển thị cột Nhận xét & PASS'),
  ('Tối ưu giảm khoảng trắng thừa và chuẩn hóa tiêu đề bảng Quản trị Epic'),
  ('Căn lề trái và phía trên cho cột TTM-CNTT (QLDA) & TTM-E2E'),
  ('Cập nhật cột Nhận xét (màu sắc, thứ tự, hover/click) và sửa lỗi phân trang'),
  ('Căn chỉnh bảng Quản trị Epic và tối ưu trải nghiệm hover popover Nhận xét')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-10-16');

INSERT INTO change_log (version, change_date, detail)
SELECT '261019.1200', DATE '2026-10-19', detail
FROM (VALUES
  ('Đồng bộ tuyệt đối số liệu Funnel Chart, `TTM-CNTT (QLDA)`, `TTM-CNTT (QA)` và `TTM-E2E` giữa Production và Localhost khi thực hiện Smart Export / Import SQL'),
  ('Sửa lỗi xung đột secondary unique constraint khi import file SQL (`uq_project_components_project_component` và các bảng có cả PK `id` lẫn khoá tự nhiên `UNIQUE`)'),
  ('Chuẩn hoá định danh user theo `username` duy nhất toàn cục, dọn counter màn hình đã gỡ & bổ sung "Export dữ liệu thông minh" (Surface Data Layer)'),
  ('Sửa các rủi ro từ review 19/10'),
  ('Việc còn lại trên local'),
  ('Review bộ code pull 19/10 (35 commit `e3f38c3..4d94eff`) — cập nhật tài liệu')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-10-19');

INSERT INTO change_log (version, change_date, detail)
SELECT '261020.1200', DATE '2026-10-20', detail
FROM (VALUES
  ('Build không cần Internet + dữ liệu khởi tạo cho DB mới'),
  ('Font self-hosted'),
  ('`db/install/ttm-monitor-schema.sql` có phần 7 tuỳ chọn — dữ liệu khởi tạo'),
  ('Chuẩn bị triển khai môi trường mới (Node.js host + PostgreSQL nội bộ)'),
  ('Đóng gói mã nguồn'),
  ('Sửa theo review commit `8872a39` / `3ee0116`'),
  ('"Miễn rule B" chỉ miễn rule B'),
  ('Import CSV dự án nhận lại PM-SM theo họ tên'),
  ('Project Key không sửa được'),
  ('Migration `20261020_sync_project_type_on_category_cleared`'),
  ('Lead view TTM Dashboard 2'),
  ('Smart Export'),
  ('Gom logic username')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-10-20');

INSERT INTO change_log (version, change_date, detail)
SELECT '261023.1200', DATE '2026-10-23', detail
FROM (VALUES
  ('Gỡ bảng `issue_daily_snapshots` + `epic_ttm_snapshots` (giảm ~33 MB, chờ DROP)'),
  ('Đã DROP 2 bảng trên Supabase'),
  ('Sửa theo review bộ code pull 23/10')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-10-23');

INSERT INTO change_log (version, change_date, detail)
SELECT '261024.1200', DATE '2026-10-24', detail
FROM (VALUES
  ('Làm thưa lịch sử `issues` (vùng dày 15 ngày import + ngày mốc cuối tuần) — code + migration, CHƯA dọn dữ liệu'),
  ('Vùng dày đổi 15 → 30 ngày import'),
  ('Đã DROP trên Supabase'),
  ('Gỡ `import_row_issues`, `scoring_parity_runs`, `scoring_engine_settings` + engine cảnh báo cũ (đã DROP trên Supabase, xem bullet bên trên)'),
  ('Chi tiết lỗi/cảnh báo của đợt import'),
  ('Dọn `import_batches` theo retention mỗi ngày'),
  ('Gỡ engine cảnh báo cũ'),
  ('Dòng Epic dựng từ scorecard'),
  ('Import timeline'),
  ('Reports'),
  ('Đã DROP trên Supabase'),
  ('Gỡ `epic_data_anomaly_violations` + `epic_milestone_history` (chờ DROP)'),
  ('Bỏ bảng `import_rows` (chờ DROP)'),
  ('Reports — bộ lọc "Epic tạo mới từ"'),
  ('Visit Counter: chi tiết chỉ giữ T-15 → T, cũ hơn cuốn vào lũy kế'),
  ('Gộp `epic_alert_history` vào `epic_alert_timeline` (chờ DROP)'),
  ('Job dọn dẹp hằng ngày + retention 90 ngày')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-10-24');

INSERT INTO change_log (version, change_date, detail)
SELECT '261025.1200', DATE '2026-10-25', detail
FROM (VALUES
  ('Tìm kiếm nội dung trong popup "Logic cảnh báo" và "Logic xử lý dữ liệu"'),
  ('Spec thiết kế Rule object & Rule Group cho Scoring Service'),
  ('Spec Rule Group — cập nhật quyết định'),
  ('Spec Rule Group'),
  ('Rule Group — GĐ1: tái cấu trúc Scoring Service thành Rule object (kết quả chấm không đổi)'),
  ('Rule Group — GĐ2: bảng DB + màn hình Rule Management'),
  ('Rule Group — GĐ3: phễu, Dashboard, màn Epic, popup, MCP, tài liệu'),
  ('Rule Management chia tab')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-10-25');

INSERT INTO change_log (version, change_date, detail)
SELECT '261026.1200', DATE '2026-10-26', detail
FROM (VALUES
  ('Production (Supabase): đặt `TTM-applied = Ngoại lệ` cho "Nhóm Kế hoạch ngoại lệ TTM" (#8)'),
  ('Tinh chỉnh chế độ "Liệt kê" và công tắc "Thiết kế Badge" trong Cài đặt'),
  ('Thiết kế Badge tại cột "Nhận xét" trên màn hình Quản trị Epic — chuyển đổi giữa "Liệt kê" và "Tối giản"'),
  ('Sửa theo review đợt pull 26/10'),
  ('Sửa 2 lỗi Sao lưu / Phục hồi (phát hiện khi nạp dump production 223 MB vào DB local)'),
  ('Rule theo TTM-applied / except-TTM-plan'),
  ('2 cột Epic mới từ crawl tool: `TTM-applied`, `except-TTM-plan`'),
  ('Cảnh báo muộn theo % ngân sách (§17.6)'),
  ('Bộ ngân sách Time to Market + rule `ttm-cntt-legacy-30d`'),
  ('Nhóm rule phân lớp — mỗi rule Kế thừa / Bật / Tắt'),
  ('Tab "Dọn lịch sử" — công tắc an toàn cho việc xóa lịch sử `issues`'),
  ('Sửa theo review đợt Rule Group / tối ưu DB')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-10-26');

INSERT INTO change_log (version, change_date, detail)
SELECT '261027.1200', DATE '2026-10-27', detail
FROM (VALUES
  ('Mark & Comment — chỉnh theo phản hồi'),
  ('Mark & Comment — giao diện mới + "Giao việc"'),
  ('Sửa sau review bản pull 27/10'),
  ('Import file thiếu cột TTM-applied / except-TTM-plan không còn gỡ Epic khỏi black list'),
  ('Ẩn Epic theo từng người'),
  ('Chỉ số TTM-CNTT ở chế độ full (bộ lọc nâng cao) không còn đổi khi ẩn Epic'),
  ('Hiệu năng chế độ full'),
  ('Mark & Comment — bỏ nút Save, lọc an toàn'),
  ('Quản trị Epic — header bảng'),
  ('Popup Mark & Comment — sắp xếp lại'),
  ('Epic Mark — chỉnh giao diện'),
  ('Epic Mark: {User} của comment là username'),
  ('Epic Mark — Mark & Comment'),
  ('Quản trị Epic — cột PASS hiện thêm icon TTM-E2E'),
  ('Bằng chứng rule B (Từ chối import) chặt hơn'),
  ('Chỉ import CSV (và lượt đầu ngày) tự tạo lại cache; mọi lần lưu khác chỉ cảnh báo'),
  ('Cải tiến sau review'),
  ('MCP')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-10-27');

INSERT INTO change_log (version, change_date, detail)
SELECT '261028.1200', DATE '2026-10-28', detail
FROM (VALUES
  ('Thông báo "My assigned epics" nổi bật hơn'),
  ('Thông báo đăng nhập "My assigned epics"'),
  ('Review Notes — xóa comment của mình, sửa sau review'),
  ('Mark & Comment → "Review Notes"')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-10-28');

INSERT INTO change_log (version, change_date, detail)
SELECT '261101.1200', DATE '2026-11-01', detail
FROM (VALUES
  ('Tài liệu kiến trúc — chương 8 gọn hơn'),
  ('Tài liệu kiến trúc — thêm chương 8 "Cơ sở dữ liệu"'),
  ('Tài liệu kiến trúc & giải pháp cho production'),
  ('Sửa dropdown "Dự án" không mở trong popup Chỉnh sửa user'),
  ('Tab Quyền xem dùng đúng cụm "Dự án + Giới hạn theo Component" của tab Phân quyền'),
  ('Quyền xem cho user'),
  ('Dropdown chọn nhiều không còn bị popup che')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-11-01');

INSERT INTO change_log (version, change_date, detail)
SELECT '261102.1200', DATE '2026-11-02', detail
FROM (VALUES
  ('Báo cáo user — sort + Epic trong Quyền xem'),
  ('Quản lý user — popup cố định, "Đã đọc", tab "Báo cáo user"')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-11-02');

INSERT INTO change_log (version, change_date, detail)
SELECT '261103.1200', DATE '2026-11-03', detail
FROM (VALUES
  ('TTM Dashboard 2 — panel "Xu hướng biến động chỉ số" + 2 message tuần/tháng trước'),
  ('Bảo vệ tài nguyên free tier (Supabase / Vercel)'),
  ('Sửa theo review các bản pull 23/10 → 03/11'),
  ('Dòng "So với <ngày>": câu Fail TTM-CNTT tăng → màu nâu, bấm được'),
  ('Dòng "So với <ngày>" gọn hơn'),
  ('Dòng "So với <ngày>": câu Fail TTM-CNTT cố định'),
  ('Dòng "So với <ngày>" đổi kiểu hiển thị'),
  ('TTM Dashboard 2 — dòng chữ chạy "So với <ngày>"'),
  ('Sửa lỗi bị đăng xuất giữa chừng — gia hạn phiên đăng nhập')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-11-03');

INSERT INTO change_log (version, change_date, detail)
SELECT '261104.1200', DATE '2026-11-04', detail
FROM (VALUES
  ('Sửa theo review bản pull 04/11 + widget chỉ số trên header'),
  ('Báo cáo Epic start sớm — cache widget theo ngày, bộ lọc / sắp xếp / Review, widget TTM-CNTT (actual)'),
  ('Start sớm (Epic_Real_Start_Date) — Duyệt Epic, Review Notes, Scoring Service, Báo cáo Epic start sớm'),
  ('Import adapter nhận 4 cột mới của crawl tool V16 / V16.1'),
  ('TTM Dashboard 2 — phễu bấm chuột trái, tooltip biểu đồ tròn dễ đọc'),
  ('Sửa theo review bản pull "Dashboard trending"')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-11-04');

INSERT INTO change_log (version, change_date, detail)
SELECT '261106.1200', DATE '2026-11-06', detail
FROM (VALUES
  ('Sao lưu / Phục hồi — bỏ export dump'),
  ('Smart export — rà soát theo schema hiện tại'),
  ('Smart export — giao diện'),
  ('Review Bản tin — giảm request cho chấm đỏ menu'),
  ('Bản tin — giới hạn ảnh'),
  ('Bản tin — bớt tải DB'),
  ('Bản tin — "Mới nhất" tối đa 5 bài'),
  ('Bản tin — mục lục rộng hơn, Ma trận phân quyền, Thống kê truy cập; dọn bài viết demo'),
  ('Bản tin — chỉnh mục lục, độ rộng và font; nới popup Quản trị hệ thống / Popup quảng cáo'),
  ('Bản tin (`/news-letter`) — bài viết kiểu blog do SUPERADMIN soạn')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-11-06');

INSERT INTO change_log (version, change_date, detail)
SELECT '261107.1200', DATE '2026-11-07', detail
FROM (VALUES
  ('View as (SUPERADMIN xem ứng dụng với tư cách user khác, chỉ xem)'),
  ('Bản tin — hiển thị lượt xem'),
  ('Thông tin DB — mục lục chỉ mục các nhóm ở bên trái'),
  ('Sao lưu / Phục hồi — Thông tin DB thoáng hơn (2 cột) & bảo vệ Dọn lịch sử issues bằng mật khẩu'),
  ('Smart export — thêm Bản tin (kèm ảnh) và audit_logs; "Thông tin DB" nhóm + lazy load'),
  ('Smart export — đồng bộ gần như toàn bộ DB'),
  ('Header widget chỉ số — toàn công ty cho mọi user')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-11-07');

INSERT INTO change_log (version, change_date, detail)
SELECT '261108.1200', DATE '2026-11-08', detail
FROM (VALUES
  ('Sửa triệt để lỗi lồng iframe khi bấm mục lục tại `/docs/product` qua Route Handler in-memory (`/api/docs/product-guide`)'),
  ('Tài liệu sản phẩm (/docs/product) & MCP module chạy độc lập 100% với filesystem của host (Phương án C)'),
  ('Tài liệu & popup cho rule pha mới'),
  ('Quản trị Epic — hiện lại dot "pha hiện tại"'),
  ('Quản trị Epic — rule hoàn thành pha DEV/TEST/PENTEST mới'),
  ('Smart export — option "Phạm vi Smart export" & sửa mã hóa Unicode UTF-8'),
  ('Bổ sung bảng cache xu hướng TTM vào Smart Export (`src/lib/db-backup-tables.ts`, `src/lib/db-backup-service.ts`)'),
  ('Khắc phục lỗi biểu đồ biến động chỉ số trên TTM Dashboard 2 (`src/lib/ttm-dashboard-trend-service.ts`, `src/lib/db-backup-service.ts`)'),
  ('Tối ưu hóa Smart Export & Smart Import (`src/lib/db-backup-service.ts`)'),
  ('Khởi tạo & Import CSDL PostgreSQL local (`ttm_tool`)'),
  ('Tạm dừng hệ thống (SUPERADMIN)')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-11-08');

INSERT INTO change_log (version, change_date, detail)
SELECT '261109.1200', DATE '2026-11-09', detail
FROM (VALUES
  ('Bảo mật & chỉnh sửa sau review bản pull 07–08/11'),
  ('Quản trị Epic — ô pha'),
  ('Task PENTEST'),
  ('Quản trị Epic — bảng gọn khi thu cả 4 cột pha'),
  ('Quản trị Epic — bảng gọn (lần 2)'),
  ('CSV dòng Epic thêm `Change_ID`, `Change_ID_AMT`, `epic_pentest_status`'),
  ('Pha PENTEST đổi rule'),
  ('Rule mới "Thiếu Change ID"'),
  ('Popup Duyệt Epic và Review Notes'),
  ('"Thiếu Change ID" đổi sang Khuyến nghị'),
  ('Popup Duyệt Epic / Review Notes'),
  ('"Thiếu Change ID" chỉ xét Epic status ≥ R4GOLIVE')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-11-09');

INSERT INTO change_log (version, change_date, detail)
SELECT '261110.1200', DATE '2026-11-10', detail
FROM (VALUES
  ('TTM Dashboard 2 — widget "Thiếu lý do"'),
  ('Bản tin'),
  ('Quản trị Epic — giao diện bảng'),
  ('Quản trị Epic'),
  ('Quản trị Epic — thu hẹp cột REVIEW / SCORING / PASS / STATUS'),
  ('Quản trị Epic — thứ tự danh sách'),
  ('Quản trị Epic — thứ tự 2 nhóm'),
  ('Chuẩn hoá dữ liệu'),
  ('Chuẩn hoá dữ liệu')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-11-10');

INSERT INTO change_log (version, change_date, detail)
SELECT '261111.1200', DATE '2026-11-11', detail
FROM (VALUES
  ('Chuẩn hoá dữ liệu — section "Epic thay đổi dữ liệu"'),
  ('Chuẩn hoá dữ liệu — "Epic thay đổi dữ liệu"'),
  ('Chuẩn hoá dữ liệu — "Epic thay đổi dữ liệu"'),
  ('Chuẩn hoá dữ liệu — section đổi tên "Sửa thông tin quan trọng"'),
  ('Tìm nhanh Epic (phím F, mọi trang)'),
  ('Popup Review Notes'),
  ('Thống kê truy cập'),
  ('Tìm nhanh Epic'),
  ('Tìm nhanh Epic — giao diện')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-11-11');

INSERT INTO change_log (version, change_date, detail)
SELECT '261112.1200', DATE '2026-11-12', detail
FROM (VALUES
  ('Import dữ liệu (Smart export) không còn cần superuser'),
  ('Install script (`db/install/ttm-monitor-schema.sql`) cài DB mới bị lỗi khi bật seed')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-11-12');

INSERT INTO change_log (version, change_date, detail)
SELECT '261113.1200', DATE '2026-11-13', detail
FROM (VALUES
  ('Version hiển thị "unknown" trên môi trường công ty'),
  ('Token import tự động chuyển từ biến môi trường `IMPORT_API_TOKEN` vào CSDL')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-11-13');

INSERT INTO change_log (version, change_date, detail)
SELECT '261116.1200', DATE '2026-11-16', detail
FROM (VALUES
  ('`prepare` script trong `package.json` không còn fail khi thiếu git')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-11-16');

INSERT INTO change_log (version, change_date, detail)
SELECT '261117.1200', DATE '2026-11-17', detail
FROM (VALUES
  ('Float message — chỉnh lần 2'),
  ('Đổi nhận diện "PMB" + chức năng "Float message"'),
  ('Gỡ thông tin nội bộ / dữ liệu thật khỏi repo GitHub'),
  ('`tools/mcp-dev-proxy`'),
  ('Hướng dẫn kết nối MCP cho user không có source code'),
  ('MCP dev proxy để chat với MCP server dev trên OCP nội bộ từ Claude Code/VS Code'),
  ('Review & bảo trì hạ tầng/quy trình'),
  ('Popup "Thông tin Epic" thay thế "Duyệt Epic" trên mọi màn hình'),
  ('Điều chỉnh popup "Thông tin Epic"')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-11-17');

INSERT INTO change_log (version, change_date, detail)
SELECT '261118.1200', DATE '2026-11-18', detail
FROM (VALUES
  ('Float message — chỉnh giao diện'),
  ('Float message — URL, viền nổi bật, danh sách & thứ tự ưu tiên'),
  ('TTM Calculator — chỉnh giao diện lần 2'),
  ('TTM Calculator — chỉnh giao diện'),
  ('TTM Calculator (`/ttm-calculator`) + ô tìm kiếm Tài liệu sản phẩm'),
  ('Float message — thiết kế (độ trong suốt 70%, animation trượt từ lề 0.7x) & cơ chế hàng đợi ưu tiên'),
  ('Xử lý sau review bản pull 18/11'),
  ('Float message — migration Supabase + schema')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-11-18');

INSERT INTO change_log (version, change_date, detail)
SELECT '261119.1200', DATE '2026-11-19', detail
FROM (VALUES
  ('TTM Calculator — timeline: R4G badge, canh giữa, đổi tên pha, tô màu bảng & ngày hôm nay'),
  ('Canh giữa toàn bộ cụm timeline'),
  ('Đổi tên PENTEST → ''Pentest & Change'''),
  ('Bảng Pha'),
  ('Đoạn chữ giải thích'),
  ('TTM Calculator — timeline SVG các Pha: sửa ô ngày nghỉ + độ dày/badge'),
  ('TTM Calculator — timeline SVG các Pha'),
  ('Sửa các điểm phát hiện sau review TTM Calculator + Float message')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-11-19');

INSERT INTO change_log (version, change_date, detail)
SELECT '261120.1200', DATE '2026-11-20', detail
FROM (VALUES
  ('TTM Calculator — mở rộng nhận dạng Loại yêu cầu khi nhập text'),
  ('Bản tin — cải tiến màn hình'),
  ('Tiêu đề ngắn + slug URL'),
  ('Quản trị Phân loại'),
  ('Cột menu'),
  ('Nội dung bài xem'),
  ('Bản tin — tiếp (đợt 2, `REQ-20261120-02`)'),
  ('Thông tin Epic — thêm tab "TTM Calendar"'),
  ('Timeline TTM — chỉnh giao diện (pastel, badge, label ngày nghỉ, đường today)'),
  ('Màu pha hệ pastel'),
  ('Badge R4G'),
  ('Dòng Thứ + ngày phía trên thanh'),
  ('Ngày Today')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-11-20');

INSERT INTO change_log (version, change_date, detail)
SELECT '261123.1200', DATE '2026-11-23', detail
FROM (VALUES
  ('Mở rộng Phân loại Epic thành 14 giá trị + nhóm "Phân loại sai Epic"'),
  ('Phân loại Epic 4 → 14'),
  ('`EpicComplexity` union 14 giá trị'),
  ('TTM Calculator text'),
  ('Cấu hình cảnh báo (A4)'),
  ('R6 (B1)'),
  ('data-normalization (B2)'),
  ('TTM Calculator (B3)'),
  ('DB'),
  ('TTM Calculator — hiển thị lỗi ở panel phải'),
  ('TNM-Lv12 thành hợp lệ + seed đủ 9 tổ hợp Phân loại Epic vào 2 bảng cấu hình'),
  ('Tính năng mới Level 1-2 (TNM-Lv12) nay là HỢP LỆ'),
  ('Seed 9 tổ hợp hợp lệ'),
  ('Map các giá trị "Loại yêu cầu" legacy → Sản phẩm (SP)'),
  ('Backfill dữ liệu cũ legacy → SP')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-11-23');

INSERT INTO change_log (version, change_date, detail)
SELECT '261124.1200', DATE '2026-11-24', detail
FROM (VALUES
  ('Import Smart export: tự phát hiện va chạm UNIQUE phụ'),
  ('Sửa lỗi import Smart export báo `null value in column "expanded" ... tmp_import_stage`'),
  ('Sửa lỗi import Smart export báo `uq_project_members_active_role`'),
  ('Xử lý review bản pull 23/11')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-11-24');

INSERT INTO change_log (version, change_date, detail)
SELECT '261125.1200', DATE '2026-11-25', detail
FROM (VALUES
  ('Cài skill pentest dùng chung toàn máy + tạo hướng dẫn pentest/performance test'),
  ('Rà soát pull 23-24/11 và đồng bộ tài liệu BRD theo mô hình Phân loại Epic 14 giá trị (9 hợp lệ + 5 "Phân loại sai Epic")'),
  ('Thêm unit test cho `ttm-calculator-request.ts`')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-11-25');

INSERT INTO change_log (version, change_date, detail)
SELECT '261126.1200', DATE '2026-11-26', detail
FROM (VALUES
  ('Xuất dữ liệu: thêm cột / định dạng cho Quản trị Epic + nút xuất cho TTM Calculator'),
  ('Sửa sau review bản pull 18–26/11'),
  ('Xuất dữ liệu Quản trị Epic ra XLSX/PDF'),
  ('Fix lỗi "Maximum update depth exceeded" khi bấm nút "Xuất Dữ Liệu"'),
  ('Đổi thư viện xuất XLSX từ `xlsx` (SheetJS) → `exceljs`'),
  ('Nút "Xuất Dữ Liệu" giờ mờ khi không chọn project nào'),
  ('Sửa PDF xuất bị lỗi tiếng Việt')
) AS t(detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log WHERE change_date = DATE '2026-11-26');

