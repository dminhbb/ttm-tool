# 15 — Báo cáo Epic, MCP Server và SSO/API Key

> File mới (chưa từng có trong bộ BRD 00-14) — tài liệu hoá 3 mảng đã build xong trong code nhưng
> chưa có source of truth dạng BRD: màn hình **Báo cáo Epic**, **MCP Server** (kết nối AI chatbot),
> và **SSO/API Key** (TTM Monitor đóng vai trò SSO Provider cho ứng dụng khác). Cả 3 đều KHÔNG nằm
> trong phạm vi MVP1 gốc — là tính năng bổ sung sau này (migration `2026090x`-`2026091x`).

## 1. Báo cáo Epic (`/reports`)

Route mới, mục đầu tiên trong nhóm "Giám sát" trên sidebar — mở cho **mọi role đã đăng nhập**
(`requireUser`, không giới hạn role trong route handler). Feature key `epic_reports` (category
`VIEW_ONLY`) được thêm vào Ma trận phân quyền qua `20260909_add_epic_reports_permission.sql` (xem
`08-data-model.md` §14). Từ 2026-10-05 quyền **Xem** của ma trận có hiệu lực: bỏ tick Xem `epic_reports`
của một role thì trang `/reports` và API `/api/reports` bị chặn với role đó (`src/proxy.ts`,
`src/lib/feature-access.ts`); nếu còn tick thì "đăng nhập là xem được" theo phạm vi dữ liệu.

Khác với Dashboard (gộp nhiều dự án theo tỷ lệ %), đây là báo cáo **theo đúng 1 dự án** tại một thời
điểm, dùng để tra cứu/in ấn/đối chiếu theo lớp dữ liệu:

- Bộ lọc: Dự án (bắt buộc, chọn 1), Domain, Component, khoảng ngày (Epic tạo mới từ/Epic start từ/
  Epic golive sau), và chọn **1 ngày** trong các ngày được giữ chi tiết (30 ngày import gần nhất + ngày làm việc cuối mỗi tuần;
  `getReportLayerDates()`, `src/lib/reports-service.ts`): báo cáo hiển thị **trạng thái của mọi Epic của dự án tại ngày đó**
  (tham số `stateDate`; báo cáo so sánh dùng `compareStateDate`).
- Engine tính toán dùng lại nguyên vẹn — **không** viết công thức riêng: mỗi Epic của báo cáo được chấm
  bằng `scoreEpic` của Epic Scoring Service (`src/lib/scoring`, ngữ cảnh từ `loadScoringContext`) — cùng
  verdict với mọi màn hình Epic (engine legacy `evaluateIssueCompliance`/`evaluateEpicDataAnomaly` đã gỡ 24/10/2026).
- Kết quả gộp Epic của dự án vào **6 danh sách**: (1) Released trong giai đoạn lựa chọn, (2) Đạt
  TTM-CNTT và TTM-E2E, (3) Fail TTM-CNTT và TTM-E2E, (4) In PO (To Do, In PO), (5) Sai lệch dữ liệu
  (xem `03-mvp1-working-days-alert-rules.md` §4.5), (6) Pending.
- Mỗi dòng Epic có thể bấm mã để mở popup Duyệt Epic hoặc mở thẳng Epic trên Jira ở tab mới.

API: `GET`/`POST /api/reports` (`requireUser`, không giới hạn role thêm).

## 2. MCP Server — kết nối AI chatbot

Cho phép AI chatbot bên ngoài (Claude, ChatGPT, Gemini, Copilot...) kết nối tới TTM Monitor qua
**MCP (Model Context Protocol)**, tra cứu dữ liệu bằng hội thoại thay vì vào giao diện. Nguyên tắc
thiết kế quan trọng nhất: **mọi tool MCP gọi lại đúng service layer đang phục vụ UI**
(`getEpicAlertRowsForDisplay`, `getDashboardData`, `getEpicBrowserRoot`, `listProjects`, `listDomains`,
`listHolidays`, `listTtmPolicies`, `getReportLayerDates`) — không truy vấn DB riêng — nên kết quả
trả cho AI chatbot luôn tôn trọng đúng RBAC của người dùng đang kết nối, không phải một lớp quyền
song song có thể lệch pha với UI.

### 2.1. Bật/tắt & endpoint

