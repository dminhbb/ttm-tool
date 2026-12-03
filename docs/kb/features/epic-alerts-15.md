# Quản trị Epic — `/epic-alerts-15`

Cập nhật lần cuối: 2026-11-26. Khi sửa file/bảng/contract liệt kê dưới đây, sửa luôn card này trong cùng commit.

## Mục đích

Danh sách Epic của người đang đăng nhập (theo quyền dữ liệu), mỗi dòng có các ô pha (Design, Dev, Test, R4Golive...),
dải ngày TTM-CNTT / TTM-E2E, badge Scoring, kết quả "Đạt"/Fail, bình luận và trạng thái giao việc.
Cũng là màn hình đích khi bấm drill-down từ TTM Dashboard 2 (popup "Danh sách Epic - Fail TTM-CNTT"...).

BRD: `brd/13-epic-15-and-epic-30-management.md`, `brd/12-ttm-policy-and-epic-alert-ui.md`, `brd/16-ttm-indexes.md`.
Spec: `docs/superpowers/specs/2026-09-29-scoring-service-design.md`, `docs/superpowers/specs/2026-10-25-rule-groups-design.md`.

## Điểm vào

| Loại | Đường dẫn |
|---|---|
| Màn hình | `src/app/epic-alerts-15/page.tsx`, `epic-alerts-15.css` |
| API danh sách | `GET /api/epic-alerts-15` → `src/app/api/epic-alerts-15/route.ts` |
| API lịch sử / timeline 1 Epic | `src/app/api/epic-alerts-15/[epicKey]/alert-history/route.ts`, `.../alert-timeline/route.ts` |
| API bình luận, ẩn, giao việc | `src/app/api/epic-marks/[epicKey]/route.ts`, `src/app/api/epic-marks/assigned-notice/route.ts` |
| API cây issue của Epic | `src/app/api/epic-browser/route.ts` |
| API phụ | `/api/black-listed-epics`, `/api/project-components`, `/api/ttm-index-global` |
| Deep link từ dashboard | `src/lib/epic-alerts-deep-link.ts`, `src/components/ttm-dashboard-2/EpicAlertsIframeModal.tsx` |

## Luồng dữ liệu

```text
Jira crawl tool / CSV
  → import adapter (src/lib/adapters/*)                 → bảng issues
  → epic-alert-service.ts  (quyền xem, dữ kiện Epic: tên, PM/SM, ngày)
  → scoring/ (score-epic.ts, rules/*, projection.ts)    → verdict, badge
  → epic-alert-rows-service.ts + epic-row-geometry.ts   → EpicAlertRowPhased
  → epic-alert-row-cache-service.ts                     → bảng epic_alert_row_cache
  → epic-alert-row-cache-query-service.ts               (lọc, phân trang, đếm bằng SQL)
  → api/epic-alerts-15/route.ts  (+ epic-mark-service.ts đọc live bình luận/ẩn)
  → page.tsx
```

API có 2 chế độ (xem `route.ts`):

- **`mode: 'paged'`** (đa số request): đọc `epic_alert_row_cache`, lọc/phân trang trên server.
- **`mode: 'full'`**: khi có bộ lọc ngày nâng cao, xem layer cũ (`asOfDate`), đổi "Phạm vi dữ liệu cho TTM" khác mặc định,
  hoặc cache chưa có. Tính lại live bằng `getEpicAlertRowsForDisplay`, trình duyệt tự lọc. Chậm hơn nhiều.

Sửa logic lọc phải sửa **cả hai** chế độ: SQL trong `epic-alert-row-cache-query-service.ts` và hàm lọc phía client
(`matchesAlertFilter` trong `epic-row-verdicts.ts`, `matchesPmSmFilter` trong `epic-pm-sm-assignment.ts`).

## Sửa gì ở đâu

