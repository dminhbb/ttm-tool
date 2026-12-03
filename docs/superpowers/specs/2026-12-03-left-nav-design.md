# Thiết kế lại left panel (menu trái)

Ngày: 2026-12-03 · Trạng thái: **đã duyệt và đã code (REQ-20261203-12), chưa commit**

Mốc dùng trong tài liệu: **cấp 1** = mục nằm trực tiếp trên left panel; **cấp 2** = mục con của cấp 1;
**cấp 3** = mục con của cấp 2.

## 1. Mục đích

Left panel hầu như được dùng ở chế độ **thu gọn**. Trải nghiệm hiện tại gây khó chịu, đã kiểm tra trên app:

- Rê chuột mở menu rồi bấm thì menu đóng lại; trên khung hẹp phải chạm hai lần.
- Đang ở trang cấp 3 (ví dụ `/admin/projects`) thì không mục nào được tô sáng.
- Mục ghim trong panel có cùng nền với mục đang chọn; màu riêng ở `globals.css` không tới được panel vì panel
  render ngoài sidebar.
- Ở theme Lime, Navy, Pink chế độ sáng, rê vào mục menu ra nền đen chữ tối, gần như không đọc được.
- Dải ghim khi thu gọn lệch bề rộng so với các mục dưới; mở app khi đang lưu trạng thái mở rộng gây lỗi hydration.

## 2. Mục tiêu, ngoài phạm vi, điều không được xảy ra

**Mục tiêu**
- Thu gọn là trạng thái chính: tìm và mở đúng trang nhanh, chỉ với icon.
- Một quy tắc nhóm và thứ tự dễ đoán cho mọi menu.
- Menu tuân theo design system và theme đang chọn (4 theme, sáng và tối).
- Người dùng luôn thấy mình đang ở đâu.

**Ngoài phạm vi:** đổi tên mục menu hoặc tiêu đề trang; tên trùng "Quản trị hệ thống" (nhóm và mục con); đổi phân
quyền; UserMenu (menu ở avatar); thông báo nổi che nút đóng ngăn menu mobile; chữ "Đang tải..." thoáng hiện khi mở
ngăn menu mobile; tìm kiếm trong menu.

**Không được xảy ra**
- Panel bật lên khi chuột chỉ lướt qua.
- Hai mục cùng được tô đặc ở cấp 1.
- Rê chuột làm các mục bên dưới bị đẩy đi.
- Viết mã màu trực tiếp trong component.
- Mất bất kỳ điều kiện ẩn/hiện nào đang có (role, ma trận phân quyền, tạm dừng hệ thống, tắt game).

## 3. Các phương án đã cân nhắc

| Khi thu gọn | Được | Mất | Kết quả |
|---|---|---|---|
| **A. Panel bên cạnh icon** | Vị trí mục đứng yên, chỉ che cạnh icon đang trỏ | Tên cấp 1 chỉ thấy khi rê | **Chọn** |
| A kèm nhãn dưới icon | Thấy tên cấp 1 không cần rê | Thanh rộng hơn (88px) | Chủ sản phẩm bỏ: thu gọn chỉ icon |
| B. Cả thanh nở ra đè nội dung | Thấy mọi tên | Che nội dung, mở nhóm làm mục khác nhảy chỗ | Loại |

| Cấp 3 | Được | Mất | Kết quả |
|---|---|---|---|
| Đoạn có tiêu đề ngay trong panel cấp 2 | Không phải đi chéo chuột | Cấp 3 luôn bày ra | Chủ sản phẩm loại |
| **Panel riêng, chỉ hiện khi rê vào mục cha** | Panel cấp 2 gọn | Cần chống đóng nhầm khi đi chéo | **Chọn** |

Khi mở rộng, cấp 2 **xổ tại chỗ** (accordion) theo ảnh mẫu chủ sản phẩm đưa, thay cho panel bay.

## 4. Cấu trúc, nhóm và thứ tự

### 4.1 Hai nhóm trong mỗi menu

Mỗi menu panel (cấp 1, panel cấp 2, panel cấp 3) gồm **nhóm ghim** ở trên và **nhóm thường** ở dưới, ngăn bằng một
đường kẻ ngang. Một nhóm rỗng (kể cả vì phân quyền ẩn hết) thì không có đường kẻ.

Mục ghim được nhận biết **chỉ bằng vị trí và đường kẻ**: không nền đậm, không icon ghim.

Không còn nhãn đoạn "Chức năng" và "Quản trị".

### 4.2 Thứ tự

- **Cấp 1: thứ tự cố định**, khai báo trong cấu hình menu.
  - Ghim: TTM Dashboard 2, Quản trị Epic.
  - Thường: Bản tin, Time to Market tool, Project Management, Góc Pet, Quản trị hệ thống.
- **Cấp 2 và 3: A-Z trong từng nhóm**, theo `localeCompare(…, 'vi')` trên tên đang hiển thị. Không dựa vào thứ tự
  viết trong code.