- Bảng singleton `mcp_settings.is_enabled` — cấu hình tại modal "Quản trị hệ thống" (sidebar, chỉ
  SUPERADMIN) → tab **MCP Server**. Tắt là chặn toàn bộ truy cập MCP ngay lập tức kể cả token còn
  hiệu lực (`GET/PUT /api/admin/mcp-settings`).
- Endpoint duy nhất `POST`/`GET`/`DELETE /api/mcp` (`src/app/api/mcp/route.ts`), dựng bằng
  `WebStandardStreamableHTTPServerTransport` của `@modelcontextprotocol/sdk` — tạo `McpServer` mới
  hoàn toàn cho **mỗi HTTP request** (`buildMcpServer`, `src/lib/mcp-server.ts`), không giữ session
  giữa các lần gọi, vì hạ tầng serverless (Vercel) không giữ tiến trình sống liên tục và các request
  khác nhau có thể thuộc về user khác nhau.
- 2 endpoint `.well-known` (`/oauth-protected-resource`, `/oauth-authorization-server`) công bố
  metadata OAuth để client tự động dò cấu hình kết nối (bắt buộc theo spec MCP cho luồng OAuth).

### 2.2. Xác thực — 2 cách song song

1. **Personal Access Token (PAT)** — người dùng tự tạo tại menu avatar → "Thông tin cá nhân"
   (`PersonalAccessTokensPanel.tsx`, API `/api/mcp-tokens`), đặt tên gợi nhớ. Giá trị token thật
   (tiền tố `ttm_mcp_`) chỉ hiển thị **đúng 1 lần** lúc tạo — bảng `mcp_access_tokens` chỉ lưu bản
   băm SHA-256 (`token_hash`), không thể lấy lại giá trị gốc. Có thể thu hồi (`revoked_at`) bất kỳ
   lúc nào. Client dùng header `Authorization: Bearer <token>`.
2. **OAuth 2.0 Dynamic Client Registration + PKCE** — dành cho AI chatbot có thể tự đăng ký client
   mà không cần người dùng copy token thủ công: `/api/mcp/oauth/register` (RFC 7591) →
   `/authorize` → `/consent` → `/token`, lưu tại `mcp_oauth_clients`/`mcp_oauth_authorization_codes`.
   `mcp_oauth_authorization_codes.client_id` **không phải FK cứng** vì có thể là URL tới một Client
   ID Metadata Document thay vì một `client_id` nội bộ.

`verifyMcpAccessToken()` (`src/lib/mcp-service.ts`) resolve bearer token thành user còn active; token
không hợp lệ/đã thu hồi/user đã inactive đều trả `401` kèm header `WWW-Authenticate` trỏ tới
`oauth-protected-resource` (theo đúng spec MCP để client tự khởi động lại luồng OAuth nếu cần).

### 2.3. Danh sách tool (registerTool trong `buildMcpServer`)