| Muốn sửa | File chính |
|---|---|
| Cột, ô, icon, bộ lọc trên màn hình | `page.tsx`, `epic-alerts-15.css`, `src/components/epic-alerts/*` |
| Tên Epic, PM/SM, ngày, dải màu (stripe) của dòng | `epic-alert-rows-service.ts`, `epic-row-geometry.ts`, `epic-alert-service.ts` |
| Ngân sách TTM-CNTT/E2E trên cột Epic (dòng `ttm-project-tag`, format `TTM-CNTT/E2E: {x}/{y} ngày.` — REQ-20261130-02) | `page.tsx` (render từ `ttmCnttTargetWorkingDays` / `ttmE2eTargetWorkingDays` của `EpicAlertRowPhased`) |
| Text badge "Sai lệch dữ liệu" (REQ-20261130-03): R8 hiển thị `R8 — R4G Date sớm`, R11 hiển thị `R11 — Lỗi Kế hoạch ngoại lệ` | `src/lib/scoring/catalog.ts` (`label` của badge `ANOMALY_R8_...` / `ANOMALY_R11_...` — nguồn single source; **không** đổi `name` rule trong `data-quality.ts` để không phá `alert-logic-summary.test.ts`) |
| Title popup Thông tin Epic (REQ-20261130-05): dòng 1 `Thông tin epic {key}` đậm; dòng 2 (not bold, không truncate) `{Phân loại Epic} . TTM-CNTT/E2E: {x}/{y} . Start date: {dd/mm/yyyy} -> R4G Date mục tiêu {dd/mm/yyyy}`; thiếu combo chỉ hiện dòng 1; `{baseline R4G}` = `displayedRow.targetR4gDate` (Scoring Service `derived.cnttTargetDate` — `issues.target_r4g_date` NULL mọi dòng) | `src/components/epic-mark/EpicMarkModal.tsx` (title 2 dòng: dòng 1 `truncate` đậm, dòng 2 `block whitespace-normal font-normal` từ combo), `src/lib/epic-browser-service.ts` (`EpicBrowserSummary.targetR4gDate` — mapping `displayedRow?.targetR4gDate ?? issues.target_r4g_date`) |
| Toggle "Giao việc To do/Done" trong popup Thông tin Epic (REQ-20261130-05): chỉ hiện khi Epic **đã dựng cờ giao việc** (≥1 comment = đã giao việc bằng comment); Epic chưa giao việc (0 comment) thì ẩn toggle | `src/components/epic-mark/EpicMarkModal.tsx` (bọc `TaskSwitch` bởi `payload.comments.length > 0`) |
| Cột Scoring thu gọn (đủ rộng 2 badge/dòng, badge dư xuống dòng) — REQ-20261130-04 | `src/app/epic-alerts-15/epic-alerts-15.css` (`.ttm-comment-badge-list` width 140px), `src/lib/epic-comment-groups.ts` (`packCommentBadges`/`listEpicCommentBadges` `maxRowUnits` 28) |
| Bảng dùng hết chiều ngang (không thanh trượt ngang) ở chế độ mặc định (thu gọn T0/T1/PENTEST) — REQ-20261130-04 | `page.tsx` (biến `compact = collapsedColumns.size > 0` — bật `ttm-table-compact` fluid khi bất kỳ cột gấp nào; chỉ "Mở rộng cột" mới quay lại `min-w-[1200px]` + trượt ngang) |
| "Đạt"/Fail, badge, cảnh báo | `src/lib/scoring/rules/*`, `catalog.ts`, `registry.ts` (không sửa ở màn hình) |
| Ý nghĩa bộ lọc "Lỗi/cảnh báo" | `epic-row-verdicts.ts` + SQL tương ứng trong `epic-alert-row-cache-query-service.ts` |
| Thứ tự sắp xếp | `epic-alert-sort-rules.ts` (cả SQL lẫn `compareEpicListRows`) |
| Quyền xem dữ liệu, "Quyền xem" bổ sung, "Xem dưới quyền" | `epic-alert-service.ts` (`resolveAccessScope`), `user-view-grants-service.ts`, `view-as-user-service.ts`, `buildAccessScopeClause` |
| Bình luận, ẩn Epic, giao việc, popup Thông tin Epic (bấm Epic key / ô Review mở `EpicMarkModal`, gồm cả công tắc `BlackListSwitch` "Epic ngoại lệ", tab Scoring / Duyệt Epic / Giải trình Fail TTM / **TTM Calendar** — `TtmCalendarTab` tái sử dụng timeline TTM Calculator) | `epic-mark-service.ts`, `src/components/epic-mark/*`, `epic-browser-service.ts` |
| Tham số URL của bộ lọc | `epic-alert-filter-params.ts`, `parseCacheFilters` trong `route.ts` |
| Kiểu dữ liệu dòng / response | `src/lib/epic-alert-types.ts` (`EpicAlertRowPhased`, `EpicAlertPhasedResponse`) |

## Xuất dữ liệu (XLSX / PDF) — REQ-20261126-01