| Panel | Ghim | Thường |
|---|---|---|
| Time to Market tool | Chuẩn hoá dữ liệu, Quản trị Epic, TTM Calculator, TTM Dashboard 2 | Cấu hình module TTM, Epic Report |
| Project Management | không có | Cấu hình module PMS, Danh mục dự án (cả hai "Sắp có") |
| Quản trị hệ thống | Quản lý User, Quản trị hệ thống, Thống kê truy cập | Ma trận phân quyền, Nguồn dữ liệu, Quản lý Domain, Sao lưu / Phục hồi dữ liệu |
| Cấu hình module TTM | không có | Cấu hình cảnh báo, Cấu hình ứng dụng, Epic ngoại lệ, Quản lý Dự án, Rule Management |

**Góc Pet** thành mục cấp 1 bấm đi thẳng, thay nhóm "Game Center" chỉ có một mục (đề xuất của Claude). Vẫn ẩn khi
game tắt. Cây ma trận phân quyền (`permission-matrix-tree.ts`) không đổi.

TTM Dashboard 2 và Quản trị Epic vẫn có cả ở nhóm ghim cấp 1 lẫn trong panel Time to Market tool.

## 5. Hành vi

### 5.1 Thu gọn (72px, chỉ icon)

- Mục bấm đi thẳng: rê hiện tooltip tên (component `Tooltip` sẵn có; bỏ `title` để không có hai tooltip).
- Mục có menu con: có dấu `>` nhỏ cạnh icon. Rê **120ms** thì mở panel cấp 2 bên phải; tiêu đề panel là tên nhóm,
  mỗi mục có icon và tên. Không dùng tooltip cho các mục này.
- Rời cả icon lẫn panel **300ms** thì đóng. Mỗi lúc chỉ một panel cấp 2.
- Bấm vào nhóm mở ngay. Bấm lần nữa **không** đóng panel đã mở bằng rê chuột.
- Rê sang một mục bấm đi thẳng thì panel đang mở đóng ngay.

### 5.2 Mở rộng (256px, icon và tên)

- Bấm nhóm thì xổ/thu tại chỗ; mũi tên xuống là đang đóng, mũi tên lên là đang mở. Mỗi lúc một nhóm.
- Nhóm chứa trang đang xem tự mở, trừ khi trang đó nằm ở nhóm ghim cấp 1.
- Mục cấp 2 thụt vào, có đường kẻ giữa hai nhóm; khối nhóm đang mở có nền rất nhạt.
- Nhóm ghim cấp 1 đứng yên ở trên; phần còn lại cuộn khi thiếu chỗ, thanh cuộn mảnh theo theme.

### 5.3 Cấp 3

- **Chỉ hiện khi rê vào mục cha** (sau 80ms), dạng panel bên phải panel cấp 2 (thu gọn) hoặc bên phải sidebar
  (mở rộng). Mở nhóm cha không tự bung cấp 3.
- Chuyển chuột sang mục khác: chờ **280ms** mới đóng; chuột vào panel cấp 3 kịp thì giữ. Nhờ vậy đi chéo xuống mục
  cuối không mất panel.
- Bấm (hoặc Enter) vào mục cha cũng mở.

### 5.4 Cảm ứng và mobile

- Thiết bị cảm ứng không dùng hover: chạm mở, chạm lần nữa đóng (dựa trên `pointerType`, không đoán theo bề rộng).
- Ngăn menu mobile: dùng giao diện mở rộng; cấp 3 **xổ tại chỗ dưới mục cha** khi chạm, không dùng panel bay.

### 5.5 Chung

- Đóng panel: Esc, bấm ra ngoài, chọn một mục, đổi trang, đổi kích thước cửa sổ.
- Panel luôn nằm trong màn hình; cao hơn màn hình thì cuộn bên trong.
- Bàn phím: Tab đi qua cấp 1; Enter, Space hoặc → mở menu con và đưa focus vào mục đầu; ↑ ↓ chuyển mục; ← hoặc Esc
  đóng và trả focus về mục cha. Focus phải nhìn rõ trên mọi theme.
- Nút thu gọn/mở rộng và UserMenu ở đáy giữ nguyên. Lựa chọn thu gọn/mở rộng vẫn lưu ở
  `ttm-monitor.nav-expanded`, nhưng đọc sau khi render lần đầu để không lỗi hydration.

## 6. Cho biết đang ở đâu

- Mục của trang đang xem: kiểu "đang chọn" và `aria-current="page"`.
- Nhóm cấp 1 và mục cha cấp 2 chứa trang đó: **vạch 3px bên trái**, không tô đặc. Phải xét cả cấp 3.
- Trang nằm ở nhóm ghim cấp 1: chỉ mục ghim được tô; nhóm chứa bản trùng không có vạch. Trong panel đang mở, bản
  trùng vẫn hiện "đang chọn".
- Khớp đường dẫn: trùng khít; thêm `/news-letter/*` thuộc Bản tin và `/data-review/*` thuộc Nguồn dữ liệu.
- Mục mở popup (Cấu hình ứng dụng, Epic ngoại lệ, Quản trị hệ thống) không bao giờ là "đang chọn".

## 7. Giao diện theo theme