| Tool | Chức năng | Giới hạn role |
|---|---|---|
| `list_epic_alerts` | Danh sách Epic (dữ liệu màn Quản trị Epic) + mức cảnh báo (NONE/EARLY/LATE/FAIL), lọc theo dự án/mức cảnh báo/từ khoá và `nhanXet` (bộ lọc "Nhận xét" — gồm các tiêu chí phễu L01…L05bb của TTM Dashboard 2; `includeCancelled`), tối đa 200 dòng | Theo RBAC dự án của user gọi |
| `get_epic_detail` | Chi tiết 1 Epic theo `epicKey` | Theo RBAC dự án của user gọi |
| `get_dashboard_summary` | **Tên cũ** của `get_ttm_dashboard` (màn Dashboard cũ đã gỡ 11/10/2026) — trả đúng số liệu TTM Dashboard 2, nhận `projectKeys` | Theo RBAC dự án của user gọi |
| `list_projects` | Danh mục dự án | Chỉ `ADMIN`/`SUPERVISOR`/`SUPERADMIN` |
| `list_domains` | Danh mục domain | Chỉ `ADMIN`/`SUPERVISOR`/`SUPERADMIN` |
| `list_holidays` | Danh mục ngày nghỉ, lọc theo năm | Chỉ `ADMIN`/`SUPERVISOR`/`SUPERADMIN` |
| `get_ttm_policies` | Toàn bộ tiêu chí Time to Market đang active | Chỉ `SUPERVISOR`/`SUPERADMIN` |
| `calculate_ttm_baseline` | Baseline các khâu của Epic giả định (REQ-20261212-03), cùng kết quả với màn TTM Calculator: nhận `inputs` (≤ 50 bộ `requestType`, `requirementLevel`, `startDate`), trả JSON `ketQua` (Loại yêu cầu, Requirement level, Start date, `thoiGianTtmCntt`, `cacPha` DESIGN/DEV/TEST/Pentest & Change, `ngayR4gDuKien`, `ngayGoliveDuKien`) + `khongTinhDuoc`; không bộ nào tính được → chuỗi `Không có kết quả tính toán. {lỗi}` | Theo quyền Xem màn TTM Calculator |
| `list_report_filters` | Danh mục domain/dự án/component/lớp dữ liệu — hỗ trợ hỏi sâu kiểu Báo cáo Epic | Mọi role đã xác thực |
| `get_alert_logic` | Nội dung popup "Logic cảnh báo" dạng dữ liệu (badge + công thức, Rule object, nhóm rule đang áp dụng, chỉ số); `get_ttm_dashboard` từ 27/10/2026 trả thêm widget "Thiếu lý do" (khâu fail / chịu TN chính, tỷ lệ trên Epic Fail, số theo từng dòng breakdown) | Mọi role đã xác thực |
| `get_ttm_dashboard` | Số liệu màn **TTM Dashboard 2** (`/ttm-dashboard-2`) từ 2026-10-05 (trước đó là TTM dashboard `/dashboard-new`, đã gỡ 11/10/2026): phễu L01…L05bb, chỉ số TTM-CNTT (QLDA)/(QA), TTM-E2E (tập đang xem + toàn công ty), widget Fail / Chậm tiến độ / Sai lệch dữ liệu / Chờ golive / Giải trình Golive, breakdown theo chiều; lọc theo dự án/domain/PM-SM/đơn vị yêu cầu. Dùng chung cache và hàm tính của màn hình (`src/lib/ttm-dashboard-2-summary-service.ts`). Danh sách Epic sau mỗi con số: `list_epic_alerts` + `nhanXet` | Theo RBAC dự án của user gọi |
| `search_product_docs` | Tìm kiếm (không phân biệt dấu) trong Tài liệu sản phẩm (`public/docs/product-guide.html`, chia theo mục h2/h3) — hỏi đáp chức năng, rule cảnh báo & tính toán | Mọi role đã xác thực |
| `get_product_doc_section` | Đọc đầy đủ 1 mục Tài liệu sản phẩm theo số mục; bỏ trống = mục lục | Mọi role đã xác thực |

**Ma trận phân quyền áp dụng cho MCP (2026-10-08, `mcp-server.ts` v1.3.0; sửa 2026-10-09, v1.3.1).** Mỗi tool gắn với (các)
chức năng của ma trận có màn hình hiển thị cùng dữ liệu — bảng `MCP_TOOL_FEATURES` trong
`src/lib/feature-access.ts`. Role bị bỏ quyền Xem trên **mọi** chức năng của tool thì tool trả thông
báo từ chối (`isError`) thay vì dữ liệu; chỉ thu hẹp, điều kiện role ở cột "Quyền" vẫn áp dụng trước.
Mọi tool đăng ký qua wrapper `registerTool`: kiểm tra role của tool (`MCP_TOOL_ROLES`) **trước**, rồi tới
ma trận, rồi mới chạy handler — nên role vốn không được dùng tool nhận đúng thông báo về role, không bị
hướng dẫn đi xin quyền Xem. `registerTool` chỉ nhận tên thuộc `McpToolName`, nên tool chưa khai báo trong
`MCP_TOOL_FEATURES` không biên dịch được (`tsc`). Đọc ma trận qua `getViewDeniedFeatureKeySet`
(cache 15 giây / instance); đọc lỗi thì fail-open về kiểm tra role, giống proxy.

| Tool | Feature key cần còn quyền Xem |
|---|---|
| `get_ttm_dashboard` | `ttm_dashboard_2` |
| `list_epic_alerts` | `epic_alerts_15` |
| `get_epic_detail` | một trong các màn mở được Duyệt Epic: `epic_alerts_15`, `epic_reports` |
| `get_dashboard_summary` | `ttm_dashboard_2` (cùng cổng với `get_ttm_dashboard`) |
| `search_product_docs`, `get_product_doc_section` | `product_docs` |
| `list_report_filters` | `epic_reports` |
| `get_alert_logic` | `help_alert_logic` |
| `list_projects` / `list_domains` / `list_holidays` / `get_ttm_policies` | `projects` / `domains` / `general_settings` / `status_alert_rules` |
| `calculate_ttm_baseline` | `ttm_calculator` |