Nút "Xuất Dữ Liệu" (trước nút "Mở rộng cột") mở popup menu 2 lựa chọn **Xuất XLSX** / **Xuất PDF** (component
dùng chung `src/components/ui/PopupMenuButton.tsx`: popup dưới nút, z-index cao nhất qua `createPortal`
+ `position: fixed`, tự clamp trong viewport). Nút mờ khi **không chọn project nào** (`projectFilters.length === 0`,
không cho xuất toàn bộ phạm vi) **hoặc chọn >3** (`projectFilters.length > 3`) — tooltip "Chọn 1 đến 3 project
để xuất dữ liệu".

- **Dữ liệu** lấy từ **`GET /api/epic-alerts-15/export`** (server-side, xử lý cả 2 mode như list API):
  - Không advanced filter → đọc `epic_alert_row_cache` toàn tập (tái dùng `buildFilterClause`), không phân trang.
  - Có advanced filter → `getEpicAlertRowsForDisplay` + lọc client-side bằng `filterFullModeRows`
    (`src/lib/epic-row-export.ts`) — khớp đúng bộ lọc màn hình.
  - Mỗi row được enrich thêm (từ phiên bản mới nhất trong `issues`) **`epicRealStartDate`** (`issues.epic_real_start_date` — cột
    "Actual Start date") và **`requestType`** (`issues.request_type` — cột "Loại Epic").
  - Trả `{ rows, viewIssueBaseUrl, exportedAt, projectNames, dataLayerDate }`.
- **Client tạo file**: `src/app/epic-alerts-15/page.tsx` (`handleExport`) sort bằng `sortExportRows`
  (Dự án A-Z, Epic key prefix A-Z, số lớn→nhỏ) rồi map bằng `exportRowFields`, dựng XLSX (**`exceljs`** — dùng
  `workbook.addWorksheet` + `addRow` + `mergeCells` + `xlsx.writeBuffer`; **không dùng `xlsx`/SheetJS** vì bản
  npm 0.18.5 có CVE prototype pollution/ReDoS bị quét bảo mật ngân hàng chặn) / PDF (`jspdf` + `jspdf-autotable`,
  landscape) — cả hai đều dynamic-import để chỉ tải khi bấm xuất.
- **PDF tiếng Việt**: jsPDF font chuẩn không có glyph tiếng Việt → nhúng font **Roboto (OFL)** cover tiếng Việt
  (Regular + Bold, base64 trong `src/lib/epic-pdf-fonts.ts`, sinh một lần từ `@expo-google-fonts/roboto` — gói đã gỡ khỏi dependencies 26/11, cách sinh lại ghi ở đầu file), dùng
  `doc.addFileToVFS` + `doc.addFont('Roboto','normal'|'bold')`, `setFont('Roboto','bold')` cho title, và
  `styles.font`/`headStyles.font = 'Roboto'` trong autoTable. Title = tên dự án + ngày dữ liệu.
- Cột Pass TTM là **text** (Pass/Fail TTM-CNTT, Pass/Fail TTM-E2E) — không icon; Epic key có link Jira khi
  `viewIssueBaseUrl` không rỗng.
- Các cột baseline (Start-E2E, Start-Date, Design, Dev, Test Pentent, R4Golive, Due date) từ
  `stages.*.baselineDate`; cột ngày thực tế (Actual Start date, Jira R4Golive, Jira Due date) từ
  `epicRealStartDate`, `r4gDate`, `dueDate`.
- **Bố cục cột (REQ-20261126-03)** khai báo một chỗ trong `EXPORT_HEADERS` (`epic-row-export.ts`), mỗi cột mang cờ
  `pdf` / `xlsxHidden` / `filter` / `headerTone`; file XLSX/PDF dựng bằng helper dùng chung
  `src/lib/table-export-client.ts` (`exportTable`, cũng dùng cho TTM Calculator):
  - Thứ tự: Dự án | Epic key | Epic summary | Loại Epic (mô tả) | PM/SM | Scoring | Pass TTM | **Loại Epic** | **Req level** |
    Status | **TTM-CNTT** | **TTM-e2e** | Current phase | Start-E2E … Due date | Jira R4Golive | Jira Due date.
  - **Loại Epic** = Loại yêu cầu thô trong Jira (`requestType` = `issues.request_type`, vd "Cải tiến", "Tính năng mới", "Sản phẩm" —
    **không** phải mã gộp `CT-Lv12`), **Req level** = `requirementLevel` thô — 2 cột riêng để sort/lọc.
    **TTM-CNTT / TTM-e2e** = ngân sách ngày làm việc (`ttmCnttTargetWorkingDays` / `ttmE2eTargetWorkingDays`), ô **số**
    trong XLSX; = 0 (không có cơ sở tính) → bỏ trống (`exportBudgetCell`).
  - **PDF** bỏ cột Scoring và Loại Epic (mô tả). **XLSX** giữ 2 cột đó nhưng **ẩn** (user unhide được).
  - XLSX có **AutoFilter** ở header của Loại Epic / Req level / Status — Excel chỉ cho 1 vùng AutoFilter liền nhau mỗi
    sheet nên 3 cột này phải đứng cạnh nhau (`xlsxAutoFilterColumns` throw nếu không liền). Header Start-E2E…Due date nền
    **xanh lá**, Jira R4Golive / Jira Due date nền **vàng pastel**, còn lại xanh dương (áp cho cả PDF); 2 dòng đầu được freeze.