Component chỉ dùng biến `--nav-*`; giá trị khai báo trong `globals.css` cho từng theme, sáng và tối.

| Biến | IAS (sidebar navy, giữ như hiện nay) | Lime, Navy, Pink |
|---|---|---|
| `--nav-bg` | `--surface-sidebar` | `--surface-sidebar` |
| `--nav-text` / `--nav-text-strong` | `--ias-sidebar-item-text` / chữ đảo | `--text-secondary` / `--text-primary` |
| `--nav-hover-bg` | `--ias-sidebar-hover-bg` | nền nhạt của theme (`--surface-elevated`) |
| `--nav-group-bg` | trắng khoảng 4% | nhạt hơn `--nav-hover-bg` |
| `--nav-active-bg` / `--nav-active-text` | `--color-bg-brand` / chữ đảo | `--accent-soft` / `--accent` |
| `--nav-indicator` | bậc sáng của màu thương hiệu | `--accent` |
| `--nav-divider` | trắng khoảng 18% | `--border-default` |

- Panel cấp 2 và 3 dùng bề mặt popup của theme (`--surface-panel`, `--text-primary`, hover `--surface-hover`); mục
  đang chọn: nền `--accent-soft`, chữ `--accent`, vạch trái 3px.
- Một kiểu hover duy nhất cho mọi mục ở sidebar.
- Chữ đạt tương phản tối thiểu 4,5:1; vạch chỉ vị trí tối thiểu 3:1.
- Bo góc và font lấy theo theme (IAS: mục sidebar 8px, mục trong panel 6px, panel 12px).
- Icon Phosphor: cấp 1 `fill`, cấp 2 và 3 `regular`.
- Bỏ `--color-fb-menu-hover-bg`, `--color-fb-menu-pinned-bg`, `--color-fb-sidebar-divider-bright`. Giữ rule
  `.sidebar-surface [role="menu"]` vì UserMenu còn cần.

## 8. Phải giữ nguyên

- Lọc theo role và ma trận phân quyền ở mọi cấp; mục cha ẩn khi không còn mục con.
- Chế độ tạm dừng hệ thống chỉ còn "Bản tin"; Góc Pet ẩn khi game tắt.
- Chấm đỏ (bài mới, ticket chờ, cần tạo lại cache) ở mục, và ở **mọi cấp cha** của mục đó, kèm chữ cho trình đọc
  màn hình. "Nguồn dữ liệu" vẫn mở tab cache khi cần tạo lại.
- `trackFeatureUsage` khi chọn mục; logo về `/ttm-dashboard-2`.
- `PAGE_ROLES` và chuyển hướng khi không đủ quyền.
- Bề rộng 72px/256px (nội dung và `PetWalk` đang căn theo).

## 9. Tiêu chí nghiệm thu

1. Rê vào nhóm rồi bấm: panel vẫn mở. Trên cảm ứng, một lần chạm là mở.
2. Lướt chuột nhanh qua thanh (dưới 120ms mỗi mục): không panel nào bật.
3. Rê "Cấu hình module TTM" mới thấy cấp 3; đi chéo tới "Rule Management" không mất panel.
4. Ở `/admin/projects`: nhóm Time to Market và "Cấu hình module TTM" có vạch, "Quản lý Dự án" được tô.
5. Ở `/ttm-dashboard-2`: cấp 1 chỉ mục ghim được tô.
6. Thứ tự và đường kẻ đúng mục 4 với SUPERADMIN, ADMIN, SUPERVISOR, USER.
7. 4 theme × sáng/tối: hover, đang chọn, focus đều đọc được; mục ghim không giống mục đang chọn.
8. Dùng được toàn bộ menu chỉ bằng bàn phím.
9. Tải lại trang khi đang mở rộng: không có lỗi hydration.
10. `npm test`, lint, build đạt; không thêm mã hex trong `.ts`/`.tsx` (`design-debt.test.ts`).

## 10. Phần người thực hiện tự quyết

- Tách phần menu khỏi `AppShell.tsx` (hiện khoảng 1.400 dòng) thành các file trong `src/components/layout/`; phần
  gom nhóm, sắp xếp và xác định mục đang chọn nên là hàm thuần có unit test.
- Cách quản lý hẹn giờ, miễn đúng hành vi mục 5. Nên có một trạng thái chung cho panel đang mở thay vì mỗi nhóm
  một trạng thái.
- Chọn token cụ thể cho `--nav-indicator` của IAS và các nền nhạt, đạt tương phản ở mục 7.

## 11. Khi bắt đầu làm

Theo 9 bước của `QUY_TRINH_PHAT_TRIEN.md`: thêm dòng `REQ-…` vào traceability, viết card
`docs/kb/features/` cho điều hướng trái (chưa có), unit test, cập nhật `version.json`, `daily_change_log.md`,
`change_log`. Lúc viết tài liệu này, working tree còn thay đổi chưa commit của một yêu cầu khác
(`REQ-20261203-11`): không gộp chung.

Mockup tham chiếu nằm trong hội thoại thiết kế; màu và icon ở mockup chỉ gần đúng, tài liệu này là chuẩn.
