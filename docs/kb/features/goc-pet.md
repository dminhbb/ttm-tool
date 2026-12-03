# Góc Pet (game trứng, pet 12 con giáp) — `/goc-pet`

Cập nhật lần cuối: 2026-12-02 (REQ-20261201-01 đợt 1, REQ-20261202-10 đợt 2).

## Mục đích

Game nhẹ để người dùng mở TTM mỗi ngày làm việc: dùng đủ 10 phút thì trứng nứt thêm, pet được ăn. Trứng nở 1 trong 12
con giáp (nhiều loại, tỉ lệ bí mật), pet làm avatar. BRD: `brd/17-game-pet.md` (v0.5). Menu: Game Center → Góc Pet.
Đợt 2: tab Tarot (vào TTM 3 ngày liền → chọn chủ đề → bốc 1 lá → lời bói theo chủ đề + 50% lộc / 50% lời chúc),
tab Sở thú (bãi cỏ chung), dắt pet đi dạo ở chân màn hình (`PetWalk.tsx`, bật/tắt ở tab Chuồng, lưu localStorage).

## Điểm vào

| Loại | Đường dẫn |
|---|---|
| Màn hình | `src/app/goc-pet/page.tsx` → `src/components/game/goc-pet/GocPetView.tsx` |
| Widget header, avatar | `src/components/game/PetHeaderWidget.tsx` (AppShell header), `src/components/game/UserAvatar.tsx` (UserMenu, EpicMarkModal) |
| Heartbeat + state client | `src/components/game/GameProvider.tsx` (bọc trong `AppShell`), `game-api.ts` |
| API | `GET /api/game/state`, `POST /api/game/heartbeat`, `POST /api/game/actions` (thêm `drawTarot`, `useMeat`), `GET /api/game/avatars?ids=`, `GET /api/game/zoo`, `GET/POST /api/game/feed`, `POST /api/game/dev` → `src/app/api/game/*/route.ts` |
| Module | `src/modules/game/public.ts` (wiring, cờ bật/tắt), `application/game-service.ts`, `domain/*` (luật thuần), `infrastructure/*` |

## Luồng dữ liệu

```text
tab TTM (30 s, tab hiển thị + có thao tác) → POST /api/game/heartbeat → game-service.recordHeartbeat
  → store.mutatePlayer: catchUp (đóng các ngày đã qua, idempotent) → addActivity (server tự tính giây)
  → sự kiện (nở, đói, bỏ nhà...) → game_feed / game_rng_log → response (toast, màn nở) → UI
Avatar: UserAvatar → gom id → GET /api/game/avatars → resolveAvatar (catch-up trong bộ nhớ, không ghi)
Lịch: getActiveHolidaySet() (holidays + makeup_workdays, chỉ đọc, cache 10 phút)
```

## Sửa gì ở đâu

| Muốn đổi | File |
|---|---|
| Tỉ lệ nở, tỉ lệ loại, ngưỡng level, số phút, slot | `src/modules/game/domain/config.ts` |
| Luật trứng / pet / đói / bỏ nhà / tèo / cắt ngày | `src/modules/game/domain/engine.ts` (+ test `src/modules/game/__tests__`) |
| Danh sách loại, câu troll rắn | `src/modules/game/domain/species.ts` (phải khớp `pet-art-svg.ts`, có test) |
| Hình pet, trứng | `src/components/game/pet-art-svg.ts` |
| Tin công khai / riêng tư | `src/modules/game/domain/feed.ts` |
| Lá Tarot, lộc của lá | `src/modules/game/domain/tarot.ts` |
| Chủ đề bói, 88 lời bói, 20 lời chúc | `src/modules/game/domain/tarot-readings.ts` (test `tarot-topics.test.ts` bắt đủ 22 × 4 câu, không trùng) |
| Tỉ lệ bốc ra lộc | `tarotRewardPct` trong `config.ts` (50) |
| Màn Tarot / Sở thú / pet đi dạo | `src/components/game/goc-pet/TarotTab.tsx`, `ZooTab.tsx`, `src/components/game/PetWalk.tsx` |
| Popup ra mắt (giờ bắt đầu, nội dung, hình) | `introPopupFromMs` trong `config.ts` (10:43 02/12/2026 VN; ban đầu 00:01 03/12, chủ sản phẩm đổi để nghiệm thu ngay). Người chơi dùng chung DB với local dev: đóng popup ở `localhost` thì UAT cũng không hiện lại; `src/components/game/GameIntroPopup.tsx` (mount trong `AppShell`); hình `public/game/rong-huyen-thoai.jpg` (cắt từ `pet-collection/dragon.jfif`); đã xem = `PlayerState.introSeenOn`, action `dismissIntro` |
| Bật/tắt game trên UAT | `openshift/configmap.yaml` (`GAME_PET_ENABLED`, `GAME_STORE`) và `cicd/.env.uat` (bản Jenkins ocp-dev) |