## Bảng DB

- Đọc: `issues`, `import_batches`, `projects`, `users`, `user_projects`, `user_domains`, `user_project_components`,
  `epic_alert_row_cache`, `epic_comments`, `epic_hidden_by_users`, `epic_task_status`.
- Ghi (từ màn hình): `epic_comments`, `epic_hidden_by_users`, `epic_task_status`.
- Ghi (khi tạo lại cache): `epic_alert_row_cache`. `row_data` (jsonb) chứa nguyên `EpicAlertRowPhased`; các cột còn lại là bản sao để lọc/sắp xếp bằng SQL.

## Contract

- `EpicAlertRowPhased`, `EpicAlertPhasedResponse` (`epic-alert-types.ts`) — dùng chung với TTM Dashboard, báo cáo, MCP.
- Tham số query của `GET /api/epic-alerts-15` — TTM Dashboard 2 tạo deep link theo các tham số này.
- Cột của `epic_alert_row_cache` — nhiều service khác đọc trực tiếp (xem "Phụ thuộc chéo").

## Cache và khi nào phải tạo lại

- `refreshDerivedCaches` (`daily-cache-service.ts`) dựng lại `epic_alert_row_cache` và các cache dẫn xuất khác.
  Tự chạy sau khi import CSV và lần đầu trong ngày; các thao tác lưu cấu hình khác chỉ đánh dấu cache cũ, admin bấm "Tạo lại cache".
- Đổi cách tính dòng hoặc rule → tăng `SCORING_CODE_VERSION` (`src/lib/scoring/registry.ts`). Cache mang phiên bản cũ hơn sẽ bị coi là lỗi thời (`isRowCacheCodeOutdated`).
- Thêm trường vào `EpicAlertRowPhased`: dữ liệu cũ trong `row_data` không có trường đó cho tới khi tạo lại cache. Code đọc phải chịu được giá trị thiếu.

## "Epic extra day(s)" (`epic_extra_day`) — REQ-20261130-06

- `issues.epic_extra_day INTEGER` (cột crawl `Epic_Extra_Day`, 01/12/2026): số ngày làm việc cộng thêm
  vào **ngày kết thúc THỰC TẾ** (r4g_date / e2e end) rồi mới so với **Target cũ**, trong đánh giá
  pass/fail TTM-CNTT (QLDA) & TTM-E2E. NULL/0 = không nới thời hạn (hành vi như cũ). **Không dời
  Target hiển thị** (`cnttTargetDate`/`e2eTargetDate` giữ nguyên).
- Chủ sản phẩm chủ đích chọn hướng **dời ngày kết thúc literal**: so `(r4gDate/end + extra wd) > target`
  → FAIL (khi extra>0, ngay cả epic đúng hạn có extra_day sẽ FAIL vì `r4gDate + extra` vượt target — đã
  nêu nghịch lý và được xác nhận).
- Luồng: CSV → `csv-parser`/`py-jira-api-adapter` (`epicExtraDay`) → `import-service` (`epicExtraDayToInt`
  validate số nguyên ≥ 0) → `issues.epic_extra_day` → `scoring-facts-service` → `EpicFacts.epicExtraDay`
  → `derive.ts` (`DerivedMetrics.epicExtraDay`) → rule `ttm-cntt`/`ttm-e2e` dùng `addWorkingDaysIfPositive`.
