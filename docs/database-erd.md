# TTM Monitor — ERD & từ điển dữ liệu

> Sinh tự động bởi `scripts/db-schema-export.js` từ local (PostgreSQL 15.3), 2026-12-11.
> Không sửa tay: cấu trúc đọc từ CSDL, phần mô tả lấy từ `scripts/db-schema-catalog.json`. File cài đặt tương ứng:
> `db/install/ttm-monitor-schema.sql`. Tài liệu sản phẩm chương 5 dùng cùng nguồn.

**89 bảng** trong schema `public`, **81 khoá ngoại**, 4 hàm, 4 trigger. Sơ đồ Mermaid hiển thị trực tiếp trên GitHub / GitLab / VS Code (Markdown Preview Mermaid). Ký hiệu: `PK` khoá chính, `FK` khoá ngoại, `UK` duy nhất; quan hệ `||--o{` = một – nhiều (FK bắt buộc), `|o--o{` = không/một – nhiều (FK cho phép NULL), `||--o|` = một – một (FK cũng là khoá chính / duy nhất của bảng con).

## Mục lục

1. [Xác thực & phân quyền](#1-xác-thực-phân-quyền) — 13 bảng
2. [Domain & Dự án](#2-domain-dự-án) — 3 bảng
3. [Quản lý dự án (PMS — expand-only)](#3-quản-lý-dự-án-pms-expand-only) — 5 bảng
4. [Import & Issue](#4-import-issue) — 5 bảng
5. [Cấu hình TTM, lịch & phạm vi](#5-cấu-hình-ttm-lịch-phạm-vi) — 12 bảng
6. [Epic Scoring Service](#6-epic-scoring-service) — 5 bảng
7. [Lịch sử & snapshot](#7-lịch-sử-snapshot) — 1 bảng
8. [Cache dữ liệu dẫn xuất](#8-cache-dữ-liệu-dẫn-xuất) — 10 bảng
9. [Cấu hình hệ thống](#9-cấu-hình-hệ-thống) — 5 bảng
10. [Popup & Banner thông báo](#10-popup-banner-thông-báo) — 7 bảng
11. [Bản tin](#11-bản-tin) — 5 bảng
12. [Change log (Release Notes)](#12-change-log-release-notes) — 1 bảng
13. [SSO, API Key, token import & MCP Server](#13-sso-api-key-token-import-mcp-server) — 8 bảng
14. [Nhật ký & thống kê sử dụng](#14-nhật-ký-thống-kê-sử-dụng) — 4 bảng
15. [Góc Pet (game)](#15-góc-pet-game) — 5 bảng
16. [Danh sách khoá ngoại](#16-danh-sách-khoá-ngoại)

## 1. Xác thực & phân quyền

```mermaid
erDiagram
    users {
        int id PK
        varchar email UK
        varchar full_name
        varchar password_hash
        varchar role
        boolean is_active
        timestamptz last_login_at
        timestamptz created_at
        timestamptz updated_at
        boolean must_change_password
        int failed_login_attempts
        varchar badge_design_style
    }
    user_domains {
        int user_id PK, FK
        int domain_id PK, FK
    }
    user_projects {
        int user_id PK, FK
        int project_id PK, FK
    }
    user_project_components {
        int user_id PK, FK
        int project_id PK, FK
        varchar component_name PK
        timestamptz created_at
    }
    user_view_projects {
        int user_id PK, FK
        int project_id PK, FK
    }
    user_view_project_components {
        int user_id PK, FK
        int project_id PK, FK
        varchar component_name PK
    }
    user_view_epics {
        int user_id PK, FK
        varchar epic_key PK
    }
    user_view_settings {
        int user_id PK, FK
        date created_after
        date start_after
        int updated_by_user_id FK
        timestamptz updated_at
    }
    auth_sessions {
        char token_hash PK
        int user_id FK
        timestamptz expires_at
        timestamptz created_at
        boolean remember
        int view_as_user_id FK
    }
    password_reset_requests {
        int id PK
        varchar email
        varchar status
        timestamptz created_at
        timestamptz resolved_at
        int resolved_by FK
    }
    permission_features {
        varchar feature_key PK
        varchar feature_name
        varchar category
        int display_order
    }
    role_feature_permissions {
        varchar feature_key PK, FK
        varchar role PK
        boolean can_view
        boolean can_add
        boolean can_edit
        boolean can_delete
    }
    user_registration_reads {
        int reader_user_id PK, FK
        int registered_user_id PK, FK
        timestamptz read_at
    }
    domains {
        int id PK
    }
    projects {
        int id PK
    }
    domains ||--o{ user_domains : "domain_id"
    users ||--o{ user_domains : "user_id"
    projects ||--o{ user_projects : "project_id"
    users ||--o{ user_projects : "user_id"
    user_projects ||--o{ user_project_components : "user_id, project_id"
    projects ||--o{ user_view_projects : "project_id"
    users ||--o{ user_view_projects : "user_id"
    user_view_projects ||--o{ user_view_project_components : "user_id, project_id"
    users ||--o{ user_view_epics : "user_id"
    users |o--o{ user_view_settings : "updated_by_user_id"
    users ||--o| user_view_settings : "user_id"
    users ||--o{ auth_sessions : "user_id"
    users |o--o{ auth_sessions : "view_as_user_id"
    users |o--o{ password_reset_requests : "resolved_by"
    permission_features ||--o{ role_feature_permissions : "feature_key"
    users ||--o{ user_registration_reads : "reader_user_id"
    users ||--o{ user_registration_reads : "registered_user_id"
```

Bảng tham chiếu ngoài nhóm (chỉ vẽ khoá chính): `domains`, `projects`.

### `users`

Quản lý tài khoản người dùng, băm mật khẩu bcrypt. Cột `role` nhận CHECK 4 giá trị: SUPERADMIN, ADMIN, SUPERVISOR, USER.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | int (tự tăng) | không |  | PK | Mã định danh tự tăng |
| `email` | varchar(255) | không |  | UK | Email đăng nhập hệ thống (không dùng username riêng) |
| `full_name` | varchar(255) | không |  |  | Họ tên đầy đủ người dùng |
| `password_hash` | varchar(255) | không |  |  | Mật khẩu đã băm bằng bcrypt |
| `role` | varchar(20) | không |  |  | 4 vai trò cố định của hệ thống |
| `is_active` | boolean | không | true |  | Trạng thái hoạt động |
| `last_login_at` | timestamptz | có |  |  | Thời điểm đăng nhập gần nhất |
| `created_at` | timestamptz | có | CURRENT_TIMESTAMP |  |  |
| `updated_at` | timestamptz | có | CURRENT_TIMESTAMP |  |  |
| `must_change_password` | boolean | không | true |  |  |
| `failed_login_attempts` | int | không | 0 |  |  |
| `badge_design_style` | varchar(20) | không | 'list'::character varying |  |  |

- `users_badge_design_style_check`: CHECK (((badge_design_style)::text = ANY (ARRAY[('list'::character varying)::text, ('minimal'::character varying)::text])))
- `users_role_check`: CHECK (((role)::text = ANY (ARRAY[('SUPERADMIN'::character varying)::text, ('ADMIN'::character varying)::text, ('SUPERVISOR'::character varying)::text, ('USER'::character varying)::text])))
- index `idx_users_unique_username`: UNIQUE btree (split_part(lower((email)::text), '@'::text, 1))

### `user_domains`

Phân quyền nhiều-nhiều giữa User và Domain nghiệp vụ (chỉ áp dụng cho ADMIN).

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `user_id` | int | không |  | PK, FK → users(id) | `INT NOT NULL`PK (user_id, domain_id), FK `domains(id) ON DELETE CASCADE` |
| `domain_id` | int | không |  | PK, FK → domains(id) |  |

### `user_projects`

Phân quyền nhiều-nhiều giữa User và Dự án (cấp quyền full 1 dự án cho PM/SM).

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `user_id` | int | không |  | PK, FK → users(id) | `INT NOT NULL`PK (user_id, project_id), FK `projects(id) ON DELETE CASCADE` |
| `project_id` | int | không |  | PK, FK → projects(id) |  |

- trigger `trg_user_projects_sync_project_members`

### `user_project_components`

Thu hẹp phạm vi quyền dự án của PM/SM xuống chỉ những Epic có Jira Component khớp danh sách.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `user_id` | int | không |  | PK, FK → user_projects(user_id) |  |
| `project_id` | int | không |  | PK, FK → user_projects(project_id) |  |
| `component_name` | varchar(255) | không |  | PK |  |
| `created_at` | timestamptz | có | CURRENT_TIMESTAMP |  |  |

- index `idx_user_project_components_lookup`: btree (user_id, project_id)

### `user_view_projects`

**Mới 01/11/2026.** "Quyền xem" (tab trong popup Chỉnh sửa user, chỉ cho USER/ADMIN): dự án mà user được XEM thêm trong màn Quản trị Epic, ngoài phạm vi quyền thật. Epic chỉ-xem hiện kèm icon con mắt và không tính vào bất kỳ chỉ số nào; Dashboard/Báo cáo không đọc bảng này.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `user_id` | int | không |  | PK, FK → users(id) |  |
| `project_id` | int | không |  | PK, FK → projects(id) |  |

### `user_view_project_components`

**Mới 01/11/2026.** Thu hẹp một dự án trong Quyền xem xuống các Component; không có dòng = xem mọi Epic của dự án (Epic không có Component nào thì không bị thu hẹp).

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `user_id` | int | không |  | PK, FK → user_view_projects(user_id) |  |
| `project_id` | int | không |  | PK, FK → user_view_projects(project_id) |  |
| `component_name` | varchar(255) | không |  | PK |  |

### `user_view_epics`

**Mới 01/11/2026.** Epic được cấp Quyền xem đích danh — luôn hiện, không áp Giới hạn thời gian.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `user_id` | int | không |  | PK, FK → users(id) |  |
| `epic_key` | varchar(100) | không |  | PK |  |

### `user_view_settings`

**Mới 01/11/2026.** "Giới hạn thời gian" của Quyền xem theo dự án: chỉ hiện Epic có Created date (ngày tạo Jira) > `created_after` và Start Date > `start_after`; NULL = không lọc; Epic chưa có Start Date không thoả điều kiện Start Date.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `user_id` | int | không |  | PK, FK → users(id) |  |
| `created_after` | date | có |  |  |  |
| `start_after` | date | có |  |  |  |
| `updated_by_user_id` | int | có |  | FK → users(id) |  |
| `updated_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |

### `auth_sessions`

Quản lý phiên đăng nhập active bằng cookie HTTP-only (băm SHA-256).

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `token_hash` | char(64) | không |  | PK | `INT NOT NULL`FK `users(id) ON DELETE CASCADE` |
| `user_id` | int | không |  | FK → users(id) |  |
| `expires_at` | timestamptz | không |  |  | `TIMESTAMP WITH TIME ZONE`DEFAULT CURRENT_TIMESTAMP |
| `created_at` | timestamptz | có | CURRENT_TIMESTAMP |  |  |
| `remember` | boolean | không | false |  |  |
| `view_as_user_id` | int | có |  | FK → users(id) |  |

- index `idx_auth_sessions_user_expiry`: btree (user_id, expires_at)

### `password_reset_requests`

Lưu trữ yêu cầu đặt lại mật khẩu theo email. CAPTCHA xác thực trước ở tầng API.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | int (tự tăng) | không |  | PK | `VARCHAR(255) NOT NULL`Email nhận yêu cầu reset |
| `email` | varchar(255) | không |  |  |  |
| `status` | varchar(20) | không | 'PENDING'::character varying |  | `INT`FK `users(id) ON DELETE SET NULL` (Admin/Superadmin xử lý) |
| `created_at` | timestamptz | có | CURRENT_TIMESTAMP |  |  |
| `resolved_at` | timestamptz | có |  |  |  |
| `resolved_by` | int | có |  | FK → users(id) |  |

- `password_reset_requests_status_check`: CHECK (((status)::text = ANY (ARRAY[('PENDING'::character varying)::text, ('RESOLVED'::character varying)::text])))

### `permission_features`

Danh mục các tính năng hệ thống phục vụ ma trận phân quyền.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `feature_key` | varchar(60) | không |  | PK |  |
| `feature_name` | varchar(150) | không |  |  |  |
| `category` | varchar(10) | không |  |  |  |
| `display_order` | int | không | 0 |  |  |

- `permission_features_category_check`: CHECK (((category)::text = ANY (ARRAY[('ADMIN'::character varying)::text, ('VIEW_ONLY'::character varying)::text])))

### `role_feature_permissions`

Bảng ma trận cấu hình 4 quyền Xem/Thêm/Sửa/Xóa theo từng (tính năng, role).

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `feature_key` | varchar(60) | không |  | PK, FK → permission_features(feature_key) |  |
| `role` | varchar(20) | không |  | PK |  |
| `can_view` | boolean | không | false |  |  |
| `can_add` | boolean | không | false |  |  |
| `can_edit` | boolean | không | false |  |  |
| `can_delete` | boolean | không | false |  |  |

- `role_feature_permissions_role_check`: CHECK (((role)::text = ANY (ARRAY[('SUPERADMIN'::character varying)::text, ('ADMIN'::character varying)::text, ('SUPERVISOR'::character varying)::text, ('USER'::character varying)::text])))

### `user_registration_reads`

**Mới 02/11/2026.** "Đã đọc" ở tab Duyệt đăng ký mới (Quản lý user): mỗi dòng = 1 admin (`reader_user_id`) đã đọc 1 đăng ký chờ duyệt (`registered_user_id`). Đăng ký đã đọc không còn tính vào badge unread của chính admin đó.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `reader_user_id` | int | không |  | PK, FK → users(id) |  |
| `registered_user_id` | int | không |  | PK, FK → users(id) |  |
| `read_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |

## 2. Domain & Dự án

```mermaid
erDiagram
    domains {
        int id PK
        varchar domain_code UK
        varchar domain_name
        text description
        varchar lead_name
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }
    projects {
        int id PK
        varchar project_name
        int domain_id FK
        varchar source_project_key UK
        varchar source_type
        varchar project_category
        char ttm
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
        varchar project_code UK
        int project_type_id FK
    }
    project_components {
        int id PK
        varchar project_key
        varchar component_name
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }
    project_types {
        int id PK
    }
    domains |o--o{ projects : "domain_id"
    project_types |o--o{ projects : "project_type_id"
```

Bảng tham chiếu ngoài nhóm (chỉ vẽ khoá chính): `project_types`.

### `domains`

Danh mục Domain nghiệp vụ. Cột `lead_name` dạng text tự do.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | int (tự tăng) | không |  | PK | `VARCHAR(50) NOT NULL`UNIQUE (Mã Domain nghiệp vụ) |
| `domain_code` | varchar(50) | không |  | UK |  |
| `domain_name` | varchar(255) | không |  |  | `VARCHAR(100)`Tên Trưởng Domain (dạng text tự do) |
| `description` | text | có |  |  |  |
| `lead_name` | varchar(100) | có |  |  |  |
| `is_active` | boolean | không | true |  |  |
| `created_at` | timestamptz | có | CURRENT_TIMESTAMP |  |  |
| `updated_at` | timestamptz | có | CURRENT_TIMESTAMP |  |  |

### `projects`

Danh mục Dự án. Khóa `source_project_key` duy nhất dùng để so khớp với dữ liệu import từ Jira.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | int (tự tăng) | không |  | PK | `VARCHAR(255) NOT NULL`Tên Dự án |
| `project_name` | varchar(255) | không |  |  |  |
| `domain_id` | int | có |  | FK → domains(id) | `VARCHAR(50) NOT NULL`UNIQUE, khóa duy nhất so khớp với Jira CSV |
| `source_project_key` | varchar(50) | không |  | UK |  |
| `source_type` | varchar(50) | không | 'JIRA'::character varying |  | `VARCHAR(30)`CHECK ('Dự án', 'Team Agile', 'Team Triển khai') |
| `project_category` | varchar(30) | có |  |  |  |
| `ttm` | char(1) | không | 'N'::bpchar |  |  |
| `is_active` | boolean | không | true |  |  |
| `created_at` | timestamptz | có | CURRENT_TIMESTAMP |  |  |
| `updated_at` | timestamptz | có | CURRENT_TIMESTAMP |  |  |
| `project_code` | varchar(50) | không |  | UK |  |
| `project_type_id` | int | có |  | FK → project_types(id) |  |

- `projects_project_category_check`: CHECK (((project_category)::text = ANY (ARRAY[('Dự án'::character varying)::text, ('Team Agile'::character varying)::text, ('Team Triển khai'::character varying)::text])))
- `projects_ttm_check`: CHECK ((ttm = ANY (ARRAY['Y'::bpchar, 'N'::bpchar])))
- index `idx_projects_project_type`: btree (project_type_id)
- index `idx_projects_source_key`: btree (source_project_key)
- trigger `trg_projects_fill_project_code`
- trigger `trg_projects_sync_pms_tables`
- trigger `trg_projects_sync_project_type`

### `project_components`

Tích lũy tự động các Jira Component đọc được từ CSV import để phục vụ dropdown lọc.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | int (tự tăng) | không |  | PK | `VARCHAR(50) NOT NULL`Mã Project Key (khớp `projects.source_project_key`) |
| `project_key` | varchar(50) | không |  |  |  |
| `component_name` | varchar(255) | không |  |  | `BOOLEAN NOT NULL`DEFAULT TRUE |
| `is_active` | boolean | không | true |  |  |
| `created_at` | timestamptz | có | CURRENT_TIMESTAMP |  |  |
| `updated_at` | timestamptz | có | CURRENT_TIMESTAMP |  |  |

- UNIQUE (project_key, component_name)
- index `idx_project_components_project_active`: btree (project_key, is_active)

## 3. Quản lý dự án (PMS — expand-only)

```mermaid
erDiagram
    project_types {
        int id PK
        varchar type_code UK
        varchar type_name
        varchar legacy_category
        text description
        int sort_order
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }
    project_type_capabilities {
        int project_type_id PK, FK
        varchar capability_code PK
        timestamptz created_at
    }
    project_external_bindings {
        int id PK
        int project_id FK
        varchar system_code
        varchar external_project_id
        varchar external_project_key
        boolean is_primary
        boolean is_active
        date valid_from
        date valid_to
        timestamptz last_synced_at
        timestamptz created_at
        timestamptz updated_at
    }
    ttm_project_configs {
        int project_id PK, FK
        boolean is_enabled
        boolean ttm_cntt_enabled
        boolean ttm_e2e_enabled
        text note
        timestamptz created_at
        timestamptz updated_at
    }
    project_members {
        int id PK
        int project_id FK
        int user_id FK
        varchar role_in_project
        numeric allocation_percent
        date joined_at
        date left_at
        boolean is_active
        text note
        timestamptz created_at
        timestamptz updated_at
    }
    projects {
        int id PK
    }
    users {
        int id PK
    }
    project_types ||--o{ project_type_capabilities : "project_type_id"
    projects ||--o{ project_external_bindings : "project_id"
    projects ||--o| ttm_project_configs : "project_id"
    projects ||--o{ project_members : "project_id"
    users ||--o{ project_members : "user_id"
```

Bảng tham chiếu ngoài nhóm (chỉ vẽ khoá chính): `projects`, `users`.

### `project_types`

**PMS, 09/10/2026.** Loại dự án: Dự án / Team Agile / Team Triển khai (`legacy_category` map với `projects.project_category`). `projects` có thêm `project_code` (mã nghiệp vụ, mặc định = Jira key) và `project_type_id`.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | int (tự tăng) | không |  | PK |  |
| `type_code` | varchar(50) | không |  | UK |  |
| `type_name` | varchar(100) | không |  |  |  |
| `legacy_category` | varchar(30) | có |  |  |  |
| `description` | text | có |  |  |  |
| `sort_order` | int | không | 0 |  |  |
| `is_active` | boolean | không | true |  |  |
| `created_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |
| `updated_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |

- index `uq_project_types_legacy_category`: UNIQUE btree (legacy_category) WHERE (legacy_category IS NOT NULL)

### `project_type_capabilities`

**PMS.** Năng lực theo loại dự án (Checklist, Milestone, Gantt, Kế hoạch triển khai, Kỳ kế hoạch, Backlog, Capacity).

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `project_type_id` | int | không |  | PK, FK → project_types(id) |  |
| `capability_code` | varchar(50) | không |  | PK |  |
| `created_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |

### `project_external_bindings`

**PMS.** Liên kết dự án ↔ hệ thống ngoài (mặc định Jira key), có hiệu lực theo khoảng ngày; đổi Jira key của dự án sẽ đóng binding cũ và mở binding mới (trigger, từ 19/10/2026).

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | int (tự tăng) | không |  | PK |  |
| `project_id` | int | không |  | FK → projects(id) |  |
| `system_code` | varchar(30) | không | 'JIRA'::character varying |  |  |
| `external_project_id` | varchar(100) | có |  |  |  |
| `external_project_key` | varchar(100) | không |  |  |  |
| `is_primary` | boolean | không | true |  |  |
| `is_active` | boolean | không | true |  |  |
| `valid_from` | date | có |  |  |  |
| `valid_to` | date | có |  |  |  |
| `last_synced_at` | timestamptz | có |  |  |  |
| `created_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |
| `updated_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |

- `chk_peb_valid_range`: CHECK (((valid_to IS NULL) OR (valid_from IS NULL) OR (valid_to >= valid_from)))
- index `idx_peb_project`: btree (project_id)
- index `uq_peb_external_key_per_system`: UNIQUE btree (system_code, upper((external_project_key)::text)) WHERE is_active
- index `uq_peb_primary_per_system`: UNIQUE btree (project_id, system_code) WHERE (is_primary AND is_active)

### `ttm_project_configs`

**PMS.** Bật/tắt TTM theo dự án — trigger giữ khớp với `projects.ttm` (từ 19/10/2026); TTM hiện vẫn đọc `projects.ttm`.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `project_id` | int | không |  | PK, FK → projects(id) |  |
| `is_enabled` | boolean | không | false |  |  |
| `ttm_cntt_enabled` | boolean | không | true |  |  |
| `ttm_e2e_enabled` | boolean | không | true |  |  |
| `note` | text | có |  |  |  |
| `created_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |
| `updated_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |

- index `idx_ttm_project_configs_enabled`: btree (is_enabled) WHERE is_enabled

### `project_members`

**PMS.** Thành viên dự án và vai trò — vai trò PM_SM được trigger giữ khớp với `user_projects` (từ 19/10/2026); phân quyền hiện vẫn đọc `user_projects`.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | int (tự tăng) | không |  | PK |  |
| `project_id` | int | không |  | FK → projects(id) |  |
| `user_id` | int | không |  | FK → users(id) |  |
| `role_in_project` | varchar(50) | không | 'MEMBER'::character varying |  |  |
| `allocation_percent` | numeric(5,2) | có |  |  |  |
| `joined_at` | date | có |  |  |  |
| `left_at` | date | có |  |  |  |
| `is_active` | boolean | không | true |  |  |
| `note` | text | có |  |  |  |
| `created_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |
| `updated_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |

- `chk_pm_allocation`: CHECK (((allocation_percent IS NULL) OR ((allocation_percent >= (0)::numeric) AND (allocation_percent <= (100)::numeric))))
- `chk_pm_dates`: CHECK (((left_at IS NULL) OR (joined_at IS NULL) OR (left_at >= joined_at)))
- index `idx_project_members_project`: btree (project_id)
- index `idx_project_members_user`: btree (user_id)
- index `uq_project_members_active_role`: UNIQUE btree (project_id, user_id, role_in_project) WHERE is_active

## 4. Import & Issue

```mermaid
erDiagram
    import_batches {
        int id PK
        varchar source_type
        varchar file_name
        varchar import_type
        varchar imported_by
        timestamptz imported_at
        timestamptz aggregated_at
        int total_rows
        int success_rows
        int warning_rows
        int error_rows
        varchar status
        text metadata_json
        timestamptz created_at
        timestamptz updated_at
    }
    data_snapshot_dates {
        date snapshot_date PK
        timestamptz created_at
    }
    issues {
        int id PK
        varchar source_system
        bigint jira_id
        varchar issue_key
        text issue_name
        varchar issue_type
        varchar current_status
        varchar standard_status
        varchar ttm_stage
        varchar assignee_name
        varchar epic_key
        varchar parent_key
        int parent_id FK
        int epic_id FK
        date idea_approved_date
        date start_date
        date r4g_date
        date due_date
        date target_r4g_date
        date target_due_date
        timestamptz jira_created_at
        timestamptz jira_updated_at
        varchar epic_complexity_type
        int source_import_batch_id FK
        timestamptz aggregated_at
        timestamptz created_at
        timestamptz updated_at
        varchar requirement_level
        text_array epic_stories
        text_array story_subtasks
        text_array components
        varchar requesting_unit
        varchar previous_status
        text khau_ba
        text khau_co
        text khau_dev
        text khau_pm_sm
        text khau_po
        text khau_pentest
        text khau_sa
        text khau_sit_uat
        text note_ly_do_khac
        text main_fail_dept
        varchar project_key
        varchar request_type
        text ttm_applied
        text except_ttm_plan
        text subtask_assignees_role
        date subtask_resolved
        date story_real_start_date
        date epic_real_start_date
        text change_id
        text change_id_amt
        text pentest_status
        int epic_extra_day
        varchar new_epic_type
        varchar ky_danh_gia
    }
    denied_import_epics {
        varchar epic_key PK
        varchar project_key
        text summary
        varchar status
        varchar requesting_unit
        date created_date
        date idea_approved_date
        date start_date
        date r4g_date
        date due_date
        boolean allow_import
        varchar source
        text reason
        int added_by_user_id FK
        timestamptz last_deleted_at
        int last_deleted_issue_count
        timestamptz created_at
        timestamptz updated_at
    }
    import_admission_settings {
        smallint id PK
        date created_before
        date released_due_before
        int updated_by_user_id FK
        timestamptz updated_at
    }
    users {
        int id PK
    }
    issues |o--o{ issues : "epic_id"
    issues |o--o{ issues : "parent_id"
    import_batches |o--o{ issues : "source_import_batch_id"
    users |o--o{ denied_import_epics : "added_by_user_id"
    users |o--o{ import_admission_settings : "updated_by_user_id"
```

Bảng tham chiếu ngoài nhóm (chỉ vẽ khoá chính): `users`.

### `import_batches`

Quản lý từng đợt import CSV (metadata đợt import, mốc `aggregated_at`, số dòng thành công/lỗi).

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | int (tự tăng) | không |  | PK | `VARCHAR(255) NOT NULL`Tên file CSV import gốc |
| `source_type` | varchar(50) | có | 'CSV'::character varying |  |  |
| `file_name` | varchar(255) | không |  |  |  |
| `import_type` | varchar(50) | có | 'MANUAL'::character varying |  | `TIMESTAMP WITH TIME ZONE NOT NULL`Mốc thời gian lớp dữ liệu snapshot tổng hợp |
| `imported_by` | varchar(100) | có | 'System'::character varying |  |  |
| `imported_at` | timestamptz | có | CURRENT_TIMESTAMP |  |  |
| `aggregated_at` | timestamptz | không |  |  |  |
| `total_rows` | int | có | 0 |  |  |
| `success_rows` | int | có | 0 |  |  |
| `warning_rows` | int | có | 0 |  |  |
| `error_rows` | int | có | 0 |  |  |
| `status` | varchar(50) | không |  |  |  |
| `metadata_json` | text | có |  |  |  |
| `created_at` | timestamptz | có | CURRENT_TIMESTAMP |  |  |
| `updated_at` | timestamptz | có | CURRENT_TIMESTAMP |  |  |

### `data_snapshot_dates`

**Mới 27/10/2026.** Các ngày mốc cố định của lịch sử `issues`: ngày làm việc cuối mỗi tuần, ghi một lần khi tuần đã qua. Vùng thưa của `issues` chỉ giữ phiên bản đang có hiệu lực vào các ngày này (xem mục 6.1).

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `snapshot_date` | date | không |  | PK |  |
| `created_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |

### `issues`

Bảng canonical lưu trữ toàn bộ issue mọi cấp (Epic/Story/Subtask). Ghi nhận các mốc T0 (idea_approved_date), T1 (start_date), R4G (r4g_date), Due (due_date) và 4 Epic Type. Self-FK `parent_id` & `epic_id`.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | int (tự tăng) | không |  | PK | `BIGINT NOT NULL`ID gốc của Issue trên hệ thống Jira |
| `source_system` | varchar(50) | có | 'JIRA'::character varying |  |  |
| `jira_id` | bigint | không |  |  |  |
| `issue_key` | varchar(50) | không |  |  | `TEXT NOT NULL`Tóm tắt / Tên issue |
| `issue_name` | text | không |  |  |  |
| `issue_type` | varchar(50) | không |  |  | `VARCHAR(50) NOT NULL`Trạng thái hiện tại từ Jira |
| `current_status` | varchar(50) | không |  |  |  |
| `standard_status` | varchar(50) | có |  |  |  |
| `ttm_stage` | varchar(50) | có |  |  |  |
| `assignee_name` | varchar(100) | có |  |  |  |
| `epic_key` | varchar(50) | có |  |  |  |
| `parent_key` | varchar(50) | có |  |  |  |
| `parent_id` | int | có |  | FK → issues(id) | `INT`Self-FK `issues(id) ON DELETE SET NULL` (Subtask → Epic) |
| `epic_id` | int | có |  | FK → issues(id) |  |
| `idea_approved_date` | date | có |  |  | `DATE`Mốc T1 (Bắt đầu TTM-CNTT) |
| `start_date` | date | có |  |  |  |
| `r4g_date` | date | có |  |  | `DATE`Mốc Due Date (Kết thúc TTM-E2E) |
| `due_date` | date | có |  |  |  |
| `target_r4g_date` | date | có |  |  |  |
| `target_due_date` | date | có |  |  |  |
| `jira_created_at` | timestamptz | có |  |  |  |
| `jira_updated_at` | timestamptz | có |  |  |  |
| `epic_complexity_type` | varchar(50) | có |  |  | `VARCHAR(50)`Loại Epic (mã tổ hợp request-type × level, vd CT-Lv12 / TNM-Lv34), tính từ epic_request_type + epic_request_level lúc import |
| `source_import_batch_id` | int | có |  | FK → import_batches(id) | `TIMESTAMP WITH TIME ZONE NOT NULL`Thời điểm chốt lớp dữ liệu |
| `aggregated_at` | timestamptz | không |  |  |  |
| `created_at` | timestamptz | có | CURRENT_TIMESTAMP |  |  |
| `updated_at` | timestamptz | có | CURRENT_TIMESTAMP |  |  |
| `requirement_level` | varchar(100) | có |  |  |  |
| `epic_stories` | text[] | có |  |  |  |
| `story_subtasks` | text[] | có |  |  |  |
| `components` | text[] | có |  |  | `TEXT[]`Mảng lưu danh sách key con trực tiếp |
| `requesting_unit` | varchar(255) | có |  |  |  |
| `previous_status` | varchar(50) | có |  |  | `TEXT`Thông tin vai trò nguyên nhân Fail TTM-CNTT theo từng khâu & Ghi chú lý do khác |
| `khau_ba` | text | có |  |  |  |
| `khau_co` | text | có |  |  |  |
| `khau_dev` | text | có |  |  |  |
| `khau_pm_sm` | text | có |  |  |  |
| `khau_po` | text | có |  |  |  |
| `khau_pentest` | text | có |  |  |  |
| `khau_sa` | text | có |  |  |  |
| `khau_sit_uat` | text | có |  |  |  |
| `note_ly_do_khac` | text | có |  |  |  |
| `main_fail_dept` | text | có |  |  |  |
| `project_key` | varchar(100) | có |  |  |  |
| `request_type` | varchar(255) | có |  |  |  |
| `ttm_applied` | text | có |  |  |  |
| `except_ttm_plan` | text | có |  |  |  |
| `subtask_assignees_role` | text | có |  |  | `TEXT`Dòng Subtask: "Assignee's Role" trên Jira (cột CSV `subtask_Assignees_Role`, nhiều giá trị nối bằng dấu phẩy, lưu nguyên văn) — crawl tool V16 |
| `subtask_resolved` | date | có |  |  | `DATE`Dòng Subtask: ngày "Resolved" trên Jira (cột CSV `subtask_Resolved`) — crawl tool V16 |
| `story_real_start_date` | date | có |  |  | `DATE`Dòng Story: ngày bắt đầu thực tế do crawl tool tính (cột CSV `Story_Real_Start_Date`) — V16 |
| `epic_real_start_date` | date | có |  |  | `DATE`Dòng Epic: ngày bắt đầu thực tế do crawl tool tính (cột CSV `Epic_Real_Start_Date`) — V16.1; dòng import trống / NULL được chép giá trị từ dòng mới nhất trước đó của Epic cùng key |
| `change_id` | text | có |  |  | `TEXT`Dòng Epic: Change ID trên Jira (cột CSV `Change_ID`, 09/11/2026) — rule "Thiếu Change ID" (R4G Date trước 01/07/2026 cần Change_ID hoặc Change_ID_AMT) |
| `change_id_amt` | text | có |  |  | `TEXT`Dòng Epic: Change ID trên công cụ AMT (cột CSV `Change_ID_AMT`, 09/11/2026) — bắt buộc với R4G Date từ 01/07/2026 (rule "Thiếu Change ID") |
| `pentest_status` | text | có |  |  | `TEXT`Dòng Epic: Pentest status của Epic (cột CSV `epic_pentest_status`, 09/11/2026) — "Done" là pha PENTEST hoàn thành; trống / giá trị khác là chưa xong |
| `epic_extra_day` | int | có |  |  | `INTEGER`Dòng Epic: "Epic extra day(s)" (cột CSV `Epic_Extra_Day`, 01/12/2026, REQ-20261130-06) — số ngày làm việc cộng thêm vào ngày kết thúc THỰC TẾ (r4g_date / e2e end) rồi mới so với Target cũ trong đánh giá pass/fail TTM-CNTT & TTM-E2E; NULL/0 = không nới thời hạn. Không dời Target hiển thị |
| `new_epic_type` | varchar(20) | có |  |  | `VARCHAR(20)`Dòng Epic (02/12/2026, REQ-20261202-10): issue type gốc khi một Epic bị crawl đổi thành `CTNB`/`YCPT` trên Jira nhưng epic-key giữ nguyên. Cột này chỉ ĐÁNH DẤU — `issues.issue_type` vẫn là EPIC để phân loại cấp 1 / scoring không bị xáo; import cập nhật dữ liệu + thêm vào `black_listed_epics` (source=IMPORT) khi epic_key đã tồn tại. NULL = Epic type bình thường. Quay lại type Epic (hierarchy_level = epic) thì xóa giá trị này + gỡ black-list IMPORT |
| `ky_danh_gia` | varchar(20) | có |  |  | `VARCHAR(20)`Dòng Epic (02/12/2026, REQ-20261202-11): kỳ đánh giá TTM (vd `Ky2-26`, `Ky1-27`) do admin seed trực tiếp trên DB vào cuối mỗi kỳ; import chỉ GIỮ giá trị hiện có (không tự tính/gán, không ghi đè bằng NULL). NULL = chưa xếp kỳ. Việc chốt đánh giá theo kỳ là yêu cầu riêng sau |

- index `idx_issues_aggregated_at`: btree (aggregated_at)
- index `idx_issues_batch_id`: btree (source_import_batch_id)
- index `idx_issues_epic_id`: btree (epic_id) WHERE (epic_id IS NOT NULL)
- index `idx_issues_epic_key_aggregated_at`: btree (epic_key, aggregated_at DESC) WHERE (epic_key IS NOT NULL)
- index `idx_issues_key_aggregated_at`: btree (issue_key, aggregated_at DESC)
- index `idx_issues_key_batch`: UNIQUE btree (issue_key, source_import_batch_id)
- index `idx_issues_parent_id`: btree (parent_id) WHERE (parent_id IS NOT NULL)
- index `idx_issues_parent_key`: btree (parent_key) WHERE (parent_key IS NOT NULL)
- index `idx_issues_type_status`: btree (issue_type, current_status)

### `denied_import_epics`

**Mới 14/10/2026.** "Từ chối import": Epic không được đưa vào CSDL. Lưu thông tin cơ bản chụp lúc thêm (summary, status, đơn vị yêu cầu, created, ngày duyệt ý tưởng, start, R4G, due), `allow_import` ("Cho phép import" — miễn trừ rule tự động), `source` (`MANUAL` / `AUTO_RULE` / `SEED`), lý do, lần xóa dữ liệu gần nhất — mục 3.4.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `epic_key` | varchar(100) | không |  | PK |  |
| `project_key` | varchar(50) | có |  |  |  |
| `summary` | text | có |  |  |  |
| `status` | varchar(100) | có |  |  |  |
| `requesting_unit` | varchar(255) | có |  |  |  |
| `created_date` | date | có |  |  |  |
| `idea_approved_date` | date | có |  |  |  |
| `start_date` | date | có |  |  |  |
| `r4g_date` | date | có |  |  |  |
| `due_date` | date | có |  |  |  |
| `allow_import` | boolean | không | false |  |  |
| `source` | varchar(20) | không | 'MANUAL'::character varying |  |  |
| `reason` | text | có |  |  |  |
| `added_by_user_id` | int | có |  | FK → users(id) |  |
| `last_deleted_at` | timestamptz | có |  |  |  |
| `last_deleted_issue_count` | int | có |  |  |  |
| `created_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |
| `updated_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |

- `denied_import_epics_source_check`: CHECK (((source)::text = ANY (ARRAY[('MANUAL'::character varying)::text, ('AUTO_RULE'::character varying)::text, ('SEED'::character varying)::text, ('AUTO_EXEMPT'::character varying)::text])))
- index `idx_denied_import_epics_project_key`: btree (project_key)

### `import_admission_settings`

**Mới 14/10/2026.** Ngày A (`created_before`) và ngày B (`released_due_before`) của rule tự động Từ chối import; để trống = tắt rule — mục 3.4.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | smallint | không | 1 | PK |  |
| `created_before` | date | có |  |  |  |
| `released_due_before` | date | có |  |  |  |
| `updated_by_user_id` | int | có |  | FK → users(id) |  |
| `updated_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |

- `import_admission_settings_id_check`: CHECK ((id = 1))

## 5. Cấu hình TTM, lịch & phạm vi

```mermaid
erDiagram
    ttm_policy_sets {
        varchar key PK
        varchar name
        text note
        timestamptz created_at
    }
    ttm_policy_configs {
        int id PK
        varchar ttm_type
        varchar epic_complexity_type
        varchar from_ttm_field
        varchar to_ttm_field
        int working_days
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
        varchar policy_set FK
    }
    epic_status_alert_rules {
        int id PK
        varchar epic_complexity_type
        varchar epic_status
        int early_alert_offset_days
        int late_alert_offset_days
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
        numeric late_alert_percent
    }
    issue_type_role_mapping {
        int id PK
        varchar issue_type UK
        varchar team_role
        timestamptz created_at
        timestamptz updated_at
    }
    ttm_scope_config {
        smallint id PK
        date cntt_from
        date cntt_to
        date qa_from
        date qa_to
        timestamptz updated_at
        int updated_by_user_id FK
    }
    holidays {
        int id PK
        varchar name
        varchar holiday_type
        boolean is_multi_day
        date start_date
        date end_date
        text description
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }
    makeup_workdays {
        int id PK
        date work_date UK
        text description
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }
    black_listed_epics {
        varchar epic_key PK
        varchar project_key
        boolean ttm_black_listed
        int updated_by_user_id FK
        timestamptz created_at
        timestamptz updated_at
        text source
    }
    epic_marks {
        varchar epic_key PK
        boolean is_hidden
        int updated_by_user_id
        timestamptz updated_at
    }
    epic_comments {
        bigint id PK
        varchar epic_key
        int user_id
        text user_name
        varchar content
        boolean is_system
        timestamptz created_at
        boolean is_deleted
        timestamptz deleted_at
    }
    epic_hidden_by_users {
        int user_id PK, FK
        varchar epic_key PK
        timestamptz hidden_at
    }
    epic_task_status {
        varchar epic_key PK
        varchar status
        int updated_by_user_id FK
        timestamptz updated_at
    }
    users {
        int id PK
    }
    ttm_policy_sets ||--o{ ttm_policy_configs : "policy_set"
    users |o--o{ ttm_scope_config : "updated_by_user_id"
    users |o--o{ black_listed_epics : "updated_by_user_id"
    users ||--o{ epic_hidden_by_users : "user_id"
    users |o--o{ epic_task_status : "updated_by_user_id"
```

Bảng tham chiếu ngoài nhóm (chỉ vẽ khoá chính): `users`.

### `ttm_policy_sets`

**Mới 26/10/2026.** "Bộ ngân sách" Time to Market: tên một bộ tiêu chí (`DEFAULT` = hiện hành). Bộ khác chỉ chứa các dòng khác Mặc định; rule TTM-CNTT/E2E trong code chọn bộ nào được đọc (`policySet` trong `src/lib/scoring/registry.ts`).

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `key` | varchar(40) | không |  | PK |  |
| `name` | varchar(100) | không |  |  |  |
| `note` | text | có |  |  |  |
| `created_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |

- `ttm_policy_sets_key_check`: CHECK (((key)::text ~ '^[A-Za-z0-9_-]+$'::text))

### `ttm_policy_configs`

Tiêu chí mốc hạn TTM chuẩn (TTM-CNTT và TTM-E2E) cho 9 Loại Epic hợp lệ (CT-Lv12/CT-Lv34/TNM-Lv12/TNM-Lv34/HTM-Lv34/SP-Lv34/QT-Lv34/DV-Lv34/GPNT-Lv34). Từ 26/10/2026 mỗi dòng thuộc một bộ ngân sách (`policy_set` → `ttm_policy_sets`); duy nhất theo (bộ, loại TTM, loại Epic). Bộ Mặc định (`DEFAULT`) seed 20 dòng: 8 dòng (CT/SP × Lv12/Lv34 × CNTT/E2E) từ 9/2026 + 12 dòng (TNM-Lv12/TNM-Lv34/HTM-Lv34/QT-Lv34/DV-Lv34/GPNT-Lv34 × CNTT/E2E) từ migration 20261202.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | int (tự tăng) | không |  | PK |  |
| `ttm_type` | varchar(20) | không |  |  | `VARCHAR(20) NOT NULL`CHECK IN ('TTM_CNTT', 'TTM_E2E') — loại TTM; 9 Loại Epic hợp lệ được seed trong bộ Mặc định |
| `epic_complexity_type` | varchar(20) | không |  |  |  |
| `from_ttm_field` | varchar(100) | không |  |  | `VARCHAR(50) NOT NULL`CHECK ('R4G_DATE', 'DUE_DATE') |
| `to_ttm_field` | varchar(100) | không |  |  |  |
| `working_days` | int | không |  |  |  |
| `is_active` | boolean | không | true |  |  |
| `created_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |
| `updated_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |
| `policy_set` | varchar(40) | không | 'DEFAULT'::character varying | FK → ttm_policy_sets(key) |  |

- UNIQUE (policy_set, ttm_type, epic_complexity_type)
- `ttm_policy_configs_epic_complexity_type_check`: CHECK (((epic_complexity_type)::text = ANY ((ARRAY['SIMPLE'::character varying, 'COMPLEX'::character varying, 'CT-Lv12'::character varying, 'CT-Lv34'::character varying, 'TNM-Lv34'::character varying, 'HTM-Lv34'::character varying, 'SP-Lv34'::character varying, 'QT-Lv34'::character varying, 'DV-Lv34'::character varying, 'GPNT-Lv34'::character varying, 'TNM-Lv12'::character varying, 'HTM-Lv12'::character varying, 'SP-Lv12'::character varying, 'QT-Lv12'::character varying, 'DV-Lv12'::character varying, 'GPNT-Lv12'::character varying])::text[])))
- `ttm_policy_configs_ttm_type_check`: CHECK (((ttm_type)::text = ANY (ARRAY[('TTM_CNTT'::character varying)::text, ('TTM_E2E'::character varying)::text])))
- `ttm_policy_configs_working_days_check`: CHECK (((working_days > 0) AND (working_days <= 3650)))

### `epic_status_alert_rules`

Quy tắc mốc Cảnh báo sớm (số ngày làm việc từ T1) và Cảnh báo muộn (% ngân sách TTM-CNTT từ 26/10/2026) cho từng cặp (Loại Epic × Trạng thái). Seed 18 dòng (9 Loại Epic hợp lệ × Design/In Progress) từ migration 20261202.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | int (tự tăng) | không |  | PK |  |
| `epic_complexity_type` | varchar(20) | không |  |  | `VARCHAR(20) NOT NULL`Loại Epic — 9 tổ hợp hợp lệ: CT-Lv12/CT-Lv34/TNM-Lv12/TNM-Lv34/HTM-Lv34/SP-Lv34/QT-Lv34/DV-Lv34/GPNT-Lv34; CHECK còn nhận 5 tổ hợp "Phân loại sai Epic" (HTM-Lv12/SP-Lv12/QT-Lv12/DV-Lv12/GPNT-Lv12) để R6 gắn cờ |
| `epic_status` | varchar(50) | không |  |  |  |
| `early_alert_offset_days` | int | không |  |  | `INT NOT NULL`CHECK (>= 0) — Mốc Cảnh báo muộn (ngày làm việc) |
| `late_alert_offset_days` | int | không |  |  |  |
| `is_active` | boolean | không | true |  |  |
| `created_at` | timestamptz | có | CURRENT_TIMESTAMP |  |  |
| `updated_at` | timestamptz | có | CURRENT_TIMESTAMP |  |  |
| `late_alert_percent` | numeric(7,4) | không | 100 |  | `NUMERIC(7,4) NOT NULL DEFAULT 100`CHECK (0…1000) — **Mới 26/10/2026.** Mốc Cảnh báo muộn = % ngân sách TTM-CNTT của Epic (Start Date +wd ⌈% × N⌉); `late_alert_offset_days` chỉ còn là số ngày tương đương theo bộ Mặc định (tham khảo) |

- UNIQUE (epic_complexity_type, epic_status)
- `epic_status_alert_rules_early_alert_offset_days_check`: CHECK ((early_alert_offset_days >= 0))
- `epic_status_alert_rules_epic_complexity_type_check`: CHECK (((epic_complexity_type)::text = ANY ((ARRAY['SIMPLE'::character varying, 'COMPLEX'::character varying, 'CT-Lv12'::character varying, 'CT-Lv34'::character varying, 'TNM-Lv34'::character varying, 'HTM-Lv34'::character varying, 'SP-Lv34'::character varying, 'QT-Lv34'::character varying, 'DV-Lv34'::character varying, 'GPNT-Lv34'::character varying, 'TNM-Lv12'::character varying, 'HTM-Lv12'::character varying, 'SP-Lv12'::character varying, 'QT-Lv12'::character varying, 'DV-Lv12'::character varying, 'GPNT-Lv12'::character varying])::text[])))
- `epic_status_alert_rules_late_alert_offset_days_check`: CHECK ((late_alert_offset_days >= 0))
- `epic_status_alert_rules_late_alert_percent_check`: CHECK (((late_alert_percent >= (0)::numeric) AND (late_alert_percent <= (1000)::numeric)))
- index `idx_epic_status_alert_rules_active`: btree (is_active) WHERE is_active

### `issue_type_role_mapping`

Mapping loại Subtask Jira sang team-role BA/DEV/TEST/PM để xác định hoàn thành pha.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | int (tự tăng) | không |  | PK |  |
| `issue_type` | varchar(100) | không |  | UK | `VARCHAR(20) NOT NULL`CHECK ('BA', 'DEV', 'TEST', 'PM') |
| `team_role` | varchar(10) | không |  |  |  |
| `created_at` | timestamptz | có | CURRENT_TIMESTAMP |  |  |
| `updated_at` | timestamptz | có | CURRENT_TIMESTAMP |  |  |

- `issue_type_role_mapping_team_role_check`: CHECK (((team_role)::text = ANY (ARRAY[('BA'::character varying)::text, ('DEV'::character varying)::text, ('TEST'::character varying)::text, ('PM'::character varying)::text])))
- index `idx_issue_type_role_mapping_role`: btree (team_role)

### `ttm_scope_config`

"Phạm vi dữ liệu cho TTM": khoảng ngày R4G for TTM (CNTT) và (QA) — mục 8.7.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | smallint | không | 1 | PK |  |
| `cntt_from` | date | có |  |  |  |
| `cntt_to` | date | có |  |  |  |
| `qa_from` | date | có |  |  |  |
| `qa_to` | date | có |  |  |  |
| `updated_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |
| `updated_by_user_id` | int | có |  | FK → users(id) |  |

- `ttm_scope_config_id_check`: CHECK ((id = 1))

### `holidays`

Danh mục ngày nghỉ lễ/nghỉ công ty dùng để loại trừ khi tính số ngày làm việc.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | int (tự tăng) | không |  | PK |  |
| `name` | varchar(255) | không |  |  |  |
| `holiday_type` | varchar(50) | không | 'COMPANY'::character varying |  |  |
| `is_multi_day` | boolean | không | false |  |  |
| `start_date` | date | không |  |  |  |
| `end_date` | date | không |  |  |  |
| `description` | text | có |  |  |  |
| `is_active` | boolean | không | true |  |  |
| `created_at` | timestamptz | có | CURRENT_TIMESTAMP |  |  |
| `updated_at` | timestamptz | có | CURRENT_TIMESTAMP |  |  |

- `chk_holiday_date_range`: CHECK ((end_date >= start_date))
- index `idx_holidays_range`: btree (start_date, end_date) WHERE is_active

### `makeup_workdays`

Danh mục "Ngày làm bù": khai báo một ngày T7/CN cụ thể là ngày làm việc bình thường.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | int (tự tăng) | không |  | PK |  |
| `work_date` | date | không |  | UK |  |
| `description` | text | có |  |  |  |
| `is_active` | boolean | không | true |  |  |
| `created_at` | timestamptz | có | CURRENT_TIMESTAMP |  |  |
| `updated_at` | timestamptz | có | CURRENT_TIMESTAMP |  |  |

- index `idx_makeup_workdays_active`: btree (work_date) WHERE is_active

### `black_listed_epics`

**Mới 05/10/2026.** "Epic ngoại lệ": mỗi dòng là 1 Epic bị loại khỏi mọi phép tính Time to Market (`project_key`, `ttm_black_listed`, người cập nhật). Bỏ ngoại lệ = xoá dòng — mục 13.4.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `epic_key` | varchar(100) | không |  | PK |  |
| `project_key` | varchar(50) | không |  |  |  |
| `ttm_black_listed` | boolean | không | true |  |  |
| `updated_by_user_id` | int | có |  | FK → users(id) |  |
| `created_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |
| `updated_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |
| `source` | text | không | 'MANUAL'::text |  | `TEXT NOT NULL DEFAULT 'MANUAL'`CHECK ('MANUAL', 'IMPORT') — **Mới 26/10/2026.** IMPORT = do import CSV tự thêm vì TTM-applied = 'Không áp dụng' (chỉ dòng IMPORT mới được import tự gỡ khi giá trị đổi); MANUAL = người dùng thêm |

- `black_listed_epics_source_check`: CHECK ((source = ANY (ARRAY['MANUAL'::text, 'IMPORT'::text])))
- index `idx_black_listed_epics_project_key`: btree (project_key)

### `epic_marks`

**Mới 27/10/2026, ngừng dùng cùng ngày.** Cờ ẩn Epic dùng chung cho mọi người (`is_hidden`) — thay bằng `epic_hidden_by_users` (ẩn theo từng người). Code mới không còn đọc bảng này; sẽ xoá bằng một migration sau khi bản mới được deploy.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `epic_key` | varchar(100) | không |  | PK |  |
| `is_hidden` | boolean | không | false |  |  |
| `updated_by_user_id` | int | có |  |  |  |
| `updated_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |

- index `idx_epic_marks_hidden`: btree (epic_key) WHERE is_hidden

### `epic_comments`

**Mới 27/10/2026.** Comment lũy kế của Epic (Mark & Comment): tối đa 256 ký tự, không sửa/xoá; các dòng `is_system` là ghi chú hệ thống cũ (từ 27/10/2026 Hide/Unhide không ghi comment nữa). `user_name` lưu cố định tên người lưu.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | bigint (tự tăng) | không |  | PK |  |
| `epic_key` | varchar(100) | không |  |  |  |
| `user_id` | int | có |  |  |  |
| `user_name` | text | không |  |  |  |
| `content` | varchar(256) | không |  |  |  |
| `is_system` | boolean | không | false |  |  |
| `created_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |
| `is_deleted` | boolean | không | false |  |  |
| `deleted_at` | timestamptz | có |  |  |  |

- index `idx_epic_comments_epic_key_created`: btree (epic_key, created_at DESC, id DESC)

### `epic_hidden_by_users`

**Mới 27/10/2026.** Ẩn Epic theo từng người: mỗi dòng = 1 người đã ẩn 1 Epic khỏi danh sách Quản trị Epic *của riêng họ*; Unhide xoá dòng. Người khác vẫn thấy Epic; mọi chỉ số vẫn tính Epic này.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `user_id` | int | không |  | PK, FK → users(id) |  |
| `epic_key` | varchar(100) | không |  | PK |  |
| `hidden_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |

### `epic_task_status`

**Mới 27/10/2026.** "Giao việc" của Epic (toggle trong popup Mark & Comment): `TODO` (mặc định, không có dòng = TODO) / `DONE`, dùng chung cho mọi người. Epic có comment được coi là đã giao cho PM/SM; PM/SM của Epic hoặc ADMIN trở lên chuyển DONE khi xong. Comment mới không tự đưa về TODO. Đếm Epic còn TODO hiện trên nút "My assigned epics".

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `epic_key` | varchar(100) | không |  | PK |  |
| `status` | varchar(10) | không | 'TODO'::character varying |  |  |
| `updated_by_user_id` | int | có |  | FK → users(id) |  |
| `updated_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |

- `epic_task_status_status_check`: CHECK (((status)::text = ANY (ARRAY[('TODO'::character varying)::text, ('DONE'::character varying)::text])))

## 6. Epic Scoring Service

```mermaid
erDiagram
    scoring_parameters {
        text param_key PK
        jsonb value
        timestamptz updated_at
        int updated_by_user_id FK
    }
    scoring_rule_settings {
        text badge_id PK
        boolean enabled
        timestamptz updated_at
        int updated_by_user_id FK
    }
    scoring_rule_groups {
        int id PK
        text name
        int priority
        boolean is_default
        boolean enabled
        date created_from
        date created_to
        date idea_approved_from
        date idea_approved_to
        date start_from
        date start_to
        date r4g_from
        date r4g_to
        date due_from
        date due_to
        timestamptz created_at
        timestamptz updated_at
        int updated_by_user_id FK
        text ttm_applied
    }
    scoring_rule_group_rules {
        int group_id PK, FK
        text rule_id PK
        text state
    }
    scoring_rule_group_history {
        int id PK
        timestamptz saved_at
        int saved_by_user_id FK
        jsonb config_before
        jsonb config_after
        text rule_code_version
    }
    users {
        int id PK
    }
    users |o--o{ scoring_parameters : "updated_by_user_id"
    users |o--o{ scoring_rule_settings : "updated_by_user_id"
    users |o--o{ scoring_rule_groups : "updated_by_user_id"
    scoring_rule_groups ||--o{ scoring_rule_group_rules : "group_id"
    users |o--o{ scoring_rule_group_history : "saved_by_user_id"
```

Bảng tham chiếu ngoài nhóm (chỉ vẽ khoá chính): `users`.

### `scoring_parameters`

Tham số rule do admin ghi đè (grace Release, tỉ lệ Pending lâu, status được miễn…); mặc định nằm trong code.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `param_key` | text | không |  | PK |  |
| `value` | jsonb | không |  |  |  |
| `updated_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |
| `updated_by_user_id` | int | có |  | FK → users(id) |  |

### `scoring_rule_settings`

**Không còn dùng từ 25/10/2026** (thay bằng Rule Group — Rule Management); chờ gỡ bảng. Trước đây: bật/tắt từng badge của Scoring Service.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `badge_id` | text | không |  | PK |  |
| `enabled` | boolean | không |  |  |  |
| `updated_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |
| `updated_by_user_id` | int | có |  | FK → users(id) |  |

### `scoring_rule_groups`

**Mới 25/10/2026.** Nhóm rule (Rule Group) của Scoring Service: khoảng ngày Epic (5 cặp Từ/Đến: ngày tạo, phê duyệt ý tưởng, Start Date, R4G Date, Due Date — AND, tính cả hai đầu), thứ tự ưu tiên, bật/tắt. Epic thuộc nhóm bật ưu tiên cao nhất mà nó khớp; không khớp nhóm nào thì thuộc nhóm `is_default` (luôn có đúng một, không điều kiện ngày, đứng cuối). Màn hình Rule Management.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | int (tự tăng) | không |  | PK |  |
| `name` | text | không |  |  |  |
| `priority` | int | không |  |  |  |
| `is_default` | boolean | không | false |  |  |
| `enabled` | boolean | không | true |  |  |
| `created_from` | date | có |  |  |  |
| `created_to` | date | có |  |  |  |
| `idea_approved_from` | date | có |  |  |  |
| `idea_approved_to` | date | có |  |  |  |
| `start_from` | date | có |  |  |  |
| `start_to` | date | có |  |  |  |
| `r4g_from` | date | có |  |  |  |
| `r4g_to` | date | có |  |  |  |
| `due_from` | date | có |  |  |  |
| `due_to` | date | có |  |  |  |
| `created_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |
| `updated_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |
| `updated_by_user_id` | int | có |  | FK → users(id) |  |
| `ttm_applied` | text | có |  |  | `TEXT`CHECK ('EXCEPTION', 'STANDARD') hoặc NULL — **Mới 26/10/2026.** Điều kiện theo trường TTM-applied của Epic (Ngoại lệ / Theo quy định); NULL = mọi giá trị |

- `scoring_rule_groups_created_range`: CHECK (((created_from IS NULL) OR (created_to IS NULL) OR (created_from <= created_to)))
- `scoring_rule_groups_default_shape`: CHECK (((NOT is_default) OR (enabled AND (created_from IS NULL) AND (created_to IS NULL) AND (idea_approved_from IS NULL) AND (idea_approved_to IS NULL) AND (start_from IS NULL) AND (start_to IS NULL) AND (r4g_from IS NULL) AND (r4g_to IS NULL) AND (due_from IS NULL) AND (due_to IS NULL))))
- `scoring_rule_groups_due_range`: CHECK (((due_from IS NULL) OR (due_to IS NULL) OR (due_from <= due_to)))
- `scoring_rule_groups_idea_range`: CHECK (((idea_approved_from IS NULL) OR (idea_approved_to IS NULL) OR (idea_approved_from <= idea_approved_to)))
- `scoring_rule_groups_name_not_blank`: CHECK ((btrim(name) <> ''::text))
- `scoring_rule_groups_r4g_range`: CHECK (((r4g_from IS NULL) OR (r4g_to IS NULL) OR (r4g_from <= r4g_to)))
- `scoring_rule_groups_start_range`: CHECK (((start_from IS NULL) OR (start_to IS NULL) OR (start_from <= start_to)))
- `scoring_rule_groups_ttm_applied_check`: CHECK (((ttm_applied IS NULL) OR (ttm_applied = ANY (ARRAY['EXCEPTION'::text, 'STANDARD'::text]))))
- index `scoring_rule_groups_name_uq`: UNIQUE btree (lower(btrim(name)))
- index `scoring_rule_groups_single_default`: UNIQUE btree (is_default) WHERE is_default

### `scoring_rule_group_rules`

**Mới 25/10/2026.** Rule object (id trong `src/lib/scoring/registry.ts`) mà mỗi nhóm rule khai báo; `state` = `ON` (Bật) hoặc `OFF` (Tắt, từ 26/10/2026) — rule nhóm không khai báo là Kế thừa từ nhóm ưu tiên thấp hơn. Rule luôn chạy không có ở đây. Id không còn trong code thì bị bỏ qua.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `group_id` | int | không |  | PK, FK → scoring_rule_groups(id) |  |
| `rule_id` | text | không |  | PK |  |
| `state` | text | không | 'ON'::text |  |  |

- `scoring_rule_group_rules_state_check`: CHECK ((state = ANY (ARRAY['ON'::text, 'OFF'::text])))

### `scoring_rule_group_history`

**Mới 25/10/2026.** Mỗi lần lưu cấu hình nhóm rule: người lưu, thời điểm, toàn bộ cấu hình trước / sau (JSON). Id mới nhất là phiên bản cấu hình — lần lưu sau phải xuất phát từ phiên bản đó.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | int (tự tăng) | không |  | PK |  |
| `saved_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |
| `saved_by_user_id` | int | có |  | FK → users(id) |  |
| `config_before` | jsonb | không |  |  |  |
| `config_after` | jsonb | không |  |  |  |
| `rule_code_version` | text | không |  |  |  |

## 7. Lịch sử & snapshot

```mermaid
erDiagram
    epic_alert_timeline {
        int id PK
        varchar epic_key
        varchar alert_type
        date start_date
        date last_seen_date
        date end_date
        jsonb detail
        int source_import_batch_id FK
        timestamptz created_at
        timestamptz updated_at
    }
    import_batches {
        int id PK
    }
    import_batches |o--o{ epic_alert_timeline : "source_import_batch_id"
```

Bảng tham chiếu ngoài nhóm (chỉ vẽ khoá chính): `import_batches`.

### `epic_alert_timeline`

Theo dõi 5 loại cảnh báo dưới dạng các đợt (run) có khoảng ngày bắt đầu/kết thúc liên tục.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | int (tự tăng) | không |  | PK |  |
| `epic_key` | varchar(50) | không |  |  |  |
| `alert_type` | varchar(20) | không |  |  |  |
| `start_date` | date | không |  |  |  |
| `last_seen_date` | date | không |  |  |  |
| `end_date` | date | có |  |  |  |
| `detail` | jsonb | có |  |  |  |
| `source_import_batch_id` | int | có |  | FK → import_batches(id) |  |
| `created_at` | timestamptz | có | CURRENT_TIMESTAMP |  |  |
| `updated_at` | timestamptz | có | CURRENT_TIMESTAMP |  |  |

- `epic_alert_timeline_alert_type_check`: CHECK (((alert_type)::text = ANY (ARRAY[('FAIL_TTM_CNTT'::character varying)::text, ('LATE_TTM_CNTT'::character varying)::text, ('FAIL_TTM_E2E'::character varying)::text, ('MISSING_START_DATE'::character varying)::text, ('DATA_ANOMALY'::character varying)::text])))
- index `idx_epic_alert_timeline_end_date`: btree (end_date)
- index `idx_epic_alert_timeline_epic_key`: btree (epic_key)
- index `idx_epic_alert_timeline_open_run`: UNIQUE btree (epic_key, alert_type) WHERE (end_date IS NULL)

## 8. Cache dữ liệu dẫn xuất

```mermaid
erDiagram
    epic_alert_row_cache {
        varchar epic_key PK
        varchar project_key
        varchar current_status
        varchar epic_type
        varchar requesting_unit
        text_array owner_names
        text_array components
        varchar alert_level
        varchar ttm_e2e_alert_level
        boolean has_data_anomaly
        int remaining_working_days
        text epic_name
        jsonb row_data
        int source_import_batch_id
        timestamptz computed_at
        int alert_rank
        int bottom_status_rank
        int remaining_working_days_rank
        boolean ttm_cntt_in_scope
        boolean qa_in_scope
        text_array badge_codes
        text_array index_flags
        jsonb findings
        text scoring_ruleset_version
        date scored_as_of
        int rule_group_id
        text rule_group_name
    }
    epic_field_changes {
        varchar epic_key PK
        timestamptz layer_at PK
        varchar field PK
        text old_value
        text new_value
        date epic_created_date
        timestamptz computed_at
    }
    ttm_index_global_cache {
        smallint id PK
        int ttm_eligible
        int ttm_pass
        int ttm_fail
        int ttm_total
        numeric ttm_pct_precise
        int qa_eligible
        int qa_pass
        int qa_fail
        int qa_total
        numeric qa_pct_precise
        int source_import_batch_id FK
        timestamptz computed_at
        int e2e_eligible
        int e2e_pass
        int e2e_fail
        int e2e_total
        numeric e2e_pct_precise
    }
    ttm_dashboard_2_cache {
        varchar scope_key PK
        varchar scope_fingerprint
        text source_computed_at
        varchar engine_mode
        jsonb summary
        timestamptz computed_at
    }
    ttm_early_start_cache {
        varchar scope_key PK
        varchar scope_fingerprint
        date cache_date
        text source_computed_at
        jsonb summary
        timestamptz computed_at
    }
    ttm_dashboard_trend_cache {
        varchar scope_key PK
        date latest_layer_date
        date compared_layer_date
        jsonb current_values
        jsonb previous_values
        timestamptz computed_at
        text_array new_fail_epic_keys
        jsonb series
        jsonb week_ref
        jsonb month_ref
    }
    ttm_dashboard_metric_history {
        varchar scope_key PK
        date layer_date PK
        jsonb metric_values
        varchar source
        timestamptz computed_at
    }
    ttm_dashboard_fail_history {
        date layer_date PK
        text_array fail_epic_keys
        varchar source
        timestamptz computed_at
    }
    daily_cache_runs {
        date run_date PK
        text status
        int triggered_by_user_id FK
        timestamptz started_at
        timestamptz finished_at
        int duration_ms
        int epic_row_count
        int source_import_batch_id FK
        int attempt_count
        text error_message
    }
    derived_cache_refresh_lock {
        smallint id PK
        bigint request_seq
        varchar lease_owner
        timestamptz lease_until
        varchar last_source
        timestamptz updated_at
        timestamptz stale_since
        text_array stale_reasons
    }
    import_batches {
        int id PK
    }
    users {
        int id PK
    }
    import_batches |o--o{ ttm_index_global_cache : "source_import_batch_id"
    import_batches |o--o{ daily_cache_runs : "source_import_batch_id"
    users |o--o{ daily_cache_runs : "triggered_by_user_id"
```

Bảng tham chiếu ngoài nhóm (chỉ vẽ khoá chính): `import_batches`, `users`.

### `epic_alert_row_cache`

Cache dòng Epic của lớp dữ liệu mới nhất cho Quản trị Epic / các Dashboard: `row_data` (JSON) + các cột lọc/sắp xếp, `badge_codes`, `index_flags`, `findings` của Scoring Service. Dựng lại sau import, đầu ngày và khi cấu hình đổi (mục 6.4).

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `epic_key` | varchar(40) | không |  | PK |  |
| `project_key` | varchar(40) | không | ''::character varying |  |  |
| `current_status` | varchar(100) | không | ''::character varying |  |  |
| `epic_type` | varchar(60) | không | ''::character varying |  |  |
| `requesting_unit` | varchar(200) | có |  |  |  |
| `owner_names` | text[] | không | '{}'::text[] |  |  |
| `components` | text[] | không | '{}'::text[] |  |  |
| `alert_level` | varchar(10) | không | 'NONE'::character varying |  |  |
| `ttm_e2e_alert_level` | varchar(10) | không | 'NONE'::character varying |  |  |
| `has_data_anomaly` | boolean | không | false |  |  |
| `remaining_working_days` | int | có |  |  |  |
| `epic_name` | text | không | ''::text |  |  |
| `row_data` | jsonb | không |  |  |  |
| `source_import_batch_id` | int | có |  |  |  |
| `computed_at` | timestamptz | không | now() |  |  |
| `alert_rank` | int | không | 3 |  |  |
| `bottom_status_rank` | int | không | 0 |  |  |
| `remaining_working_days_rank` | int | không | 2147483647 |  |  |
| `ttm_cntt_in_scope` | boolean | không | true |  |  |
| `qa_in_scope` | boolean | không | true |  |  |
| `badge_codes` | text[] | không | '{}'::text[] |  |  |
| `index_flags` | text[] | không | '{}'::text[] |  |  |
| `findings` | jsonb | không | '[]'::jsonb |  |  |
| `scoring_ruleset_version` | text | có |  |  |  |
| `scored_as_of` | date | có |  |  |  |
| `rule_group_id` | int | có |  |  |  |
| `rule_group_name` | text | có |  |  |  |

- index `idx_epic_alert_row_cache_alert_level`: btree (alert_level)
- index `idx_epic_alert_row_cache_badge_codes`: gin (badge_codes)
- index `idx_epic_alert_row_cache_current_status`: btree (current_status)
- index `idx_epic_alert_row_cache_index_flags`: gin (index_flags)
- index `idx_epic_alert_row_cache_project_key`: btree (project_key)
- index `idx_epic_alert_row_cache_rule_group`: btree (rule_group_id)
- index `idx_epic_alert_row_cache_sort`: btree (bottom_status_rank, has_data_anomaly, alert_rank, remaining_working_days_rank)
- index `idx_epic_alert_row_cache_ttm_cntt_in_scope`: btree (ttm_cntt_in_scope)

### `epic_field_changes`

**Mới 11/11/2026.** Cache dẫn xuất của section *Epic thay đổi dữ liệu* (màn Chuẩn hoá dữ liệu): mỗi dòng là một lần Start date / R4G Date / Requirement Level / Loại yêu cầu của Epic đổi giữa hai phiên bản liên tiếp trong `issues` — chỉ "có → trống" và "có → giá trị khác". Dựng lại toàn bộ cùng các cache khác (sau import, chạy hằng ngày, tạo lại cache) bằng một câu SQL; màn hình chỉ đọc.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `epic_key` | varchar(50) | không |  | PK |  |
| `layer_at` | timestamptz | không |  | PK | `TIMESTAMP WITH TIME ZONE NOT NULL`aggregated_at của phiên bản mang giá trị mới (lớp dữ liệu phát hiện thay đổi) |
| `field` | varchar(30) | không |  | PK | `VARCHAR(30) NOT NULL`START_DATE / R4G_DATE / REQUIREMENT_LEVEL / REQUEST_TYPE |
| `old_value` | text | không |  |  |  |
| `new_value` | text | có |  |  | `TEXT`Giá trị mới; NULL = trường bị xoá |
| `epic_created_date` | date | có |  |  | `DATE`Created date của Epic (jira_created_at của phiên bản mới nhất) — bộ lọc "Created date từ" của section |
| `computed_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |

- index `idx_epic_field_changes_created`: btree (epic_created_date)

### `ttm_index_global_cache`

Chỉ số toàn công ty TTM-CNTT (QLDA), TTM-CNTT (QA), TTM-E2E (số đếm + %) hiển thị trên banner.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | smallint | không | 1 | PK |  |
| `ttm_eligible` | int | không |  |  |  |
| `ttm_pass` | int | không |  |  |  |
| `ttm_fail` | int | không |  |  |  |
| `ttm_total` | int | không |  |  |  |
| `ttm_pct_precise` | numeric(6,3) | không |  |  |  |
| `qa_eligible` | int | không |  |  |  |
| `qa_pass` | int | không |  |  |  |
| `qa_fail` | int | không |  |  |  |
| `qa_total` | int | không |  |  |  |
| `qa_pct_precise` | numeric(6,3) | không |  |  |  |
| `source_import_batch_id` | int | có |  | FK → import_batches(id) |  |
| `computed_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |
| `e2e_eligible` | int | không | 0 |  |  |
| `e2e_pass` | int | không | 0 |  |  |
| `e2e_fail` | int | không | 0 |  |  |
| `e2e_total` | int | không | 0 |  |  |
| `e2e_pct_precise` | numeric(6,3) | không | 0 |  |  |

- `ttm_index_global_cache_id_check`: CHECK ((id = 1))

### `ttm_dashboard_2_cache`

Số liệu phễu / widget / ma trận / pie chart chưa lọc của TTM Dashboard 2 theo phạm vi quyền (`ALL`, `ADMIN:<id>`, `USER:<id>`) — mục 21.5.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `scope_key` | varchar(64) | không |  | PK |  |
| `scope_fingerprint` | varchar(64) | không |  |  |  |
| `source_computed_at` | text | có |  |  |  |
| `engine_mode` | varchar(16) | không |  |  |  |
| `summary` | jsonb | không |  |  |  |
| `computed_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |

### `ttm_early_start_cache`

Số liệu 4 widget của Báo cáo Epic start sớm (TTM-CNTT (QLDA) và TTM-CNTT start sớm, số Epic fail) theo phạm vi quyền (`ALL`, `ADMIN:<id>`, `USER:<id>`): tính ở lượt mở báo cáo đầu tiên trong ngày, các lượt sau đọc lại; widget TTM-CNTT (actual) ở header TTM Dashboard 2 / Quản trị Epic đọc dòng gần nhất — mục 11.6.1.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `scope_key` | varchar(64) | không |  | PK |  |
| `scope_fingerprint` | varchar(64) | không |  |  |  |
| `cache_date` | date | không |  |  |  |
| `source_computed_at` | text | có |  |  |  |
| `summary` | jsonb | không |  |  |  |
| `computed_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |

### `ttm_dashboard_trend_cache`

**Mới 03/11/2026.** Dòng chữ chạy "So với <ngày>" của TTM Dashboard 2: 6 chỉ số widget (Fail TTM-CNTT, Thiếu lý do, TTM-CNTT %, TTM-E2E %, Sai lệch dữ liệu, Chờ golive) của mỗi phạm vi (`scope_key` như `ttm_dashboard_2_cache`) ở lớp dữ liệu mới nhất và lớp liền trước (đọc từ `ttm_dashboard_metric_history`), cộng chuỗi 7 mốc của biểu đồ *Xu hướng biến động chỉ số* và hai ngày so sánh tuần trước / tháng trước (chỉ góc nhìn toàn công ty). Tính lại ở lần cache đầu ngày, khi Tạo lại cache thủ công và sau mỗi lần import.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `scope_key` | varchar(64) | không |  | PK |  |
| `latest_layer_date` | date | không |  |  |  |
| `compared_layer_date` | date | không |  |  |  |
| `current_values` | jsonb | không |  |  |  |
| `previous_values` | jsonb | không |  |  |  |
| `computed_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |
| `new_fail_epic_keys` | text[] | không | '{}'::text[] |  |  |
| `series` | jsonb | không | '[]'::jsonb |  |  |
| `week_ref` | jsonb | có |  |  |  |
| `month_ref` | jsonb | có |  |  |  |

### `ttm_dashboard_metric_history`

**Mới 03/11/2026.** Chuỗi chỉ số cố định theo ngày: 6 chỉ số widget của từng phạm vi (`scope_key`) ở từng lớp dữ liệu (`layer_date`), ghi MỘT lần khi lớp đó là lớp mới nhất (rule của ngày đó, `source=DAILY`) và không tính lại. Dòng điền bù lần đầu triển khai dùng rule hiện hành (`BACKFILL`). Giữ 400 ngày. Nguồn của biểu đồ xu hướng, 2 message tuần/tháng và dòng so với lớp liền trước.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `scope_key` | varchar(64) | không |  | PK |  |
| `layer_date` | date | không |  | PK |  |
| `metric_values` | jsonb | không |  |  |  |
| `source` | varchar(10) | không | 'DAILY'::character varying |  |  |
| `computed_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |

- `ttm_dashboard_metric_history_source_check`: CHECK (((source)::text = ANY (ARRAY[('DAILY'::character varying)::text, ('BACKFILL'::character varying)::text])))
- index `idx_ttm_dashboard_metric_history_date`: btree (layer_date)

### `ttm_dashboard_fail_history`

**Mới 03/11/2026.** Khóa các Epic Fail TTM-CNTT (Phạm vi của QLDA) của toàn công ty theo từng lớp dữ liệu — mốc để biết Epic nào MỚI chuyển sang Fail so với lớp liền trước.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `layer_date` | date | không |  | PK |  |
| `fail_epic_keys` | text[] | không | '{}'::text[] |  |  |
| `source` | varchar(10) | không | 'DAILY'::character varying |  |  |
| `computed_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |

- `ttm_dashboard_fail_history_source_check`: CHECK (((source)::text = ANY (ARRAY[('DAILY'::character varying)::text, ('BACKFILL'::character varying)::text])))

### `daily_cache_runs`

Mỗi ngày (giờ Việt Nam) 1 dòng: lượt tạo lại cache đầu ngày do lần tải trang đầu tiên kích hoạt (RUNNING / SUCCESS / FAILED, thời lượng, số Epic).

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `run_date` | date | không |  | PK |  |
| `status` | text | không |  |  |  |
| `triggered_by_user_id` | int | có |  | FK → users(id) |  |
| `started_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |
| `finished_at` | timestamptz | có |  |  |  |
| `duration_ms` | int | có |  |  |  |
| `epic_row_count` | int | có |  |  |  |
| `source_import_batch_id` | int | có |  | FK → import_batches(id) |  |
| `attempt_count` | int | không | 1 |  |  |
| `error_message` | text | có |  |  |  |

- `daily_cache_runs_status_check`: CHECK ((status = ANY (ARRAY['RUNNING'::text, 'SUCCESS'::text, 'FAILED'::text])))

### `derived_cache_refresh_lock`

**Mới 05/10/2026.** Khoá (lease) điều phối việc tạo lại cache giữa các instance: `request_seq`, `lease_owner`, `lease_until`, `last_source` — mục 6.4. **Từ 27/10/2026** thêm dấu “cache cũ”: `stale_since` (lần lưu đầu tiên chưa được tạo lại cache) và `stale_reasons` (nguồn: users, projects, domains…); xoá khi một lượt tạo lại bắt đầu sau dấu đó kết thúc.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | smallint | không | 1 | PK |  |
| `request_seq` | bigint | không | 0 |  |  |
| `lease_owner` | varchar(64) | có |  |  |  |
| `lease_until` | timestamptz | có |  |  |  |
| `last_source` | varchar(100) | có |  |  |  |
| `updated_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |
| `stale_since` | timestamptz | có |  |  |  |
| `stale_reasons` | text[] | không | '{}'::text[] |  |  |

- `derived_cache_refresh_lock_id_check`: CHECK ((id = 1))

## 9. Cấu hình hệ thống

```mermaid
erDiagram
    jira_settings {
        smallint id PK
        varchar api_base_url
        varchar view_issue_base_url
        timestamptz updated_at
    }
    data_retention_configs {
        smallint id PK
        int raw_import_retention_days
        timestamptz updated_at
        boolean history_thinning_enabled
        int history_thinning_daily_limit
        timestamptz history_thinning_last_run_at
        varchar history_thinning_last_run_source
        int history_thinning_last_deleted
        int history_thinning_last_remaining
        int history_thinning_updated_by_user_id FK
    }
    dashboard_view_settings {
        smallint id PK
        boolean lead_view_for_all_users
        int updated_by_user_id FK
        timestamptz updated_at
    }
    system_suspension_settings {
        smallint id PK
        boolean is_suspended
        text message_html
        boolean allow_news_letter
        boolean allow_mcp
        timestamptz suspended_at
        int updated_by_user_id FK
        timestamptz updated_at
    }
    schema_migrations {
        varchar filename PK
        timestamptz applied_at
    }
    users {
        int id PK
    }
    users |o--o{ data_retention_configs : "history_thinning_updated_by_user_id"
    users |o--o{ dashboard_view_settings : "updated_by_user_id"
    users |o--o{ system_suspension_settings : "updated_by_user_id"
```

Bảng tham chiếu ngoài nhóm (chỉ vẽ khoá chính): `users`.

### `jira_settings`

Hai bảng cấu hình singleton lưu Cấu hình tích hợp Jira và số ngày lưu giữ dữ liệu raw import.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | smallint | không | 1 | PK |  |
| `api_base_url` | varchar(500) | không | ''::character varying |  |  |
| `view_issue_base_url` | varchar(500) | không | ''::character varying |  |  |
| `updated_at` | timestamptz | có | CURRENT_TIMESTAMP |  |  |

- `jira_settings_id_check`: CHECK ((id = 1))

### `data_retention_configs`

Hai bảng cấu hình singleton lưu Cấu hình tích hợp Jira và số ngày lưu giữ dữ liệu raw import.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | smallint | không |  | PK |  |
| `raw_import_retention_days` | int | không | 30 |  |  |
| `updated_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |
| `history_thinning_enabled` | boolean | không | false |  |  |
| `history_thinning_daily_limit` | int | không | 50000 |  |  |
| `history_thinning_last_run_at` | timestamptz | có |  |  |  |
| `history_thinning_last_run_source` | varchar(10) | có |  |  |  |
| `history_thinning_last_deleted` | int | có |  |  |  |
| `history_thinning_last_remaining` | int | có |  |  |  |
| `history_thinning_updated_by_user_id` | int | có |  | FK → users(id) |  |

- `data_retention_configs_history_thinning_daily_limit_check`: CHECK (((history_thinning_daily_limit >= 1000) AND (history_thinning_daily_limit <= 1000000)))
- `data_retention_configs_history_thinning_last_run_source_check`: CHECK (((history_thinning_last_run_source IS NULL) OR ((history_thinning_last_run_source)::text = ANY (ARRAY[('DAILY'::character varying)::text, ('MANUAL'::character varying)::text]))))
- `data_retention_configs_id_check`: CHECK ((id = 1))
- `data_retention_configs_raw_import_retention_days_check`: CHECK (((raw_import_retention_days >= 7) AND (raw_import_retention_days <= 3650)))

### `dashboard_view_settings`

**Mới 14/10/2026.** Công tắc "Dashboard Lead view cho tất cả user" (`lead_view_for_all_users`, mặc định bật) — Quản trị hệ thống → Dashboard, mục 21.9.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | smallint | không | 1 | PK |  |
| `lead_view_for_all_users` | boolean | không | true |  |  |
| `updated_by_user_id` | int | có |  | FK → users(id) |  |
| `updated_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |

- `dashboard_view_settings_id_check`: CHECK ((id = 1))

### `system_suspension_settings`

**Mới 08/11/2026.** "Tạm dừng hệ thống" (Quản trị hệ thống → Tạm dừng hệ thống, SUPERADMIN, một dòng `id = 1`): công tắc `is_suspended`, nội dung trang toàn màn hình `/suspended` (`message_html`, đã lọc an toàn trước khi lưu), ngoại lệ `allow_news_letter` (Bản tin) và `allow_mcp` (MCP Server). Mỗi lần lưu ghi một dòng `audit_logs` (SYSTEM_SUSPEND / SYSTEM_RESUME / SYSTEM_SUSPENSION_UPDATE).

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | smallint | không | 1 | PK |  |
| `is_suspended` | boolean | không | false |  |  |
| `message_html` | text | không | ''::text |  |  |
| `allow_news_letter` | boolean | không | false |  |  |
| `allow_mcp` | boolean | không | false |  |  |
| `suspended_at` | timestamptz | có |  |  | Thời điểm bắt đầu đợt tạm dừng đang có hiệu lực; NULL khi hệ thống hoạt động bình thường. |
| `updated_by_user_id` | int | có |  | FK → users(id) |  |
| `updated_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |

- `system_suspension_settings_id_check`: CHECK ((id = 1))

### `schema_migrations`

Sổ theo dõi migration: mỗi file `db/migrations/*.sql` đã chạy là một dòng (`filename`, `applied_at`). Do `scripts/migrate-db.js` tự tạo và ghi; file cài đặt `db/install/ttm-monitor-schema.sql` ghi sẵn toàn bộ migration đã có để DB mới chỉ nhận migration phát sinh sau.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `filename` | varchar(255) | không |  | PK |  |
| `applied_at` | timestamptz | có | CURRENT_TIMESTAMP |  |  |

## 10. Popup & Banner thông báo

```mermaid
erDiagram
    ad_popups {
        int id PK
        varchar campaign_name
        boolean is_active
        int max_impressions
        text message
        varchar image_url
        varchar click_url
        date start_date
        date end_date
        timestamptz created_at
        timestamptz updated_at
        int timeout_seconds
        boolean force_view
        int width_percent
        int height_percent
    }
    ad_popup_impressions {
        int popup_id PK, FK
        int user_id PK, FK
        int shown_count
        timestamptz last_shown_at
    }
    info_banners {
        int id PK
        varchar name
        text message
        varchar banner_type
        varchar screen_key
        boolean is_active
        date start_date
        date end_date
        timestamptz created_at
        timestamptz updated_at
    }
    float_message_settings {
        smallint id PK
        text message_text
        boolean is_active
        date start_date
        date end_date
        int auto_hide_seconds
        boolean dismissible
        varchar position
        int updated_by_user_id FK
        timestamptz updated_at
        text url
        boolean open_in_new_tab
        boolean highlight_border
    }
    float_message_priorities {
        varchar code PK
        smallint priority
        int updated_by_user_id FK
        timestamptz updated_at
    }
    shout_box_messages {
        bigint id PK
        int user_id FK
        text user_name
        varchar content
        boolean is_deleted
        timestamptz deleted_at
        int deleted_by FK
        timestamptz created_at
        text username
        text_array mentions
        timestamptz recalled_at
    }
    shout_box_mention_flags {
        int user_id PK, FK
        bigint message_id PK, FK
        timestamptz created_at
    }
    users {
        int id PK
    }
    ad_popups ||--o{ ad_popup_impressions : "popup_id"
    users ||--o{ ad_popup_impressions : "user_id"
    users |o--o{ float_message_settings : "updated_by_user_id"
    users |o--o{ float_message_priorities : "updated_by_user_id"
    users |o--o{ shout_box_messages : "deleted_by"
    users ||--o{ shout_box_messages : "user_id"
    shout_box_messages ||--o{ shout_box_mention_flags : "message_id"
    users ||--o{ shout_box_mention_flags : "user_id"
```

Bảng tham chiếu ngoài nhóm (chỉ vẽ khoá chính): `users`.

### `ad_popups`

Cấu hình Popup quảng cáo toàn màn hình cho mọi user đã đăng nhập (mục 14).

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | int (tự tăng) | không |  | PK |  |
| `campaign_name` | varchar(200) | không |  |  |  |
| `is_active` | boolean | không | true |  |  |
| `max_impressions` | int | không | 2 |  |  |
| `message` | text | không |  |  |  |
| `image_url` | varchar(500) | có |  |  |  |
| `click_url` | varchar(500) | có |  |  |  |
| `start_date` | date | không |  |  |  |
| `end_date` | date | không |  |  |  |
| `created_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |
| `updated_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |
| `timeout_seconds` | int | không | 15 |  |  |
| `force_view` | boolean | không | false |  |  |
| `width_percent` | int | có |  |  |  |
| `height_percent` | int | có |  |  |  |

- `ad_popups_height_percent_check`: CHECK (((height_percent IS NULL) OR ((height_percent >= 1) AND (height_percent <= 100))))
- `ad_popups_max_impressions_check`: CHECK ((max_impressions > 0))
- `ad_popups_timeout_seconds_check`: CHECK ((timeout_seconds > 0))
- `ad_popups_width_percent_check`: CHECK (((width_percent IS NULL) OR ((width_percent >= 1) AND (width_percent <= 100))))
- `chk_ad_popups_date_range`: CHECK ((end_date >= start_date))

### `ad_popup_impressions`

Đếm số lần một popup đã hiện cho từng user, so với `max_impressions`.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `popup_id` | int | không |  | PK, FK → ad_popups(id) |  |
| `user_id` | int | không |  | PK, FK → users(id) |  |
| `shown_count` | int | không | 0 |  |  |
| `last_shown_at` | timestamptz | có |  |  |  |

### `info_banners`

Cấu hình Banner thông báo (Mặc định toàn hệ thống hoặc theo từng màn hình, mục 15).

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | int (tự tăng) | không |  | PK |  |
| `name` | varchar(200) | không |  |  |  |
| `message` | text | không |  |  |  |
| `banner_type` | varchar(20) | không |  |  |  |
| `screen_key` | varchar(200) | có |  |  |  |
| `is_active` | boolean | không | true |  |  |
| `start_date` | date | không |  |  |  |
| `end_date` | date | có |  |  |  |
| `created_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |
| `updated_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |

- `chk_info_banners_date_range`: CHECK (((end_date IS NULL) OR (end_date >= start_date)))
- `info_banners_banner_type_check`: CHECK (((banner_type)::text = ANY (ARRAY[('DEFAULT'::character varying)::text, ('PER_SCREEN'::character varying)::text])))
- index `uq_info_banners_single_default`: UNIQUE btree (banner_type) WHERE ((banner_type)::text = 'DEFAULT'::text)

### `float_message_settings`

**Mới 17/11/2026.** "Float message" (Quản trị hệ thống → Float message, SUPERADMIN, một dòng `id = 1`): hộp thông báo nổi bo tròn có icon message, hiện cho mọi user đã đăng nhập. Nội dung một dòng văn bản thuần (`message_text`, tối đa 256 ký tự), công tắc `is_active`, khoảng ngày `start_date`–`end_date` (giờ Việt Nam, tính cả hai đầu), `auto_hide_seconds` (NULL = luôn hiển thị), `dismissible` (nút X), `position` (TOP_RIGHT / BOTTOM_RIGHT — góc phải dưới hiện sau popup thông báo). Mỗi lần lưu ghi một dòng `audit_logs` (FLOAT_MESSAGE_UPDATE).

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | smallint | không | 1 | PK |  |
| `message_text` | text | không | ''::text |  |  |
| `is_active` | boolean | không | false |  |  |
| `start_date` | date | có |  |  |  |
| `end_date` | date | có |  |  |  |
| `auto_hide_seconds` | int | có |  |  | Số giây trước khi message tự biến mất (1–3600); NULL = luôn hiển thị. |
| `dismissible` | boolean | không | true |  |  |
| `position` | varchar(20) | không | 'BOTTOM_RIGHT'::character varying |  | TOP_RIGHT (góc phải phía trên, dưới header) hoặc BOTTOM_RIGHT (góc phải phía dưới). |
| `updated_by_user_id` | int | có |  | FK → users(id) |  |
| `updated_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |
| `url` | text | có |  |  | Mới 18/11/2026. URL mở khi bấm vào message (http/https hoặc đường dẫn nội bộ bắt đầu bằng /); NULL = không bấm được. |
| `open_in_new_tab` | boolean | không | false |  | TRUE = mở URL ở tab mới; FALSE (mặc định) = tab hiện tại. |
| `highlight_border` | boolean | không | false |  | TRUE = viền nâu nổi bật như thông báo My assigned tasks; mặc định FALSE. |

- `float_message_dates_ordered`: CHECK (((start_date IS NULL) OR (end_date IS NULL) OR (start_date <= end_date)))
- `float_message_settings_auto_hide_seconds_check`: CHECK (((auto_hide_seconds IS NULL) OR ((auto_hide_seconds >= 1) AND (auto_hide_seconds <= 3600))))
- `float_message_settings_id_check`: CHECK ((id = 1))
- `float_message_settings_position_check`: CHECK ((("position")::text = ANY ((ARRAY['TOP_RIGHT'::character varying, 'BOTTOM_RIGHT'::character varying])::text[])))
- `float_message_url_length`: CHECK (((url IS NULL) OR ((char_length(url) >= 1) AND (char_length(url) <= 2048))))

### `float_message_priorities`

**Mới 18/11/2026.** Thứ tự ưu tiên (1 chữ số, 1 = ưu tiên nhất) của hai Float message hệ thống trong hàng đợi: `FM-001` Thông báo Tạo cache, `FM-002` My assigned tasks. Message cấu hình ở Quản trị hệ thống (`FM-003`) luôn ở mức cuối nên không lưu ở đây. Cùng thứ tự thì xếp theo mã A-Z.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `code` | varchar(10) | không |  | PK | Mã float message tự sinh: FM-001 hoặc FM-002. |
| `priority` | smallint | không |  |  | Thứ tự ưu tiên 1–8 (1 = ưu tiên nhất). |
| `updated_by_user_id` | int | có |  | FK → users(id) |  |
| `updated_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |

- `float_message_priorities_code_check`: CHECK (((code)::text = ANY ((ARRAY['FM-001'::character varying, 'FM-002'::character varying])::text[])))
- `float_message_priorities_priority_check`: CHECK (((priority >= 1) AND (priority <= 8)))

### `shout_box_messages`

**Mới 11/12/2026 (REQ-20261211-01; nâng cấp REQ-20261211-02).** "QLDALÔ" (trước là "Shout box") — kênh chat chung của mọi user đăng nhập: mỗi dòng là một tin nhắn (content tối đa 100 ký tự, CHECK 1..100). `user_name` là snapshot họ tên lúc gửi; `username` là snapshot username (local-part email, lowercase) dùng hiển thị "{username}:{content}". `mentions` (TEXT[]) là danh sách username được @tag trong tin — sinh mention_flag cho user được tag. `recalled_at` đánh dấu tin đã bị chủ sở hữu thu hồi trong 24h (content → '~~Đã thu hồi~~'). `is_deleted`/`deleted_at`/`deleted_by` là xoá mềm của SUPERADMIN/ADMIN (moderation). Retention 30 ngày do `runDailyHousekeeping` dọn. Chống spam (10s cooldown, 3 tin/phút) do service/API chặn server-side, dùng index (user_id, created_at).

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | bigint (tự tăng) | không |  | PK |  |
| `user_id` | int | không |  | FK → users(id) |  |
| `user_name` | text | không |  |  |  |
| `content` | varchar(100) | không |  |  |  |
| `is_deleted` | boolean | không | false |  |  |
| `deleted_at` | timestamptz | có |  |  |  |
| `deleted_by` | int | có |  | FK → users(id) |  |
| `created_at` | timestamptz | không | now() |  |  |
| `username` | text | không | ''::text |  |  |
| `mentions` | text[] | không | '{}'::text[] |  |  |
| `recalled_at` | timestamptz | có |  |  |  |

- `shout_box_messages_content_check`: CHECK (((char_length((content)::text) >= 1) AND (char_length((content)::text) <= 100)))
- index `idx_shout_box_messages_created_at`: btree (created_at)
- index `idx_shout_box_messages_user_created`: btree (user_id, created_at)

### `shout_box_mention_flags`

**Mới 11/12/2026 (REQ-20261211-02).** Cờ mention chưa đọc của QLDALÔ: một row = "tin `message_id` là lần @tag gần nhất mà user `user_id` chưa xem". Khi user được tag mở popup QLDALÔ → tự mở + scroll tới tin đó rồi xoá row (clear flag). PK (user_id, message_id) nên mỗi user chỉ 1 flag cho tin tag cuối; FK ON DELETE CASCADE dọn theo khi xoá tin.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `user_id` | int | không |  | PK, FK → users(id) |  |
| `message_id` | bigint | không |  | PK, FK → shout_box_messages(id) |  |
| `created_at` | timestamptz | không | now() |  |  |

- index `idx_shout_box_mention_flags_user_created`: btree (user_id, created_at)

## 11. Bản tin

```mermaid
erDiagram
    news_letter_articles {
        int id PK
        varchar title
        text summary
        int category_id FK
        text_array visible_roles
        boolean is_published
        timestamptz first_published_at
        uuid header_image_id FK
        text content_html
        int created_by FK
        timestamptz created_at
        int updated_by FK
        timestamptz updated_at
        int view_count
        boolean hidden_from_menu
        boolean is_pinned
        timestamptz pinned_at
        varchar short_title
        varchar slug
    }
    news_letter_categories {
        int id PK
        varchar name
        int created_by FK
        timestamptz created_at
        timestamptz updated_at
        boolean expanded
    }
    news_letter_images {
        uuid id PK
        int article_id FK
        varchar kind
        varchar mime_type
        int byte_size
        bytea data
        int created_by FK
        timestamptz created_at
    }
    news_letter_article_edits {
        int id PK
        int article_id FK
        int edited_by FK
        timestamptz edited_at
    }
    news_letter_reads {
        int user_id PK, FK
        int article_id PK, FK
        timestamptz read_at
    }
    users {
        int id PK
    }
    news_letter_categories |o--o{ news_letter_articles : "category_id"
    users |o--o{ news_letter_articles : "created_by"
    news_letter_images |o--o{ news_letter_articles : "header_image_id"
    users |o--o{ news_letter_articles : "updated_by"
    users |o--o{ news_letter_categories : "created_by"
    news_letter_articles |o--o{ news_letter_images : "article_id"
    users |o--o{ news_letter_images : "created_by"
    news_letter_articles ||--o{ news_letter_article_edits : "article_id"
    users |o--o{ news_letter_article_edits : "edited_by"
    news_letter_articles ||--o{ news_letter_reads : "article_id"
    users ||--o{ news_letter_reads : "user_id"
```

Bảng tham chiếu ngoài nhóm (chỉ vẽ khoá chính): `users`.

### `news_letter_articles`

Bài viết của Bản tin (`/news-letter`, SUPERADMIN soạn): tiêu đề, tóm tắt, phân loại, role được xem (`visible_roles`), Published (tắt = nháp, chỉ tác giả xem), `first_published_at` (thứ tự bài), ảnh header, nội dung HTML đã lọc ở server — mục 11.8.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | int (tự tăng) | không |  | PK |  |
| `title` | varchar(300) | không |  |  |  |
| `summary` | text | có |  |  |  |
| `category_id` | int | có |  | FK → news_letter_categories(id) |  |
| `visible_roles` | text[] | không | ARRAY['SUPERADMIN'::text, 'ADMIN'::text, 'SUPERVISOR'::text, 'USER'::text] |  |  |
| `is_published` | boolean | không | false |  |  |
| `first_published_at` | timestamptz | có |  |  |  |
| `header_image_id` | uuid | có |  | FK → news_letter_images(id) |  |
| `content_html` | text | không | ''::text |  |  |
| `created_by` | int | có |  | FK → users(id) |  |
| `created_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |
| `updated_by` | int | có |  | FK → users(id) |  |
| `updated_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |
| `view_count` | int | không | 0 |  |  |
| `hidden_from_menu` | boolean | không | false |  | `BOOLEAN NOT NULL DEFAULT false`"Ẩn trên menu" (10/11/2026): bài viết vẫn mở được qua link, không hiện ở mục lục, bài trước / sau, chấm chưa đọc và MCP — SUPERADMIN vẫn thấy trên menu |
| `is_pinned` | boolean | không | false |  | `BOOLEAN NOT NULL DEFAULT false`"Ghim bài viết" (10/11/2026): hiện trên đầu cột mục lục (trên "Mới nhất", có biểu tượng ghim) và trên ticker phía trên bài viết; vẫn nằm trong thư mục |
| `pinned_at` | timestamptz | có |  |  | `TIMESTAMP WITH TIME ZONE`Lúc bài viết được ghim (giữ nguyên khi còn ghim, NULL khi bỏ ghim) — bài ghim mới nhất đứng trước |
| `short_title` | varchar(50) | có |  |  | `VARCHAR(50)`"Tiêu đề ngắn" (20/11/2026, không bắt buộc): hiển thị trên menu thay `title`; bỏ trống thì menu dùng `title` |
| `slug` | varchar(80) | có |  |  | `VARCHAR(80)` (unique, nhiều NULL)URL bài viết thay cho id — rút gọn từ `short_title` (bỏ dấu VN, dấu cách→`_`, giữ hoa/thường); bài không có `short_title` thì NULL và URL dùng id |

- index `idx_news_letter_articles_category`: btree (category_id)
- index `idx_news_letter_articles_order`: btree (first_published_at DESC, id DESC)
- index `uq_news_letter_articles_slug`: UNIQUE btree (slug) WHERE (slug IS NOT NULL)

### `news_letter_categories`

Phân loại bài viết Bản tin (tên không trùng, không xoá được khi còn bài viết dùng).

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | int (tự tăng) | không |  | PK |  |
| `name` | varchar(120) | không |  |  |  |
| `created_by` | int | có |  | FK → users(id) |  |
| `created_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |
| `updated_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |
| `expanded` | boolean | không | false |  | `BOOLEAN NOT NULL DEFAULT false`"Expand" (20/11/2026): thư mục này mở sẵn trong menu bên trái hiển thị các đầu mục tin; mặc định collapsed |

- index `uq_news_letter_categories_name`: UNIQUE btree (lower((name)::text))

### `news_letter_images`

Ảnh của Bản tin lưu trong CSDL (bytea): 1 ảnh header + tối đa 4 ảnh nội dung mỗi bài; ảnh upload chưa gắn bài (`article_id` NULL) bị dọn sau 1 ngày.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | uuid | không |  | PK |  |
| `article_id` | int | có |  | FK → news_letter_articles(id) |  |
| `kind` | varchar(10) | không |  |  |  |
| `mime_type` | varchar(40) | không |  |  |  |
| `byte_size` | int | không |  |  |  |
| `data` | bytea | không |  |  |  |
| `created_by` | int | có |  | FK → users(id) |  |
| `created_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |

- `news_letter_images_kind_check`: CHECK (((kind)::text = ANY (ARRAY[('HEADER'::character varying)::text, ('INLINE'::character varying)::text])))
- index `idx_news_letter_images_article`: btree (article_id)

### `news_letter_article_edits`

Lịch sử thay đổi của bài viết Bản tin — giữ 5 lần sửa gần nhất.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | int (tự tăng) | không |  | PK |  |
| `article_id` | int | không |  | FK → news_letter_articles(id) |  |
| `edited_by` | int | có |  | FK → users(id) |  |
| `edited_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |

- index `idx_news_letter_article_edits_article`: btree (article_id, edited_at DESC)

### `news_letter_reads`

Người dùng đã mở bài viết nào — chấm đỏ trên menu Bản tin khi có bài published chưa đọc.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `user_id` | int | không |  | PK, FK → users(id) |  |
| `article_id` | int | không |  | PK, FK → news_letter_articles(id) |  |
| `read_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |

## 12. Change log (Release Notes)

```mermaid
erDiagram
    change_log {
        int id PK
        text version
        date change_date
        text detail
        timestamptz created_at
    }
```

### `change_log`

Ghi chú thay đổi phiên bản — Release Notes (`/change-log`, ADMIN trở lên xem): mỗi row là **1 mục thay đổi** (`detail`), gom theo `change_date` (1 dòng bảng/ngày, mỗi mục là 1 bullet); `version` là build stamp (`version.json`) của bản phát hành. Ghi bởi AI agent / chủ sản phẩm qua SQL INSERT hoặc migration (xem AGENTS.md § "Change log").

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | int (tự tăng) | không |  | PK |  |
| `version` | text | không |  |  | `TEXT NOT NULL`Build stamp (`yymmdd.hhmm`) của bản phát hành đưa thay đổi này lên |
| `change_date` | date | không |  |  | `DATE NOT NULL`Ngày thực hiện thay đổi (chỉ giá trị ngày/tháng/năm) — trang gom theo cột này |
| `detail` | text | không |  |  | `TEXT NOT NULL`Một mục thay đổi (mỗi mục = 1 bullet trong row của ngày) |
| `created_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |

- index `idx_change_log_date`: btree (change_date DESC, id DESC)

## 13. SSO, API Key, token import & MCP Server

```mermaid
erDiagram
    api_keys {
        int id PK
        varchar key_name
        varchar app_name
        varchar api_key UK
        boolean is_active
        boolean is_unlimited
        date valid_from
        date valid_to
        timestamptz created_at
        timestamptz updated_at
    }
    sso_auth_codes {
        int id PK
        varchar code UK
        int api_key_id FK
        int user_id FK
        text redirect_uri
        boolean is_used
        timestamptz expires_at
        timestamptz created_at
    }
    import_api_settings {
        smallint id PK
        text api_token
        timestamptz updated_at
        int updated_by_user_id FK
    }
    mcp_settings {
        smallint id PK
        boolean is_enabled
        timestamptz updated_at
        int updated_by FK
    }
    mcp_access_tokens {
        int id PK
        int user_id FK
        varchar token_name
        varchar token_prefix
        varchar token_hash UK
        timestamptz last_used_at
        timestamptz revoked_at
        timestamptz created_at
    }
    mcp_access_daily_stats {
        int user_id PK, FK
        date stat_date PK
        int access_count
    }
    mcp_oauth_clients {
        int id PK
        varchar client_id UK
        varchar client_name
        jsonb redirect_uris
        timestamptz created_at
    }
    mcp_oauth_authorization_codes {
        int id PK
        varchar code UK
        varchar client_id
        varchar client_name
        int user_id FK
        text redirect_uri
        varchar code_challenge
        timestamptz expires_at
        timestamptz used_at
        timestamptz created_at
    }
    users {
        int id PK
    }
    api_keys ||--o{ sso_auth_codes : "api_key_id"
    users ||--o{ sso_auth_codes : "user_id"
    users |o--o{ import_api_settings : "updated_by_user_id"
    users |o--o{ mcp_settings : "updated_by"
    users ||--o{ mcp_access_tokens : "user_id"
    users ||--o{ mcp_access_daily_stats : "user_id"
    users ||--o{ mcp_oauth_authorization_codes : "user_id"
```

Bảng tham chiếu ngoài nhóm (chỉ vẽ khoá chính): `users`.

### `api_keys`

API key cấp cho ứng dụng ngoài dùng làm client_id trong luồng SSO (mục 17).

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | int (tự tăng) | không |  | PK |  |
| `key_name` | varchar(255) | không |  |  |  |
| `app_name` | varchar(255) | không |  |  |  |
| `api_key` | varchar(255) | không |  | UK |  |
| `is_active` | boolean | không | true |  |  |
| `is_unlimited` | boolean | không | true |  |  |
| `valid_from` | date | có |  |  |  |
| `valid_to` | date | có |  |  |  |
| `created_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |
| `updated_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |

- `chk_api_keys_validity`: CHECK (((is_unlimited = true) OR ((valid_from IS NOT NULL) AND ((valid_to IS NULL) OR (valid_to >= valid_from)))))
- index `idx_api_keys_active`: btree (is_active)

### `sso_auth_codes`

Mã ủy quyền SSO dùng 1 lần, hết hạn sau 5 phút (mục 17).

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | int (tự tăng) | không |  | PK |  |
| `code` | varchar(255) | không |  | UK |  |
| `api_key_id` | int | không |  | FK → api_keys(id) |  |
| `user_id` | int | không |  | FK → users(id) |  |
| `redirect_uri` | text | không |  |  |  |
| `is_used` | boolean | không | false |  |  |
| `expires_at` | timestamptz | không |  |  |  |
| `created_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |

- index `idx_sso_auth_codes_code`: btree (code)
- index `idx_sso_auth_codes_expires`: btree (expires_at)

### `import_api_settings`

**Mới 13/11/2026.** Singleton (id = 1) giữ token Bearer của API import tự động `POST /api/data-source/import/auto` (công cụ crawl Jira), thay cho biến môi trường `IMPORT_API_TOKEN`. SUPERADMIN đặt / tạo / xoá ở Quản trị hệ thống → Token import tự động. NULL = chưa cấu hình (API trả 503). Không nằm trong Smart export.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | smallint | không | 1 | PK |  |
| `api_token` | text | có |  |  | `TEXT`Token dạng rõ (ứng dụng chạy trong mạng nội bộ); NULL = chưa cấu hình |
| `updated_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |
| `updated_by_user_id` | int | có |  | FK → users(id) |  |

- `import_api_settings_id_check`: CHECK ((id = 1))

### `mcp_settings`

Công tắc singleton bật/tắt toàn bộ MCP Server (mục 16).

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | smallint | không | 1 | PK |  |
| `is_enabled` | boolean | không | false |  |  |
| `updated_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |
| `updated_by` | int | có |  | FK → users(id) |  |

- `chk_mcp_settings_singleton`: CHECK ((id = 1))

### `mcp_access_tokens`

Personal Access Token để AI chatbot kết nối MCP thay mặt một user cụ thể (mục 16).

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | int (tự tăng) | không |  | PK |  |
| `user_id` | int | không |  | FK → users(id) |  |
| `token_name` | varchar(255) | không |  |  |  |
| `token_prefix` | varchar(32) | không |  |  |  |
| `token_hash` | varchar(255) | không |  | UK |  |
| `last_used_at` | timestamptz | có |  |  |  |
| `revoked_at` | timestamptz | có |  |  |  |
| `created_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |

- index `idx_mcp_access_tokens_hash`: btree (token_hash)
- index `idx_mcp_access_tokens_user`: btree (user_id)

### `mcp_access_daily_stats`

Thống kê số lượt gọi MCP theo ngày/user, tự dọn sau 90 ngày (mục 16).

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `user_id` | int | không |  | PK, FK → users(id) |  |
| `stat_date` | date | không |  | PK |  |
| `access_count` | int | không | 0 |  |  |

- index `idx_mcp_access_daily_stats_date`: btree (stat_date)

### `mcp_oauth_clients`

Đăng ký client OAuth động (RFC 7591) cho AI chatbot dùng luồng OAuth kết nối MCP (mục 16).

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | int (tự tăng) | không |  | PK |  |
| `client_id` | varchar(64) | không |  | UK |  |
| `client_name` | varchar(255) | không |  |  |  |
| `redirect_uris` | jsonb | không |  |  |  |
| `created_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |

### `mcp_oauth_authorization_codes`

Mã ủy quyền ngắn hạn cho luồng MCP OAuth 2.0 + PKCE (mục 16).

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | int (tự tăng) | không |  | PK |  |
| `code` | varchar(255) | không |  | UK |  |
| `client_id` | varchar(2048) | không |  |  |  |
| `client_name` | varchar(255) | không |  |  |  |
| `user_id` | int | không |  | FK → users(id) |  |
| `redirect_uri` | text | không |  |  |  |
| `code_challenge` | varchar(255) | không |  |  |  |
| `expires_at` | timestamptz | không |  |  |  |
| `used_at` | timestamptz | có |  |  |  |
| `created_at` | timestamptz | không | CURRENT_TIMESTAMP |  |  |

- index `idx_mcp_oauth_codes_code`: btree (code)
- index `idx_mcp_oauth_codes_expires`: btree (expires_at)

## 14. Nhật ký & thống kê sử dụng

```mermaid
erDiagram
    audit_logs {
        int id PK
        int user_id FK
        varchar action
        varchar entity_type
        varchar entity_id
        timestamptz created_at
    }
    user_usage_daily_stats {
        int user_id PK, FK
        date stat_date PK
        int login_count
        int feature_count
        int data_count
    }
    visit_logs {
        bigint id PK
        varchar event_type
        varchar screen_key
        int user_id FK
        timestamptz created_at
    }
    visit_log_rollups {
        varchar event_type PK
        varchar screen_key PK
        int user_id PK
        bigint visit_count
        timestamptz updated_at
    }
    users {
        int id PK
    }
    users |o--o{ audit_logs : "user_id"
    users ||--o{ user_usage_daily_stats : "user_id"
    users |o--o{ visit_logs : "user_id"
```

Bảng tham chiếu ngoài nhóm (chỉ vẽ khoá chính): `users`.

### `audit_logs`

Nhật ký ghi nhận các thao tác quan trọng trên hệ thống (kể cả xoá Epic vĩnh viễn); job dọn hằng ngày xoá dòng quá 180 ngày.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | int (tự tăng) | không |  | PK |  |
| `user_id` | int | có |  | FK → users(id) |  |
| `action` | varchar(100) | không |  |  |  |
| `entity_type` | varchar(50) | không |  |  |  |
| `entity_id` | varchar(100) | không |  |  |  |
| `created_at` | timestamptz | có | CURRENT_TIMESTAMP |  |  |

### `user_usage_daily_stats`

Thống kê tần suất tương tác và sử dụng tính năng theo ngày của từng user.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `user_id` | int | không |  | PK, FK → users(id) |  |
| `stat_date` | date | không |  | PK |  |
| `login_count` | int | không | 0 |  |  |
| `feature_count` | int | không | 0 |  |  |
| `data_count` | int | không | 0 |  |  |

- index `idx_user_usage_daily_stats_date`: btree (stat_date)
- index `idx_user_usage_daily_stats_user`: btree (user_id)

### `visit_logs`

Ghi nhận nhật ký lượt đăng nhập ứng dụng (APP_LOGIN) và lượt xem 3 màn hình trọng điểm (SCREEN_VIEW cho TTM Dashboard 2, Quản trị Epic, Báo cáo Epic) phục vụ tính năng Visit Counter (mục 18).

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | bigint (tự tăng) | không |  | PK |  |
| `event_type` | varchar(20) | không |  |  |  |
| `screen_key` | varchar(50) | có |  |  |  |
| `user_id` | int | có |  | FK → users(id) |  |
| `created_at` | timestamptz | có | CURRENT_TIMESTAMP |  |  |

- index `idx_visit_logs_screen_created`: btree (screen_key, created_at)
- index `idx_visit_logs_type_created`: btree (event_type, created_at)
- index `idx_visit_logs_user_created`: btree (user_id, created_at)

### `visit_log_rollups`

Số lượt truy cập LŨY KẾ của các dòng `visit_logs` cũ hơn ngày T-15 (đã bị cuốn vào đây rồi xóa; theo `event_type`, `screen_key`, `user_id`) để các số "Tổng (lũy kế)" của Visit Counter không tụt khi job dọn dẹp xóa dòng cũ. `screen_key=''`: không có màn hình; `user_id=0`: user đã bị xóa.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `event_type` | varchar(20) | không |  | PK |  |
| `screen_key` | varchar(50) | không | ''::character varying | PK |  |
| `user_id` | int | không | 0 | PK |  |
| `visit_count` | bigint | không | 0 |  |  |
| `updated_at` | timestamptz | có | CURRENT_TIMESTAMP |  |  |

## 15. Góc Pet (game)

```mermaid
erDiagram
    game_player_states {
        int user_id PK, FK
        jsonb state
        timestamptz last_heartbeat_at
        timestamptz updated_at
    }
    game_feed {
        bigint id PK
        int actor_user_id FK
        varchar type
        varchar visibility
        date event_date
        jsonb payload
        timestamptz created_at
    }
    game_feed_prefs {
        int user_id PK, FK
        jsonb prefs
        timestamptz updated_at
    }
    game_rng_log {
        bigint id PK
        int user_id FK
        varchar event
        date event_date
        jsonb odds
        double_precision roll
        double_precision variant_roll
        varchar result
        boolean clover
        boolean forced
        timestamptz created_at
    }
    game_pet_pairs {
        bigint id PK
        varchar status
        int requester_user_id FK
        varchar requester_pet_id
        int target_user_id FK
        varchar target_pet_id
        date requested_on
        date started_on
        date next_birth_on
        int births_count
        date ended_on
        varchar ended_by
        timestamptz created_at
        timestamptz updated_at
    }
    users {
        int id PK
    }
    users ||--o| game_player_states : "user_id"
    users ||--o{ game_feed : "actor_user_id"
    users ||--o| game_feed_prefs : "user_id"
    users ||--o{ game_rng_log : "user_id"
    users ||--o{ game_pet_pairs : "requester_user_id"
    users ||--o{ game_pet_pairs : "target_user_id"
```

Bảng tham chiếu ngoài nhóm (chỉ vẽ khoá chính): `users`.

### `game_player_states`

Trạng thái game của từng người chơi (trứng, pet, kỷ niệm, số phút hoạt động 60 ngày gần nhất) dạng JSON. Chỉ module `src/modules/game` đọc/ghi; số phút KHÔNG được đưa vào báo cáo admin (BRD 17 BR-09).

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `user_id` | int | không |  | PK, FK → users(id) |  |
| `state` | jsonb | không |  |  |  |
| `last_heartbeat_at` | timestamptz | có |  |  |  |
| `updated_at` | timestamptz | không | now() |  |  |

### `game_feed`

Bảng tin Góc Pet: tin công khai (nở trứng, pet lên Huyền thoại) và thông báo riêng (trứng thối, đói, bỏ nhà, tèo) chỉ người đó đọc được.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | bigint (tự tăng) | không |  | PK |  |
| `actor_user_id` | int | không |  | FK → users(id) |  |
| `type` | varchar(40) | không |  |  |  |
| `visibility` | varchar(10) | không |  |  |  |
| `event_date` | date | không |  |  |  |
| `payload` | jsonb | không | '{}'::jsonb |  |  |
| `created_at` | timestamptz | không | now() |  |  |

- `game_feed_visibility_check`: CHECK (((visibility)::text = ANY ((ARRAY['public'::character varying, 'private'::character varying])::text[])))
- index `idx_game_feed_actor`: btree (actor_user_id)
- index `idx_game_feed_event_date`: btree (event_date DESC, id DESC)

### `game_feed_prefs`

Cài đặt bảng tin của từng người: loại tin đã tắt, người đã ẩn, tin đã xem.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `user_id` | int | không |  | PK, FK → users(id) |  |
| `prefs` | jsonb | không |  |  |  |
| `updated_at` | timestamptz | không | now() |  |  |

### `game_rng_log`

Nhật ký mỗi lần quay nở trứng kèm bảng tỉ lệ đã dùng (kiểm tra lại kết quả ngẫu nhiên, BRD 17 BR-08). Chỉ admin.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | bigint (tự tăng) | không |  | PK |  |
| `user_id` | int | không |  | FK → users(id) |  |
| `event` | varchar(20) | không | 'hatch'::character varying |  |  |
| `event_date` | date | không |  |  |  |
| `odds` | jsonb | không |  |  |  |
| `roll` | double precision | không |  |  |  |
| `variant_roll` | double precision | không |  |  |  |
| `result` | varchar(80) | không |  |  |  |
| `clover` | boolean | không | false |  |  |
| `forced` | boolean | không | false |  |  |
| `created_at` | timestamptz | không | now() |  |  |

- index `idx_game_rng_log_user`: btree (user_id, created_at DESC)

### `game_pet_pairs`

Ghép đôi pet mùa Noel giữa hai người chơi: lời mời chờ đồng ý, cặp đang ghép (cùng đi dạo, 30 ngày sinh một pet con) và cặp đã kết thúc. Chỉ module `src/modules/game` đọc/ghi.

| Cột | Kiểu | Null | Mặc định | Khoá | Ghi chú |
|---|---|---|---|---|---|
| `id` | bigint (tự tăng) | không |  | PK |  |
| `status` | varchar(10) | không |  |  |  |
| `requester_user_id` | int | không |  | FK → users(id) |  |
| `requester_pet_id` | varchar(80) | không |  |  |  |
| `target_user_id` | int | không |  | FK → users(id) |  |
| `target_pet_id` | varchar(80) | không |  |  |  |
| `requested_on` | date | không |  |  |  |
| `started_on` | date | có |  |  |  |
| `next_birth_on` | date | có |  |  |  |
| `births_count` | int | không | 0 |  |  |
| `ended_on` | date | có |  |  |  |
| `ended_by` | varchar(20) | có |  |  |  |
| `created_at` | timestamptz | không | now() |  |  |
| `updated_at` | timestamptz | không | now() |  |  |

- `game_pet_pairs_status_check`: CHECK (((status)::text = ANY ((ARRAY['pending'::character varying, 'active'::character varying, 'ended'::character varying])::text[])))
- `game_pet_pairs_two_owners`: CHECK ((requester_user_id <> target_user_id))
- index `idx_game_pet_pairs_open`: btree (status) WHERE ((status)::text <> 'ended'::text)
- index `idx_game_pet_pairs_requester`: btree (requester_user_id)
- index `idx_game_pet_pairs_target`: btree (target_user_id)

## 16. Danh sách khoá ngoại

| Bảng con | Cột | Tham chiếu | ON DELETE |
|---|---|---|---|
| `ad_popup_impressions` | popup_id | `ad_popups`(id) | CASCADE |
| `ad_popup_impressions` | user_id | `users`(id) | CASCADE |
| `audit_logs` | user_id | `users`(id) | SET NULL |
| `auth_sessions` | user_id | `users`(id) | CASCADE |
| `auth_sessions` | view_as_user_id | `users`(id) | SET NULL |
| `black_listed_epics` | updated_by_user_id | `users`(id) | SET NULL |
| `daily_cache_runs` | source_import_batch_id | `import_batches`(id) | SET NULL |
| `daily_cache_runs` | triggered_by_user_id | `users`(id) | SET NULL |
| `dashboard_view_settings` | updated_by_user_id | `users`(id) | SET NULL |
| `data_retention_configs` | history_thinning_updated_by_user_id | `users`(id) | SET NULL |
| `denied_import_epics` | added_by_user_id | `users`(id) | SET NULL |
| `epic_alert_timeline` | source_import_batch_id | `import_batches`(id) | SET NULL |
| `epic_hidden_by_users` | user_id | `users`(id) | CASCADE |
| `epic_task_status` | updated_by_user_id | `users`(id) | SET NULL |
| `float_message_priorities` | updated_by_user_id | `users`(id) | SET NULL |
| `float_message_settings` | updated_by_user_id | `users`(id) | SET NULL |
| `game_feed` | actor_user_id | `users`(id) | CASCADE |
| `game_feed_prefs` | user_id | `users`(id) | CASCADE |
| `game_pet_pairs` | requester_user_id | `users`(id) | CASCADE |
| `game_pet_pairs` | target_user_id | `users`(id) | CASCADE |
| `game_player_states` | user_id | `users`(id) | CASCADE |
| `game_rng_log` | user_id | `users`(id) | CASCADE |
| `import_admission_settings` | updated_by_user_id | `users`(id) | SET NULL |
| `import_api_settings` | updated_by_user_id | `users`(id) | SET NULL |
| `issues` | epic_id | `issues`(id) | SET NULL |
| `issues` | parent_id | `issues`(id) | SET NULL |
| `issues` | source_import_batch_id | `import_batches`(id) | CASCADE |
| `mcp_access_daily_stats` | user_id | `users`(id) | CASCADE |
| `mcp_access_tokens` | user_id | `users`(id) | CASCADE |
| `mcp_oauth_authorization_codes` | user_id | `users`(id) | CASCADE |
| `mcp_settings` | updated_by | `users`(id) | SET NULL |
| `news_letter_article_edits` | article_id | `news_letter_articles`(id) | CASCADE |
| `news_letter_article_edits` | edited_by | `users`(id) | SET NULL |
| `news_letter_articles` | category_id | `news_letter_categories`(id) | RESTRICT |
| `news_letter_articles` | created_by | `users`(id) | SET NULL |
| `news_letter_articles` | header_image_id | `news_letter_images`(id) | SET NULL |
| `news_letter_articles` | updated_by | `users`(id) | SET NULL |
| `news_letter_categories` | created_by | `users`(id) | SET NULL |
| `news_letter_images` | article_id | `news_letter_articles`(id) | CASCADE |
| `news_letter_images` | created_by | `users`(id) | SET NULL |
| `news_letter_reads` | article_id | `news_letter_articles`(id) | CASCADE |
| `news_letter_reads` | user_id | `users`(id) | CASCADE |
| `password_reset_requests` | resolved_by | `users`(id) | SET NULL |
| `project_external_bindings` | project_id | `projects`(id) | CASCADE |
| `project_members` | project_id | `projects`(id) | CASCADE |
| `project_members` | user_id | `users`(id) | CASCADE |
| `project_type_capabilities` | project_type_id | `project_types`(id) | CASCADE |
| `projects` | domain_id | `domains`(id) | SET NULL |
| `projects` | project_type_id | `project_types`(id) | SET NULL |
| `role_feature_permissions` | feature_key | `permission_features`(feature_key) | CASCADE |
| `scoring_parameters` | updated_by_user_id | `users`(id) | SET NULL |
| `scoring_rule_group_history` | saved_by_user_id | `users`(id) | SET NULL |
| `scoring_rule_group_rules` | group_id | `scoring_rule_groups`(id) | CASCADE |
| `scoring_rule_groups` | updated_by_user_id | `users`(id) | SET NULL |
| `scoring_rule_settings` | updated_by_user_id | `users`(id) | SET NULL |
| `shout_box_mention_flags` | message_id | `shout_box_messages`(id) | CASCADE |
| `shout_box_mention_flags` | user_id | `users`(id) | CASCADE |
| `shout_box_messages` | deleted_by | `users`(id) | NO ACTION |
| `shout_box_messages` | user_id | `users`(id) | CASCADE |
| `sso_auth_codes` | api_key_id | `api_keys`(id) | CASCADE |
| `sso_auth_codes` | user_id | `users`(id) | CASCADE |
| `system_suspension_settings` | updated_by_user_id | `users`(id) | SET NULL |
| `ttm_index_global_cache` | source_import_batch_id | `import_batches`(id) | SET NULL |
| `ttm_policy_configs` | policy_set | `ttm_policy_sets`(key) | NO ACTION |
| `ttm_project_configs` | project_id | `projects`(id) | CASCADE |
| `ttm_scope_config` | updated_by_user_id | `users`(id) | SET NULL |
| `user_domains` | domain_id | `domains`(id) | CASCADE |
| `user_domains` | user_id | `users`(id) | CASCADE |
| `user_project_components` | user_id, project_id | `user_projects`(user_id, project_id) | CASCADE |
| `user_projects` | project_id | `projects`(id) | CASCADE |
| `user_projects` | user_id | `users`(id) | CASCADE |
| `user_registration_reads` | reader_user_id | `users`(id) | CASCADE |
| `user_registration_reads` | registered_user_id | `users`(id) | CASCADE |
| `user_usage_daily_stats` | user_id | `users`(id) | CASCADE |
| `user_view_epics` | user_id | `users`(id) | CASCADE |
| `user_view_project_components` | user_id, project_id | `user_view_projects`(user_id, project_id) | CASCADE |
| `user_view_projects` | project_id | `projects`(id) | CASCADE |
| `user_view_projects` | user_id | `users`(id) | CASCADE |
| `user_view_settings` | updated_by_user_id | `users`(id) | SET NULL |
| `user_view_settings` | user_id | `users`(id) | CASCADE |
| `visit_logs` | user_id | `users`(id) | SET NULL |