Mỗi lần gọi tool thành công gọi `recordMcpAccessEvent(userId, tokenId)`: cộng dồn
`mcp_access_daily_stats` (theo user/ngày, tự dọn sau 90 ngày) và cập nhật `last_used_at` của token.
Tab MCP Server hiển thị lại: Token đã cấp, Lượt truy cập tuần này, Token đang active, Top 5 user
90 ngày gần nhất (`getMcpUsageSummary()`).

## 3. SSO & API Key — TTM Monitor làm SSO Provider

**Chiều ngược lại** với việc TTM Monitor tự đăng nhập qua AD Server/Keycloak (vẫn là hạng mục
roadmap tương lai — xem `01-product-overview.md`/`05-auth-rbac-user-management.md`): ở đây **TTM
Monitor cấp danh tính cho một ứng dụng nội bộ khác**, cho phép ứng dụng đó lấy hồ sơ (email, họ tên,
role) của user đang đăng nhập TTM Monitor mà không cần đăng nhập lại lần hai.

### 3.1. API Key (đóng vai trò client_id)

SUPERADMIN cấp tại modal "Quản trị hệ thống" → tab "Quản lý API key" (`ApiKeysPanel.tsx`, API
`/api/admin/api-keys`): mỗi key gồm `key_name`, `app_name`, chuỗi `api_key` UNIQUE (dùng làm
`client_id`), cờ `is_active`, cờ `is_unlimited` hoặc khoảng ngày hiệu lực `valid_from`/`valid_to`.
`validateSsoClient()` (`src/lib/sso-service.ts`) kiểm tra đủ 3 điều kiện trên trước khi cho phép
dùng key trong luồng authorize.

### 3.2. Luồng Authorization Code (hết hạn 5 phút, dùng 1 lần)

1. Ứng dụng ngoài điều hướng user tới `/sso/authorize?client_id=<api_key>&redirect_uri=<url>` (có
   thể kèm `state`) trên TTM Monitor.
2. Trang `sso/authorize` (`src/app/sso/authorize/page.tsx`) gọi `GET /api/sso/verify-client` để
   kiểm tra `client_id` hợp lệ, và `GET /api/auth/me` để biết user đã đăng nhập TTM Monitor hay
   chưa; nếu chưa đăng nhập, yêu cầu đăng nhập trước khi tiếp tục.
3. User xác nhận → `POST /api/sso/authorize` gọi `generateAuthorizationCode()`, sinh mã dùng-một-lần
   (tiền tố `ttm_ac_`, lưu vào `sso_auth_codes`, hết hạn `CURRENT_TIMESTAMP + 5 phút`), rồi điều
   hướng về đúng `redirect_uri` kèm mã này (và `state` nếu có).
4. Ứng dụng ngoài đổi mã lấy hồ sơ user bằng `POST /api/sso/token` (body `code` + `api_key`/
   `client_id`, hoặc header `X-API-Key`) → `exchangeCodeForUser()` trả `{ appName, user: { id,
   email, fullName, role } }`. Mã chỉ đổi được đúng 1 lần (`is_used`); đổi lại lần 2 trả lỗi
   `CODE_ALREADY_USED`. Các lỗi khác: `INVALID_API_KEY`, `CODE_NOT_FOUND`, `CODE_EXPIRED`,
   `USER_INACTIVE`, `CLIENT_INACTIVE`.

**Lưu ý quan trọng:** trường `accessToken` trong phản hồi `/api/sso/token` chỉ là chuỗi định danh
tham khảo (ghép `Date.now()` + user id), **không phải** một token TTM Monitor có thể xác minh lại
được sau đó — ứng dụng ngoài phải tự quản lý phiên đăng nhập riêng của họ sau khi nhận hồ sơ user,
không được dùng lại chuỗi này như một bearer token có giá trị xác thực.

Trang `/sso-demo` (kèm `POST /api/sso-demo/callback`) minh hoạ đầy đủ luồng trên từ phía một ứng
dụng khách mẫu — dùng để test cấu hình trước khi tích hợp app thật.