- Hiển thị: Quản trị epic — khi `extra > 0` hiện `(+N)` ở mốc cuối stripe thực tế TTM-CNTT/TTM-E2E
  (`ttm-strip-extra`) và cột R4GOLIVE (`actualDateSuffix`); stripe TTM-CNTT/TTM-E2E ép màu đỏ khi
  `extra > 0` và verdict FAIL. Popup Thông tin epic — dòng `Epic extra day(s)` ngay dưới `R4G Date`
  (hiện cả khi = 0) + `(+N)` sau giá trị R4G Date khi extra > 0.
- **Bump `SCORING_CODE_VERSION`** vì thay đổi quy tắc chấm điểm → phải tạo lại cache.

## Test

- `src/lib/scoring/__tests__/projection.test.ts`, `scoring.test.ts`, `rule-groups.test.ts` — verdict ghi lên dòng.
- `src/lib/__tests__/epic-row-geometry.test.ts`, `epic-list-sort.test.ts`, `epic-pm-sm-assignment.test.ts`,
  `epic-mark-format.test.ts`, `epic-comment-groups.test.ts`, `epic-scoring-notes.test.ts`, `user-view-grants.test.ts`, `view-as.test.ts`.
- Chưa có test cho SQL của `epic-alert-row-cache-query-service.ts` (lọc/phân trang): phải kiểm tra bằng test thông luồng.

## Phụ thuộc chéo

Đọc `epic_alert_row_cache` hoặc `getEpicAlertRowsForDisplay`: TTM Dashboard 2 (`ttm-dashboard-2-cache-service.ts`,
`ttm-dashboard-summary-service.ts`, `ttm-dashboard-trend-service.ts`), TTM-Index toàn công ty (`ttm-index-global-cache-service.ts`),
Báo cáo bắt đầu sớm (`early-start-report-service.ts`), Chuẩn hoá dữ liệu (`data-normalization.ts`), Epic browser,
Xoá Epic, Sao lưu DB (`db-backup-*`), Báo cáo người dùng, MCP (`mcp-server.ts`). Đổi cột/ý nghĩa cột của cache phải kiểm tra lại các nơi này.

## Bẫy đã biết

