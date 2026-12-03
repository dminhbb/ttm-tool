# Release Notes (Change log) — `/change-log`

Cập nhật lần cuối: 2026-12-03. Khi sửa file/bảng/contract liệt kê dưới đây, sửa luôn card này trong cùng commit.

## Mục đích

Hiển thị ghi chú thay đổi của từng bản build cho ADMIN trở lên. Quy tắc ghi dữ liệu: `AGENTS.md` § "Change log".

## Điểm vào

| Loại | Đường dẫn |
|---|---|
| Màn hình | `src/app/change-log/page.tsx` (link ở `src/components/layout/SystemStatusFooter.tsx`) |
| API | `GET /api/change-log?page=` → `src/app/api/change-log/route.ts` (SUPERADMIN, ADMIN) |

## Luồng dữ liệu

```text
SQL/migration → change_log → src/lib/change-log/service.ts → GET /api/change-log → page.tsx
```

## Sửa gì ở đâu

| Muốn sửa | File chính |
|---|---|
| Cách gom dòng, phân trang | `src/lib/change-log/service.ts` |
| Type, số dòng mỗi trang, key của dòng | `src/lib/change-log/types.ts` |
| Hiển thị | `src/app/change-log/page.tsx` |

## Bảng DB

- Đọc: `change_log`.
- Ghi: không có từ ứng dụng.

## Contract

`ChangeLogGroup` (`version`, `date`, `details[]`), `{ groups, total }` của API.

## Test

`src/lib/__tests__/change-log-group-key.test.ts` (key của dòng). Service, API và trang chưa có test.

## Phụ thuộc chéo

Version stamp (`version.json`), `daily_change_log.md`.

## Bẫy đã biết

- Một dòng của bảng là một cặp (`change_date`, `version`), không phải một ngày (chủ sản phẩm chốt 2026-12-03). Dùng `changeLogGroupKey` làm key.
- Migration ghi chú phải đặt tên sắp xếp sau `20261203_create_change_log.sql`.
