# Đóng quyền truy cập Supabase Data API vào schema `public` (REQ-20261203-10)

Trạng thái: **đã áp dụng lên Supabase** ngày 03/12/2026 (chủ sản phẩm duyệt); chưa áp dụng local, chưa push.

## 1. Hiện trạng trước khi sửa (kiểm tra chỉ đọc ngày 03/12/2026)

- Mọi bảng, sequence và hàm trong `public` đều cấp toàn quyền cho `anon` và `authenticated` (mặc định của
  Supabase), không bảng nào bật RLS, không có policy. Default privileges cấp lại y như vậy cho đối tượng tạo sau.
- Dịch vụ Data API (PostgREST) đang chạy; thống kê câu lệnh của nó cho thấy schema `public` nằm trong danh sách
  expose. Chưa gọi thử `/rest/v1` (không có anon key) và chưa xem được công tắc trong Dashboard.
- Không có view, materialized view, publication Realtime hay Storage bucket. Bốn hàm trong `public` là hàm trigger
  (không gọi được qua RPC), không hàm nào `SECURITY DEFINER`.
- Ứng dụng không dùng Data API: không có `@supabase/*`, chỉ kết nối Postgres bằng `pg`
  (`src/lib/db.ts`, `scripts/migrate-db.js`, `scripts/db-schema-export.js`), qua pooler bằng role `postgres` —
  role sở hữu toàn bộ bảng và có `BYPASSRLS`.

## 2. Tiêu chí nghiệm thu

1. `anon` / `authenticated` không đọc, ghi, truncate được bảng, view, sequence nào và không chạy được hàm nào trong `public`.
2. Bảng, sequence, hàm do migration sau này tạo cũng đóng sẵn.
3. Ứng dụng (role sở hữu) và `service_role` đọc/ghi như cũ.
4. Postgres không có role `anon` (local, công ty): không thay đổi gì.
5. Chạy lại được; có `.down.sql` trả về đúng trạng thái cũ.
6. Không đóng được hết thì báo lỗi và rollback toàn bộ.

## 3. Phương án

| Phương án | Đánh giá |
|---|---|
| A. Chỉ tắt Data API trong Dashboard | Đóng ngay, không đụng DB; nhưng bật lại một lần là mở lại toàn bộ, và không đi theo repo sang project mới. |
| B. Chỉ thu hồi grant + default privileges | Đủ đóng; ai cấp lại grant thì hết lớp bảo vệ. |
| C. B + bật RLS (không policy) trên mọi bảng | **Chọn.** Hai lớp độc lập, hết cảnh báo `rls_disabled_in_public`; role sở hữu bỏ qua RLS (không `FORCE`). |

Nên làm **cả A và C**: A là việc của chủ sản phẩm trong Dashboard, C là migration trong repo.

Migration `db/migrations/20261209_close_supabase_data_api_access.sql` chỉ chạy khi có đủ role `anon` và
`authenticated`. Điều này bắt buộc: bật RLS trên DB mà ứng dụng không phải chủ bảng sẽ làm mất toàn bộ dữ liệu hiển thị.

## 4. Giới hạn và việc không làm

- Bảng tạo sau không tự bật RLS (chúng đã không có grant). Supabase Advisor sẽ báo; xử lý bằng một migration khi cần.
- `ALTER DEFAULT PRIVILEGES REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC` có hiệu lực cho mọi schema đối với hàm do role
  chạy migration tạo ra sau này.
- Default privileges của `supabase_admin` không đổi được bằng role `postgres` (chỉ áp dụng cho đối tượng do nền tảng tạo).
- Không đụng `service_role` và các schema do Supabase quản lý (`auth`, `storage`, `realtime`...).
- `db:export-schema` không đọc grant / RLS từ CSDL. Để project Supabase **mới** dựng từ
  `db/install/ttm-monitor-schema.sql` không bị mở, script chép nguyên migration trên vào mục 5b của file (trước khi ghi
  `schema_migrations` và trước dữ liệu seed). Migration chỉ đổi quyền thêm sau này phải được bổ sung vào
  `PRIVILEGE_MIGRATIONS`; test `db-install-privileges.test.ts` chỉ bảo vệ migration hiện có.
- Không đổi mật khẩu, phiên hay API key (không thấy dấu vết truy vấn bằng `anon`/`authenticated`, nhưng thống kê này
  không đầy đủ).

## 5. Áp dụng và rollback

- Áp dụng riêng file này (SQL Editor hoặc `psql`) được: chạy lại bởi `db:migrate:supabase` sau đó là vô hại.
- Migration đặt `lock_timeout` 5 giây; nếu báo `lock timeout` / `deadlock` thì chạy lại lúc vắng.
- Sau khi áp dụng: đăng nhập app, mở dashboard, thử một thao tác ghi; gọi `/rest/v1/users?select=id&limit=0` bằng anon key
  phải bị từ chối.
- Rollback: chạy tay `.down.sql` (mở lại lỗ hổng — tắt Data API trước).
