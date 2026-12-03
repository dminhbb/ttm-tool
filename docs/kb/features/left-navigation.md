# Điều hướng trái (left panel)

Cập nhật lần cuối: 2026-12-03. Khi sửa file/bảng/contract liệt kê dưới đây, sửa luôn card này trong cùng commit.

## Mục đích

Menu trái của mọi màn hình: thu gọn (chỉ icon, trạng thái dùng chính), mở rộng và ngăn menu trên mobile.
Spec: `docs/superpowers/specs/2026-12-03-left-nav-design.md` (REQ-20261203-12).

## Điểm vào

| Loại | Đường dẫn |
|---|---|
| Khung app | `src/components/layout/AppShell.tsx` (`SidebarContent`: logo, `SideNav`, UserMenu, nút thu gọn) |
| Menu | `src/components/layout/nav/SideNav.tsx` |

## Luồng dữ liệu

```text
nav-config.ts (cây menu) → visibleNavigation(role, ma trận phân quyền, tạm dừng, game) → arrangeMenu (ghim / thường)
  → SideNav (hàng cấp 1, accordion, panel bay) ← nav-menu-controller.ts (hẹn giờ rê chuột)
```

## Sửa gì ở đâu

| Muốn sửa | File chính |
|---|---|
| Thêm/bớt/đổi tên mục, ghim, quyền | `src/components/layout/nav/nav-config.ts` (+ `PAGE_ROLES` trong `AppShell.tsx`) |
| Nhóm, thứ tự, mục đang chọn, chấm đỏ, vị trí panel | `src/components/layout/nav/nav-model.ts` |
| Thời gian chờ mở/đóng panel | `src/components/layout/nav/nav-menu-controller.ts` |
| Giao diện hàng, panel, bàn phím, cảm ứng | `src/components/layout/nav/SideNav.tsx` |
| Màu theo theme | biến `--nav-*` trong `src/app/globals.css` |

## Bảng DB

- Đọc: không đọc trực tiếp (role và `hiddenFeatureKeys` đến từ `GET /api/auth/me`).
- Ghi: không.

## Contract

- `featureKey` của mỗi mục trùng `permission_features.feature_key`; cây `src/lib/permission-matrix-tree.ts` hiển thị theo
  cấu trúc menu (đổi menu thì xem lại cây này).
- `localStorage['ttm-monitor.nav-expanded']` = `'1'` | `'0'`.
- Bề rộng 72px / 256px: nội dung (`lg:pl-*`) và `PetWalk` (`lg:left-*`) căn theo.

## Test

- `src/components/layout/nav/__tests__/nav-model.test.ts` — lọc quyền, nhóm, thứ tự theo từng role, mục đang chọn, chấm đỏ.
- `src/components/layout/nav/__tests__/nav-menu-controller.test.ts` — hẹn giờ rê chuột, bấm, cảm ứng, cấp 3.
- `src/components/layout/nav/__tests__/nav-theme.test.ts` — tương phản token `--nav-*` của 4 theme, sáng và tối.
- Không có test render component (repo chưa có hạ tầng DOM): bàn phím, vị trí panel, mobile kiểm bằng tay trên app.

## Phụ thuộc chéo

Ma trận phân quyền, tạm dừng hệ thống, Góc Pet (ẩn khi game tắt), chấm đỏ Bản tin / ticket user / cache, UserMenu
(popover nằm trong sidebar, dựa vào rule `.sidebar-surface [role="menu"]`).

## Bẫy đã biết

- Panel render qua portal ra `body`: màu đặt trong `.sidebar-surface` không tới được panel.
- `globals.css` có `button { font: inherit }` không nằm trong layer, thắng class font của Tailwind trên `<button>`;
  đặt cỡ chữ ở class `.nav-*` hoặc ở `<span>` bên trong.
- Bấm vào nhóm bằng chuột không được đóng panel vừa mở bằng rê (chỉ chạm mới đóng/mở).
- Cấp 3 chỉ hiện khi rê/bấm vào mục cha, không tự bung (chủ sản phẩm, 03/12/2026).
- Cấp 1 thứ tự cố định theo khai báo; cấp 2, 3 sắp A-Z theo tên.
- Không ẩn panel bằng `visibility` trong lúc đo vị trí: khi máy bật "giảm chuyển động", `globals.css` gắn chuyển tiếp
  0,01ms cho mọi phần tử, `visibility` thừa kế đổi trễ một khung hình và `focus()` vào mục trong panel bị bỏ qua.
