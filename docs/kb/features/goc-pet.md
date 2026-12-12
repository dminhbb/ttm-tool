# Góc Pet (game trứng, pet 12 con giáp) — `/goc-pet`

Cập nhật lần cuối: 2026-12-09 (REQ-20261201-01 đợt 1, REQ-20261202-10 đợt 2, REQ-20261203-10 đổi luật: trứng 3 ngày,
level theo chuỗi ngày ăn 3/5/7/9, đóng băng pet, bộ sưu tập 5 pet, mọi lần lên level đều công khai; REQ-20261209-01 Noel:
quà đăng nhập, đồ Noel, ghép đôi, pet con, Sở thú Giáng Sinh).

## Mục đích

Game nhẹ để người dùng mở TTM mỗi ngày làm việc: dùng đủ 5 phút (`validMinutes`, REQ-20261210-03) thì trứng nứt thêm, pet được ăn. Trứng nở 1 trong 12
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
| Tỉ lệ nở, tỉ lệ loại, số ngày ấp (`hatchDays`), số ngày ăn liên tiếp mỗi level (`levelUpDays`), level được đóng băng (`freezeMinLevel`), số phút, số pet tối đa (`maxPets`) | `src/modules/game/domain/config.ts` |
| Điều kiện ấp trứng mới, đóng băng / rã băng, pet đang nuôi | `eggBlockReason`, `freezePet`, `unfreezePet`, `raisingPet` trong `engine.ts`; action `freeze` / `unfreeze` |
| Luật trứng / pet / đói / bỏ nhà / tèo / cắt ngày | `src/modules/game/domain/engine.ts` (+ test `src/modules/game/__tests__`) |
| Danh sách loại, câu troll rắn | `src/modules/game/domain/species.ts` (phải khớp `pet-art-svg.ts`, có test) |
| Hình pet, trứng | `src/components/game/pet-art-svg.ts` |
| Tin công khai / riêng tư | `src/modules/game/domain/feed.ts` |
| Lá Tarot, lộc của lá | `src/modules/game/domain/tarot.ts` |
| Chủ đề bói, 88 lời bói, 20 lời chúc | `src/modules/game/domain/tarot-readings.ts` (test `tarot-topics.test.ts` bắt đủ 22 × 4 câu, không trùng) |
| Tỉ lệ bốc ra lộc | `tarotRewardPct` trong `config.ts` (50) |
| Màn Tarot / Sở thú / pet đi dạo | `src/components/game/goc-pet/TarotTab.tsx`, `ZooTab.tsx`, `src/components/game/PetWalk.tsx` |
| Popup cập nhật Noel (REQ-20261209-02: từ 06:00 10/12/2026 đến hết 25/12, một lần mỗi người) | `noel.popupFromMs` trong `config.ts`; `shouldShowNoelPopup` / `markNoelPopupSeen` trong `domain/noel.ts`; đã xem = `PlayerState.noelPopupSeenOn`, action `dismissNoelPopup`; `src/components/game/GameNoelPopup.tsx` (mount trong `AppShell`), CSS `.gp-noel-pop*` trong `game.css`. Không mở khi `showIntro` còn true |
| Popup ra mắt (giờ bắt đầu, nội dung, hình) | `introPopupFromMs` trong `config.ts` (10:43 02/12/2026 VN; ban đầu 00:01 03/12, chủ sản phẩm đổi để nghiệm thu ngay). Người chơi dùng chung DB với local dev: đóng popup ở `localhost` thì UAT cũng không hiện lại; `src/components/game/GameIntroPopup.tsx` (mount trong `AppShell`); hình `public/game/rong-huyen-thoai.jpg` (cắt từ `pet-collection/dragon.jfif`); đã xem = `PlayerState.introSeenOn`, action `dismissIntro` |
| Noel (REQ-20261209-01, -03): ngày chạy, lượt tặng lần đầu, chuỗi 2 ngày, tỉ lệ may mắn lần sau 32 / mũ 32 / khăn 32 / xe 4, kết quả định sẵn theo tài khoản, chu kỳ 30 ngày | `noel` trong `config.ts` (`startOn`, `endOn`, `streakDays`, `welcomeTicket`, `missPct`, `odds`, `forcedDraws`, `birthIntervalDays`). `forcedDraws` tra tài khoản theo phần trước `@` của email (`loadUserIdsByLogin`) |
| Quà riêng chủ sản phẩm tặng (REQ-20261210-02: maiptp nở Trâu điên, linhtm10 nở Khỉ đột, 1 lượt quay Noel từ 10:30 10/12) | `ownerGifts` trong `config.ts`; `domain/owner-gifts.ts` (`claimOwnerGifts`), `giftHatch` trong `engine.ts`, `giveNoelTicket` trong `noel.ts`; trao lúc `getGameState` (mở TTM), tra tài khoản bằng `ownerGiftsFor` (`game-support.ts`); đã trao = `PlayerState.ownerGiftsClaimed`. Test `owner-gifts.test.ts` |
| Chuỗi vào TTM Noel, quay quà, gắn đồ, hết hạn | `domain/noel.ts` (`applyNoelLogin`, `drawNoel`, `attachNoelItem`, `expireNoel`); gọi từ `engine.ts` (`applyLogin`, `closeDay`); action `drawNoel` / `attachNoel` |
| Ghép đôi, tứ hành xung, pet con | luật thuần `domain/pairing.ts` (`CLASH_GROUP`, `pairBlockReason`, `planBirth`, `addBornPet`); use case `application/pair-service.ts` (`runPairCommand`, `processDuePairs`); API `GET/POST /api/game/pairs` |
| Lưu cặp đôi, giao dịch hai người | `GameStore.transact` / `listOpenPairs` (`game-store.ts`), `pg-game-store.ts` (khoá `pg_advisory_xact_lock`), `memory-game-store.ts`; bảng `game_pet_pairs` (`db/migrations/20261210_game_pet_pairs.sql`) |
| Hình đồ Noel trên pet, xe tuần lộc chung của cặp | `components/game/noel-art-svg.ts` (+ `petSvg({ noelItems })` trong `pet-art-svg.ts`); màu `--gp-noel-*` trong `game.css` |
| Panel quà Noel (Tarot), panel ghép đôi và cảnh Giáng Sinh (Sở thú) | `goc-pet/NoelPanel.tsx`, `goc-pet/ZooTab.tsx`, lớp `.gp-noel*` / `.gp-snowflake` trong `game.css` |
| Bật/tắt game trên UAT | `openshift/configmap.yaml` (`GAME_PET_ENABLED`, `GAME_STORE`) và `cicd/.env.uat` (bản Jenkins ocp-dev) |