## Bảng DB

`db/migrations/20261207_game_pet.sql` (+ `.down.sql`) tạo `game_player_states`, `game_feed`, `game_feed_prefs`,
`game_rng_log`. **Đã chạy** trên Postgres `pms` ngày 2026-12-02 (chủ sản phẩm duyệt). Không đưa vào Smart export (`SMART_EXCLUDED_TABLES`). Đọc: `users` (tên), `holidays`, `makeup_workdays`.
Ghi: chỉ các bảng `game_*`, và chỉ khi `GAME_STORE=db`.

## Contract

- `src/modules/game/contract.ts`: kiểu của mọi API game.
- `EpicCommentEntry.userId?` (mới, tuỳ chọn) trong `src/lib/epic-mark-format.ts` / `epic-mark-service.ts`.
- Biến môi trường: `GAME_PET_ENABLED` (bật mặc định khi dev, bản build production chỉ bật khi `=true`),
  `GAME_STORE` (`memory` mặc định, `db` sau khi chạy migration).

## Test

`src/modules/game/__tests__/*.test.ts`: luật (lịch, trứng, pet, Tarot, feed, tỉ lệ 10.000 lần quay), service với store bộ nhớ,
hình (53 loại × 5 level). `npm test`.

## Phụ thuộc chéo

`AppShell` (provider, widget, menu `game_pet`), `UserMenu` (avatar), `EpicMarkModal` (avatar bình luận),
`src/lib/app-screens.ts` (tiêu đề), `master-data-service.getActiveHolidaySet`.

## Bẫy đã biết

- `GAME_STORE=memory` mất dữ liệu khi restart server; nhiều pod OCP sẽ lệch nhau. Chỉ dùng ở local.
- Bảng "Mô phỏng ngày" (`/api/game/dev`) chỉ có khi không phải bản build production và store là `memory`: tua ngày trên DB dùng chung sẽ làm hỏng dữ liệu thật. Muốn tua ngày ở local thì tạm đặt `GAME_STORE=memory`.
- Số phút hoạt động nằm trong `game_player_states.state` — không được đưa vào báo cáo admin (BRD BR-09).
- "Xem dưới quyền": API game trả 403, trừ `avatars` và `zoo` (chỉ đọc).
- **Chỉ theo giờ server** (BRD BR-04b): "hôm nay" = `vnDateOf(Date.now())` ở `public.ts` (UTC+7 cố định, không phụ thuộc múi giờ máy chủ hay trình duyệt). Body API ở `src/app/api/game/game-schemas.ts` đều `.strict()`, nên trường ngày/giờ/phút từ client bị trả 400. Test: `server-time.test.ts`, `src/app/api/game/__tests__/game-schemas.test.ts`. Đừng thêm tham số ngày/giờ từ client vào API game.
- Thứ tự 22 lá úp (`ticket.deckOrder`) không bao giờ gửi xuống client (`TarotView.ticket` chỉ có số lá); có test.
- Kết quả lộc / lời chúc gieo theo lượt (`userId|draw|grantedOn|ticketsGranted`): gửi lại request không đổi kết quả.
- Tarot là tin riêng: `tarot_drawn` chỉ chủ thấy trong Bảng tin.
- Sở thú đọc 300 người chơi mới hoạt động gần nhất, bãi cỏ vẽ tối đa 60 bé (pet của mình luôn có mặt).
- Hex trong `pet-art-svg.ts` là dữ liệu hình SVG, được ghi ngoại lệ trong `design-debt.test.ts`.