- Mọi rule đánh giá Epic nằm trong `src/lib/scoring/`; màn hình chỉ đọc kết quả qua `epic-row-verdicts.ts` (quyết định 2026-10-24).
- **Phân loại Epic 14 giá trị + R6** (quyết định 23/11/2026): "Loại yêu cầu" tách thành 7 loại (Cải tiến, Tính năng mới, Sản phẩm, Hệ thống mới, Quy trình, Dịch vụ, Giải pháp nền tảng). `computeEpicComplexity` (`src/lib/epic-complexity.ts`) trả về **9 tổ hợp hợp lệ** (`CT-Lv12, CT-Lv34, TNM-Lv12, TNM-Lv34, HTM-Lv34, SP-Lv34, QT-Lv34, DV-Lv34, GPNT-Lv34`) + **5 tổ hợp nhóm "Phân loại sai Epic"** (`HTM-Lv12, SP-Lv12, QT-Lv12, DV-Lv12, GPNT-Lv12`). **Tính năng mới Level 1-2 (TNM-Lv12) là hợp lệ** (bổ sung cùng ngày). **Map các giá trị legacy → SP**: `Sản phẩm/dịch vụ/quy trình mới`, `Sản phẩm mới`, `Phát triển mới` (khớp text parser). **Đã backfill** (migration `20261203`): 2.364 dòng legacy có `requirement_level` về đúng SP (level 1/2 → `SP-Lv12`, level 3/4 → `SP-Lv34`). 2.341 dòng `requirement_level` NULL / `Chưa xác định` vốn giữ `CT-Lv12` để Scoring đánh dấu thiếu level (R5), nhưng **quyết định 26/11/2026** (migration `20261205`): các dòng này là "Phân loại sai Epic" nên chuyển về đúng kết quả code là `SP-Lv12` (loại legacy → SP, level rỗng → Lv12), do R6 loại khỏi chấm Đạt/Fail — không còn R5 đánh dấu thiếu level cho nhóm này. Migration `20261206` backfill thêm các dòng chữ hoa có dấu mà `lower()` SQL (migration `20261205`) không lower được ở locale C/POSIX. `issues.epic_complexity_type` lưu đủ 14 để R6 (`rules/data-quality.ts`, tên "R6 — Phân loại sai Loại yêu cầu", `scoring-34`) phát hiện nhóm sai bằng helper thuần `isMisclassifiedEpicComplexity`. Hai bảng cấu hình `ttm_policy_configs` + `epic_status_alert_rules` nhận đủ 14 tổ hợp **và seed bộ Mặc định 20 dòng** (migration `20261202_seed_epic_complexity_valid_combos.sql`, `ON CONFLICT DO NOTHING`, copy giá trị nhóm SP). Lưu ý: dòng nhóm sai (vd `SP-Lv12`) vẫn được **seed `is_active=true`** (để hệ thống nhận diện/hiển thị Epic sai loại), nhưng UI **disable toàn bộ input + chặn nút Lưu** và API `status-alert-rules` / `ttm-policies` **từ chối (400)** lưu tổ hợp nhóm sai — tức không thể cấu hình sửa chúng, chỉ hiển thị. Đổi classification/rule → tăng `SCORING_CODE_VERSION` + tạo lại cache (mục Cache ở trên).
- **Bẫy đã biết — `translate()` không hạ được chữ hoa có dấu multi-byte** (REQ-20261130-01): migration `20261206` dùng `translate()` để hạ chữ hoa tiếng Việt, nhưng `translate()` của PostgreSQL chỉ tác động lên ký tự **1-byte ASCII** → chữ hoa có dấu ("Sản", "Hệ", "Tính", "Quy", "Dịch", "Giải") không được hạ → mọi request_type bắt đầu bằng chữ hoa có dấu rơi vào `ELSE 'CT'` và lưu sai `CT-Lv34`/`CT-Lv12`, ghi đè kết quả đúng của `20261205`. Hệ quả: Epic Sản phẩm/Hệ thống mới/Quy trình/Dịch vụ level 3-4 bị tính ngân sách TTM-CNTT 25 ngày (CT) thay vì 30 ngày (SP/HTM/…). Đã sửa dữ liệu bằng `scripts/backfill-epic-complexity.ts` (gọi đúng `computeEpicComplexity`, không phụ thuộc locale; chạy trên local + supabase). **Đã sửa gốc rễ cả 5 migration** cùng dùng `translate()`/`lower()` → thay bằng chuỗi `regexp_replace` strip-diacritics (7 nhóm ký tự có dấu) + `lower()` ASCII + gom khoảng trắng, locale-independent trên mọi DB: `20260908c`, `20261201`, `20261204` (+ `.down`), `20261205`, `20261206` — đã test toàn bộ SQL trên DB local (bảng tạm, rollback) map đúng chữ hoa có dấu. **Lưu ý khi viết migration backfill complexity**: không dùng `translate()` (lỗi multi-byte) cũng không chỉ dựa `lower()` (lỗi locale C/POSIX); nếu viết SQL thì dùng chuỗi `regexp_replace` strip-diacritics ở trên, hoặc dùng lại hàm code qua script Node (`scripts/backfill-epic-complexity.ts`).
- Rule "Từ chối import" nằm ở `src/lib/import-admission-rules.ts`, không đưa vào scoring (quyết định 2026-10-14).
- Icon theo mục "Icons standard" trong `AGENTS.md` (`Warning`, `ArrowSquareOut`, `ArrowBendUpRight`/`CheckCircle`, `Checks`...).
- `/epic-in-po`, `/epic-alerts` đã bỏ (2026-10-11), chỉ còn redirect trong `next.config.ts`.
- Tên Epic hiển thị đúng như trong `issues.issue_name`. Màn hình không che dữ liệu; nếu thấy tên bị che (`***`) thì nguồn là dữ liệu crawl/import.
- Xuất dữ liệu: route `/api/epic-alerts-15/export` phải chọn tập Epic giống hệt API danh sách (cache khi `hasCache` và không có bộ lọc nâng cao, `newFailScope` ở cả hai nhánh); mọi dữ kiện đọc thêm từ `issues` phải theo `asOfDate`.
- Dropdown lọc: dùng `SearchableMultiSelect` (gõ để tìm, A-Z, `pinnedValues`). Giá trị "Nhận xét" mới phải khai ở `ALERT_FILTER_OPTIONS` và `FILTER_PRESETS` (SQL paged và lọc full mode cùng đọc). CSS nhóm ghim có ở cả `ttm-shared.css` và `epic-alerts-15.css`.
- Cột "#" và cột EPIC cùng sticky: `left` của EPIC = `--ttm-col-index-width` (36px); đổi bề rộng cột # thì đổi cả hằng 1072px của chế độ compact.