## Bảng DB

`db/migrations/20261207_game_pet.sql` (+ `.down.sql`) tạo `game_player_states`, `game_feed`, `game_feed_prefs`,
`game_rng_log`. **Đã chạy** trên Postgres `pms` ngày 2026-12-02 (chủ sản phẩm duyệt). Không đưa vào Smart export (`SMART_EXCLUDED_TABLES`). Đọc: `users` (tên), `holidays`, `makeup_workdays`.
Ghi: chỉ các bảng `game_*`, và chỉ khi `GAME_STORE=db`.

`db/migrations/20261210_game_pet_pairs.sql` (+ `.down.sql`, REQ-20261209-01) tạo `game_pet_pairs` (lời mời và cặp đôi Noel).
**Chưa chạy** trên DB nào (chờ chủ sản phẩm duyệt `migrate-uat`); chưa có trong `db/install/ttm-monitor-schema.sql` (cần `npm run db:export-schema` từ DB đã migrate).
Chưa có bảng thì game vẫn chạy, chỉ không có ghép đôi (xem Bẫy đã biết).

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
- (REQ-20261203-10) Pet lưu trước đó có `meals` / `maxLevel`; `upgradeLegacyState` (engine.ts) đổi sang `level` / `streakDays` mỗi khi đọc state (service: mutate, avatars, zoo). Không cần migration vì state là JSONB. Đừng bỏ hàm này khi còn state cũ trên UAT.
- Loại tin công khai `legend` nay dùng cho **mọi** lần lên level (giữ mã cũ để tin đã lưu và `mutedTypes` cũ vẫn đúng). Nhãn hiển thị: "Tin pet lên level".
- Pet đóng băng không đi dạo (`PetWalk` chỉ lấy pet ở nhà) nhưng vẫn làm avatar và có ở Sở thú (`ZooResident.frozen`).
- (REQ-20261209-01) `processDuePairs` bắt mọi lỗi và chỉ ghi log (`[game] processDuePairs`): bảng `game_pet_pairs` chưa migrate thì state, heartbeat, Sở thú vẫn chạy, nhưng lệnh ghép đôi (`POST /api/game/pairs`) báo lỗi 500. Đừng bỏ try/catch đó.
- Pet con sinh ra ở trạng thái `frozen` Lv1 (hiển thị là ngủ đông), không phải trạng thái mới; `unfreezePet` / `eggBlockReason` xử lý như pet đóng băng bình thường. Pet con không bao giờ tự đổi avatar.
- `processDuePairs` làm việc trên state đã lưu, không `catchUp` người chơi (tránh làm mất sự kiện của họ). Vì vậy sức chứa 5 pet và việc pet còn sống dựa trên state lưu gần nhất; pet đã chết nhưng chưa đóng ngày thì cặp tự kết thúc ở lần chạy sau.
- Giao dịch ghép đôi giữ `pg_advisory_xact_lock(20261210)` toàn cục, rồi khoá từng dòng `game_player_states` `FOR UPDATE`. `mutatePlayer` chỉ khoá 1 dòng nên không tạo vòng chờ.
- Đồ Noel hết hạn khi `closeDay` đóng ngày `noel.endOn` (và mọi ngày sau): chạy ở cả `catchUp` trong bộ nhớ nên Sở thú, avatar không bao giờ hiện đồ quá hạn. `PetArt` chỉ vẽ đồ khi truyền `noelItems`.
- Chuỗi Noel đếm riêng chuỗi Tarot (`state.noel.streak`), cùng luật ngày làm việc. Trạng thái cũ chưa có `noel` đọc qua `noelOf()`.
- Màu trong `noel-art-svg.ts` là tên class; màu thật là biến `--gp-noel-*` trong `game.css` (design-debt test không cho thêm hex vào .ts/.tsx).
