# BRD: Tính năng "Trứng, Tarot và Pet 12 con giáp" trên TTM

| Mục | Nội dung |
|---|---|
| Phiên bản | **0.7** (v0.4: đưa vào TTM, 5 level, biến thể cho cả 12 con giáp, đợt 1 = REQ-20261201-01. v0.5: đợt 2 = REQ-20261202-10, Tarot theo chủ đề, 50% lộc / 50% lời chúc. v0.6: REQ-20261203-10, trứng 3 ngày, level theo chuỗi ngày ăn 3/5/7/9, đóng băng pet, bộ sưu tập 5 pet. v0.7: REQ-20261209-01, chương trình Noel, vật phẩm, ghép đôi và pet con. 10/12: REQ-20261210-03, ngày hợp lệ 10 phút → 5 phút) |
| Ngày lập / cập nhật | 01/12/2026, cập nhật 10/12/2026 |
| Trạng thái | Draft v0.7; v0.6 đang chạy trên UAT, phần Noel đã code và test local, chưa push |
| Người lập / Product Owner | [điền] |
| Hệ thống áp dụng | TTM Monitor (tool nội bộ, người dùng phải đăng nhập) |

**Chú thích nguồn của từng yêu cầu**
- **[YC]**: yêu cầu do Product Owner nêu trực tiếp.
- **[ĐX]**: đề xuất bổ sung để hoàn thiện nghiệp vụ.
- **[GĐ]**: giả định đã được PO duyệt (A1 đến A5, xem mục 11).

**Thay đổi chính so với v0.1**

| Chủ đề | v0.1 | v0.2 |
|---|---|---|
| Ngày tính | Chưa chốt | Chỉ ngày làm việc. Cuối tuần, ngày lễ thì trứng và pet đứng yên |
| Tarot | Bốc mỗi ngày, 6 nhóm hiệu ứng, Foil, nhiệm vụ | **Phần thưởng** khi đăng nhập 3 ngày làm việc liên tiếp. Chọn 1 trong 22 lá. Chỉ còn 3 lộc 🍖 🛡️ 🍀 |
| Trứng ung | Mất tiến độ | Vẫn mất tiến độ, nhưng được đếm vào bộ sưu tập "trứng thối" cho vui |
| Pet bị bỏ đói | Đói 2 ngày thì chết | Đói, rồi **bỏ nhà đi** (gọi về được), lần sau mới **tèo** |
| Level | 5 level | **3 level** (0 / 7 / 20 bữa). 5 level đưa sang Giai đoạn 2 |
| Phạm vi công khai | Chưa chốt | Toàn bộ người dùng TTM |
| Tỉ lệ nở (v0.3) | Hiển thị cho người dùng | **Bí mật**, rắn tăng lên 40%, 8 loài thường 4% |
| Hướng dẫn (v0.3) | Chưa có | Màn Cách chơi, thẻ Hôm nay của bạn, pet đi dạo ở chân màn hình |
| Giao diện | Chưa mô tả | Widget ở header và trang "Góc Pet" 4 tab (mục 5) |

**Thay đổi của v0.6 (REQ-20261203-10, chủ sản phẩm yêu cầu 03/12/2026)**

| Chủ đề | v0.5 | v0.6 |
|---|---|---|
| Ấp trứng | 5 ngày hợp lệ liên tiếp | **3 ngày** hợp lệ liên tiếp (EG-02) |
| Level | 5 level theo số bữa cộng dồn (0 / 3 / 10 / 21 / 40) | 5 level theo số ngày được cho ăn **liên tiếp**: 3 / 5 / 7 / 9 ngày để lên Lv2 / 3 / 4 / 5, mỗi level đếm lại từ 0. Lỡ 1 ngày thì chuỗi về 0, level giữ nguyên (PT-03, PT-05) |
| Số pet | Nuôi tối đa 3 pet cùng lúc | Mỗi lúc **nuôi 1 pet**. Bộ sưu tập tối đa **5 pet** (PT-01) |
| Đóng băng | Chưa có | Pet **Lv3 hoặc Lv4** được đóng băng để ấp trứng mới. Pet đóng băng không ăn, không đói, không lên level, không đi dạo, vẫn làm avatar. Rã băng được (PT-20 đến PT-23) |
| Pet Lv5 | Vẫn ăn hằng ngày | Không cần ăn nữa, không cần đóng băng (PT-24) |
| 🍖 Lộc ăn | +1 bữa | +1 ngày vào chuỗi lên level (PT-09) |
| Feed công khai | Tin nở trứng và tin lên Lv5 | Tin nở trứng và tin lên **mọi level** (NT-05) |
| Dữ liệu cũ | | Pet lưu theo số bữa giữ level đang có, chuỗi bắt đầu từ 0. Trứng đang ấp giữ số ngày đã có (đủ 3 thì nở ở ngày hợp lệ kế tiếp) |

**Thay đổi của v0.7 (REQ-20261209-01, chủ sản phẩm yêu cầu 09/12/2026)**

| Chủ đề | v0.6 | v0.7 |
|---|---|---|
| Sự kiện | Chưa có | **Noel 2026** (10/12 đến hết 25/12): tặng 1 lượt quay khi vào TTM lần đầu trong mùa Noel, sau đó cứ vào TTM 2 ngày làm việc liên tiếp có thêm 1 lượt; may mắn lần sau 32% / mũ 32% / khăn 32% / xe tuần lộc 4%, đồ hết hạn sau 25/12 (mục 4.6.1) |
| Ghép đôi | Chưa có | Hai pet của hai người, hai bên đồng ý, không ghép tứ hành xung, nắm tay đi dạo, xe tuần lộc cho bạn đời đi ké, giữ đến khi một bên hủy (mục 4.6.2) |
| Pet con | Chưa có | Mỗi 30 ngày ghép đôi sinh 1 pet con (loài của bố hoặc mẹ), vào ngủ đông, bỏ qua nếu cả hai đủ 5 pet (mục 4.6.3) |
| Sở thú | Bãi cỏ | Giao diện Giáng Sinh có tuyết rơi, cây thông, dây đèn trong thời gian sự kiện (mục 4.6.4) |
| Dữ liệu | | Thêm bảng `game_pet_pairs`; state người chơi thêm trường tùy chọn `noel` và `Pet.noelItems` (JSONB, không cần migration dữ liệu cũ) |

---

## 1. Bối cảnh và mục tiêu

### 1.1 Bối cảnh
TTM cần người dùng đăng nhập và sử dụng đều đặn. Tính năng này thêm một lớp game nhẹ, vui, có chút "troll" nhau trong văn phòng, để tạo thói quen quay lại tool mỗi ngày làm việc. Người chơi phải **hiểu luật chỉ bằng cách nhìn** widget, không cần đọc hướng dẫn. Phần phạt mang tính hài hơn là gây áp lực.

### 1.2 Mục tiêu nghiệp vụ
1. Tăng số người đăng nhập và dùng tool đủ thời gian mỗi ngày làm việc.
2. Tạo chủ đề trò chuyện giữa đồng nghiệp (ai ấp ra con gì, ai có rồng, phòng có bao nhiêu rắn).
3. Tạo động lực duy trì thói quen dài hạn thông qua việc nuôi pet.

### 1.3 Chỉ số đo hiệu quả (KPI)
| Chỉ số | Cách đo | Mục tiêu |
|---|---|---|
| Tỉ lệ người dùng đạt "ngày hợp lệ" | Số user đạt ≥5 phút / số user đăng nhập, theo ngày làm việc | [điền] |
| Retention D7, D30 | Người dùng quay lại sau 7 và 30 ngày | [điền] |
| Thời gian sử dụng trung bình/ngày | Tổng phút hoạt động / user (chỉ số tổng hợp, không theo cá nhân) | [điền] |
| Tỉ lệ trứng thối | Trứng ung / tổng trứng bắt đầu ấp | Theo dõi để chỉnh độ khó |
| Tỉ lệ pet bỏ nhà, tỉ lệ pet tèo | Số pet bỏ nhà, số pet tèo / tổng pet đã nở | Theo dõi để chỉnh độ khó |
| Tỉ lệ gọi pet về thành công | Pet được gọi về / pet bỏ nhà | Theo dõi |
| Lượt Tarot | Số lượt nhận được và số lượt đã bốc / tuần | [điền] |

### 1.4 Ngoài phạm vi (phiên bản này)
- Không dùng tiền thật, không đổi thưởng vật chất, không có cơ chế mua bán.
- Dữ liệu thời gian sử dụng **không dùng để đánh giá hiệu suất nhân sự**. Admin và quản lý không xem được số phút của từng người.
- Chưa có tặng, đổi hoặc giao dịch pet giữa người dùng.
- Chưa có chế độ "nghỉ phép cá nhân" (chỉ có lịch lễ chung của công ty).

---

## 2. Khái niệm và thuật ngữ

| Thuật ngữ | Định nghĩa |
|---|---|
| Ngày làm việc | Thứ Hai đến thứ Sáu, trừ ngày lễ trong bảng `holidays`, cộng thêm ngày làm bù trong bảng `makeup_workdays`. Cắt ngày lúc 00:00 giờ Việt Nam (UTC+7) |
| Ngày không tính | Cuối tuần và ngày lễ (trừ ngày làm bù). Trong ngày này trứng và pet **đứng yên**: không tiến, không lùi |
| Ngày hợp lệ | Ngày làm việc mà người dùng đăng nhập và có tối thiểu **5 phút sử dụng thực** (10 phút trước 10/12/2026, REQ-20261210-03) (cộng dồn qua nhiều phiên) |
| Ngày lỡ | Ngày làm việc không hợp lệ |
| Chuỗi đăng nhập | Số ngày làm việc liên tiếp có đăng nhập (không cần đủ 5 phút). Dùng để nhận lượt Tarot |
| Lượt Tarot | Quyền bốc 1 lá bài. Giữ tối đa 1 lượt |
| Lộc | Vật phẩm nhận từ lá bài Tarot: 🍖 Lộc ăn, 🛡️ Khiên trứng, 🍀 Cỏ may mắn |
| Ung / trứng thối | Trứng hỏng vì lỡ một ngày ấp. Được đếm vào bộ sưu tập "trứng thối" |
| Pet | Con vật nở ra từ trứng, người dùng nuôi và dùng làm avatar |
| Đói | Pet không được ăn vì ngày làm việc trước đó là ngày lỡ |
| Bỏ nhà đi | Pet bị bỏ đói 2 ngày lỡ liên tiếp (lần đầu). Có thể gọi về trong 3 ngày làm việc |
| Tèo | Pet chết. Được chuyển vào mục Kỷ niệm, trả lại chỗ trong bộ sưu tập |
| Bộ sưu tập | (v0.6) Mọi pet còn sống của một người: pet đang nuôi, pet đóng băng, pet Lv5, pet bỏ nhà. Tối đa 5 |
| Pet đang nuôi | (v0.6) Pet dưới Lv5 đang ở nhà (khỏe, đói) hoặc đang bỏ nhà. Mỗi người có tối đa 1 |
| Chuỗi ngày ăn | (v0.6) Số ngày làm việc liên tiếp pet được cho ăn, tính cho level kế tiếp. Lên level hoặc lỡ 1 ngày thì về 0 |
| Đóng băng | (v0.6) Trạng thái người dùng đặt cho pet Lv3 hoặc Lv4 để ấp trứng mới: không ăn, không đói, không lên level, không đi dạo, vẫn làm avatar |

---

## 3. Quy tắc nghiệp vụ chung

| Mã | Quy tắc | Nguồn |
|---|---|---|
| BR-01 | Người dùng phải đăng nhập mới dùng được mọi tính năng game | YC |
| BR-02 | Ấp trứng và nhận thức ăn cho pet **chỉ khi ngày đó là ngày hợp lệ** (đăng nhập và đủ 5 phút) | YC |
| BR-03 | **Chỉ tính ngày làm việc.** Cuối tuần và ngày lễ không tính: trứng không ung, pet không đói, chuỗi đăng nhập không đứt. Ngày làm bù được tính như ngày làm việc | YC |
| BR-04 | Thời gian sử dụng được **máy chủ tự tính** từ heartbeat, không tin con số do client gửi | ĐX |
| BR-04b | **(v0.5, PO 2026-12-02) Mọi mốc thời gian theo giờ máy chủ.** "Hôm nay" là ngày Việt Nam (UTC+7) của đồng hồ máy chủ. Trình duyệt chỉ gửi "tab đang hiển thị" và "có thao tác"; mọi API từ chối trường ngày, giờ, số phút do trình duyệt gửi. Đổi ngày, giờ hay múi giờ trên máy người dùng không làm trứng nứt, pet ăn hay chuỗi Tarot tăng | YC |
| BR-05 | Chỉ tính thời gian khi tab đang hiển thị và có thao tác (chuột, phím, cuộn) trong 60 giây gần nhất. Heartbeat mỗi 30 giây | ĐX |
| BR-06 | Nhiều tab hoặc nhiều thiết bị cùng lúc chỉ được tính 1 phút thực cho mỗi phút thực | ĐX |
| BR-07 | Giới hạn cộng dồn tối đa 60 phút/ngày | ĐX |
| BR-08 | Kết quả ngẫu nhiên (nở trứng, xáo bài) do **máy chủ quyết định** và ghi log (tỉ lệ đã dùng cùng kết quả) | ĐX |
| BR-09 | Chỉ ghi nhận số phút hoạt động, **không ghi nội dung** người dùng thao tác. Widget luôn ghi câu "Chỉ đếm số phút, không ghi nội dung bạn làm" | ĐX |
| BR-10 | Xử lý cắt ngày phải **chạy bù được nhiều ngày** (ví dụ sau kỳ nghỉ Tết hoặc khi không ai mở tool) và **idempotent** (chạy lại cho cùng một ngày không đổi kết quả) | ĐX |
| BR-11 | Mọi tham số nằm trong bảng cấu hình (mục 12), không hard-code | ĐX |

---

## 4. Yêu cầu chức năng

### 4.1 Tarot: phần thưởng cho chuỗi 3 ngày đăng nhập

Tarot là **phần thưởng**, không phải hoạt động hằng ngày. Người dùng chỉ cần đăng nhập đều 3 ngày làm việc liên tiếp là có lượt bốc. Đây là "cửa vào" nhẹ: không cần đủ 5 phút. Còn muốn ấp trứng và cho pet ăn thì vẫn phải dùng đủ 5 phút.

#### 4.1.1 Nhận lượt
| Mã | Yêu cầu | Nguồn |
|---|---|---|
| TR-01 | Đăng nhập đủ **3 ngày làm việc liên tiếp** thì nhận **1 lượt** bốc Tarot. Chỉ cần đăng nhập, không cần đủ 5 phút | YC |
| TR-02 | Lượt được cộng **ngay khi đăng nhập** vào ngày thứ 3. Sau khi nhận lượt, chuỗi đếm lại từ 0 | YC |
| TR-03 | Bỏ một ngày làm việc không đăng nhập thì chuỗi về 0. Cuối tuần và ngày lễ không làm đứt chuỗi | YC |
| TR-04 | Lượt chưa bốc được **giữ lại**, nhưng **tối đa 1 lượt**. Nếu đã có lượt mà chuỗi lại đủ 3 thì không cộng thêm, widget nhắc "Bạn đang có lượt chưa bốc" | GĐ A2 |

#### 4.1.2 Bốc bài
| Mã | Yêu cầu | Nguồn |
|---|---|---|
| TR-05 | Bộ bài gồm **22 lá Major Arcana**. Khi bốc, hệ thống bày 22 lá úp hình quạt. **Người dùng tự chọn 1 lá** | YC |
| TR-05b | **(v0.5, PO 2026-12-02)** Trước khi bốc, người dùng **chọn 1 trong 4 chủ đề**: 💞 Tình cảm, 💼 Sự nghiệp, 💰 Tài lộc, 🌿 Sức khỏe. Mỗi lá có **lời bói riêng cho từng chủ đề** (22 × 4 = 88 câu, `src/modules/game/domain/tarot-readings.ts`), giọng vui, luôn tích cực | YC |
| TR-06 | **(sửa v0.5, PO 2026-12-02)** Lá được lật ra cho **lời bói của đúng lá đó theo chủ đề đã chọn**. Bốc bài **không phải lúc nào cũng có lộc**: **50%** nhận lộc gắn với lá đó (bảng 4.1.3), **50%** nhận **một lời chúc** (20 câu, `TAROT_WISHES`). Tỉ lệ cấu hình ở `tarotRewardPct` | YC |
| TR-07 | Thứ tự lá úp do máy chủ xáo cho từng lượt và **không gửi xuống trình duyệt** (chỉ gửi số lá). Kết quả lộc/lời chúc cũng gieo theo lượt. Tải lại trang không đổi lá, không bốc thêm được | ĐX |
| TR-08 | Lá có animation lật. Chế độ giảm chuyển động thì lật không hiệu ứng | ĐX |
| TR-09 | **Bộ sưu tập 22 lá**: lá bốc lần đầu được mở khóa, lá chưa có hiện dạng bóng mờ | ĐX |
| TR-10 | Gom đủ 22 lá nhận huy hiệu "Chủ bài" | ĐX |

#### 4.1.3 Ba loại lộc

| Lộc | Hiệu ứng | Các lá áp dụng |
|---|---|---|
| 🍖 **Lộc ăn** | (v0.6) Dùng cho pet đang nuôi ở nhà: **+1 ngày vào chuỗi lên level**, pet **đói thì hết đói**. Không dùng được cho pet bỏ nhà, pet đóng băng, pet Lv5 (PT-09) |
| 🛡️ **Khiên trứng** | Nếu trứng đang ấp gặp **1 ngày lỡ**, khiên tự tiêu thụ và trứng **không ung**. Ngày đó không được tính tiến độ | The Emperor, The Hierophant, The Hermit, Justice, The Hanged Man, Death, The Tower |
| 🍀 **Cỏ may mắn** | Ở **lần nở kế tiếp**: rắn giảm 10 điểm % (40% → 30%), rồng tăng 2 điểm % (3% → 5%). Phần chênh 8 điểm % chia đều cho 10 loài còn lại (+0,8 mỗi loài). Tự tiêu thụ khi nở | The Magician, The High Priestess, Wheel of Fortune, The Star, The Moon, Judgement, The World |

Quy tắc đi kèm:
- Mỗi loại lộc giữ **tối đa 1**. Hạn dùng **7 ngày lịch** kể từ ngày bốc. Bốc trúng loại đang giữ thì làm mới hạn 7 ngày.
- Lộc đang giữ hiện thành icon gắn trên trứng hoặc pet (🛡️ trên trứng, 🍀 trên trứng, 🍖 ở thanh lộc của chuồng).
- Người dùng **không thấy con số tỉ lệ**, kể cả khi có 🍀. Giao diện chỉ ghi "🍀 đang giúp lần nở này may mắn hơn: ít rắn hơn, dễ ra rồng hơn".

**Bảng tỉ lệ khi có 🍀** (chỉ admin thấy)

| Loài | Thường | Có 🍀 |
|---|---|---|
| Rắn | 40% | **30%** |
| Lợn | 15% | 15,8% |
| Chó | 10% | 10,8% |
| Rồng | 3% | **5%** |
| 8 loài còn lại (mỗi loài) | 4% | 4,8% |
| **Tổng** | **100%** | **100%** (30 + 15,8 + 10,8 + 5 + 8 × 4,8 = 100) |

Trong nhóm rắn, 6 loài giữ nguyên tỉ trọng nội bộ (đuôi chuông 7/30, hổ mang 6/30...).

#### 4.1.4 Danh sách 22 lá và lời bói (giọng văn phòng, luôn tích cực)

| # | Lá | Lời bói | Lộc |
|---|---|---|---|
| 0 | The Fool (Chàng Khờ) | Cứ thử cách mới đi, bước đầu vụng về cũng là bước đầu. | 🍖 |
| 1 | The Magician (Nhà Ảo Thuật) | Bạn có đủ công cụ trong tay rồi, chỉ cần bấm "Bắt đầu". | 🍀 |
| 2 | The High Priestess (Nữ Tư Tế) | Đọc kỹ lại yêu cầu, câu trả lời nằm ở dòng bạn hay lướt qua. | 🍀 |
| 3 | The Empress (Nữ Hoàng) | Hôm nay hợp chăm sóc: cho pet ăn, cho đồng đội một lời khen. | 🍖 |
| 4 | The Emperor (Hoàng Đế) | Lên kế hoạch rõ ràng, mọi thứ sẽ vào nề nếp. | 🛡️ |
| 5 | The Hierophant (Giáo Hoàng) | Làm đúng quy trình hôm nay, mai đỡ phải sửa. | 🛡️ |
| 6 | The Lovers (Tình Nhân) | Một cuộc phối hợp ăn ý đang chờ bạn. | 🍖 |
| 7 | The Chariot (Cỗ Xe) | Tiến độ đang về phía bạn, giữ tay lái thật chắc. | 🍖 |
| 8 | Strength (Sức Mạnh) | Bình tĩnh là sức mạnh. Deadline cũng phải nể. | 🍖 |
| 9 | The Hermit (Ẩn Sĩ) | Dành 25 phút tập trung không thông báo, bạn sẽ bất ngờ. | 🛡️ |
| 10 | Wheel of Fortune (Bánh Xe Số Phận) | Vận may đang quay về phía bạn. | 🍀 |
| 11 | Justice (Công Lý) | Số liệu rõ ràng thì tranh luận ngắn hẳn. | 🛡️ |
| 12 | The Hanged Man (Người Treo Ngược) | Thử nhìn vấn đề từ phía người dùng, lời giải sẽ hiện ra. | 🛡️ |
| 13 | Death (Tử Thần) | Một việc cũ khép lại để việc mới tốt hơn bắt đầu. | 🛡️ |
| 14 | Temperance (Tiết Độ) | Cân bằng giữa họp và làm, hôm nay bạn làm được. | 🍖 |
| 15 | The Devil (Ác Quỷ) | Cám dỗ ăn vặt đang gọi tên. Nhớ chia cho pet một miếng. | 🍖 |
| 16 | The Tower (Tòa Tháp) | Có thể có thay đổi bất ngờ, chuẩn bị sẵn phương án B. | 🛡️ |
| 17 | The Star (Ngôi Sao) | Bạn đang là ngôi sao của nhóm, cứ tỏa sáng. | 🍀 |
| 18 | The Moon (Mặt Trăng) | Điều chưa rõ thì hỏi lại, đừng đoán. | 🍀 |
| 19 | The Sun (Mặt Trời) | Ngày nắng đẹp, việc trôi chảy, pet no nê. | 🍖 |
| 20 | Judgement (Phán Xét) | Nhìn lại một việc đã làm tốt và tự thưởng cho mình. | 🍀 |
| 21 | The World (Thế Giới) | Một chặng đã hoàn thành. Ăn mừng nhỏ thôi rồi đi tiếp. | 🍀 |

Nội dung lời bói do admin duyệt và sửa được.

---

### 4.2 Ấp trứng

#### 4.2.1 Quy tắc ấp trứng
| Mã | Yêu cầu | Nguồn |
|---|---|---|
| EG-01 | Mỗi người ấp **1 quả trứng tại một thời điểm** | ĐX |
| EG-02 | (v0.6) Trứng cần **3 ngày hợp lệ liên tiếp** (tính theo ngày làm việc) để nở | YC |
| EG-03 | Ngày bấm "Bắt đầu ấp" là ngày thứ 1 nếu là ngày làm việc. Thời gian sử dụng trước lúc bấm trong ngày vẫn được tính. Bắt đầu vào ngày không tính thì ngày 1 là ngày làm việc kế tiếp | ĐX |
| EG-04 | Hệ thống **tự ghi nhận** ngày hợp lệ ngay khi đạt 5 phút, người dùng không phải bấm. Trứng rung và nứt thêm một vết theo từng ngày (3 chấm tiến độ) | ĐX |
| EG-05 | Trứng nở **ngay trong phiên** khi người dùng đạt 5 phút của ngày thứ 3, có màn nở (mục 5.3) | ĐX |
| EG-06 | (v0.6) Chỉ bắt đầu được trứng mới khi (1) bộ sưu tập chưa đủ **5 pet** (tính cả pet đóng băng, pet Lv5, pet bỏ nhà) và (2) **không có pet đang nuôi** (mọi pet đã đóng băng hoặc đã lên Lv5). Pet dưới Lv3 phải nuôi lên Lv3 rồi đóng băng, pet bỏ nhà phải gọi về trước. Nếu không, hệ thống chặn và giải thích lý do | YC |

#### 4.2.2 Trứng ung thành "trứng thối"
| Mã | Yêu cầu | Nguồn |
|---|---|---|
| EG-07 | Nếu **một ngày làm việc** trong thời gian ấp là ngày lỡ, trứng chuyển sang **Ung** vào 00:00 ngày kế tiếp. Ngày không tính thì trứng đứng yên | YC |
| EG-08 | Nếu người dùng đang có 🛡️ còn hạn, khiên tự tiêu thụ thay vì để trứng ung. Ngày đó không được tính tiến độ | ĐX |
| EG-09 | Trứng ung mất toàn bộ tiến độ. Trứng hiện hình trứng thối dễ thương (có mùi 💨) và **+1 vào bộ đếm "trứng thối"**, ví dụ "Bộ sưu tập trứng thối: 3 quả 🥚💨" | YC |
| EG-10 | Người dùng được bắt đầu trứng mới **ngay** (nút "Ấp quả mới" tự dọn trứng thối) | ĐX |
| EG-11 | Thông báo trứng ung là **riêng tư** | ĐX |

**Trạng thái của trứng**

| Từ trạng thái | Sự kiện | Sang trạng thái |
|---|---|---|
| (chưa có) | Bấm "Bắt đầu ấp" (đủ điều kiện EG-06) | Đang ấp (0/3) |
| Đang ấp | Ngày hợp lệ được ghi nhận, chưa đủ 5 | Đang ấp (+1) |
| Đang ấp | Đủ 5 ngày hợp lệ | **Đã nở** → tạo pet |
| Đang ấp | Ngày lỡ, có 🛡️ | Đang ấp (giữ nguyên), 🛡️ bị tiêu thụ |
| Đang ấp | Ngày lỡ, không có 🛡️ | **Ung**, trứng thối +1 |
| Đang ấp | Ngày không tính | Đang ấp (giữ nguyên) |
| Ung | Bấm "Dọn trứng" hoặc "Ấp quả mới" | (chưa có) |

#### 4.2.3 Danh sách thú nở ra: 12 con giáp [YC]

| Con giáp | Loài | Tỉ lệ thường |
|---|---|---|
| Tỵ | **Rắn** (6 loài, xem 4.2.4) | **40%** |
| Hợi | Lợn | **15%** |
| Tuất | Chó | **10%** |
| Thìn | Rồng | **3%** |
| Tý | Chuột | 4% |
| Sửu | Trâu | 4% |
| Dần | Hổ | 4% |
| Mão | **Mèo** (theo văn hóa Việt Nam) | 4% |
| Ngọ | Ngựa | 4% |
| Mùi | Dê | 4% |
| Thân | Khỉ | 4% |
| Dậu | Gà | 4% |
| | **Tổng** | **100%** (40 + 15 + 10 + 3 + 8 × 4) |

| Mã | Yêu cầu | Nguồn |
|---|---|---|
| EG-12 | Quay 2 bước: chọn con giáp theo bảng trên, nếu ra Rắn thì chọn tiếp loài rắn theo 4.2.4 | YC |
| EG-13 | Tỉ lệ có thể thay đổi **tạm thời** bởi 🍀 (4.1.3). **Tỉ lệ là bí mật với người dùng** (v0.3): không hiển thị ở Lồng ấp, màn nở hay bất kỳ đâu, để mỗi lần nở là một bất ngờ. Chỉ admin xem trong cấu hình và log quay | YC |
| EG-14 | Mỗi lần quay ghi log: người dùng, trứng, bảng tỉ lệ đã dùng, số ngẫu nhiên, kết quả | ĐX |

#### 4.2.4 Các loài rắn (troll văn phòng) [YC]

| Loài rắn | Tỉ lệ trên tổng | Câu troll (nhắm vào loài, không nhắm vào người) |
|---|---|---|
| Rắn đuôi chuông | 10% | "Đến đâu kêu đến đó, đúng chuẩn nhắc deadline." |
| Rắn hổ mang | 8% | "Bạnh cổ lên là biết sắp có cuộc họp khẩn." |
| Rắn cạp nong | 8% | "Sọc vàng đen nhìn như cảnh báo, nhưng thật ra rất hiền." |
| Rắn cạp nia | 6% | "Sọc trắng đen, online nhưng im lặng như đang đọc không trả lời." |
| Rắn ráo | 4% | "Chạy nhanh hơn cả tiến độ dự án." |
| Rắn lục đuôi đỏ | 4% | "Xanh mướt, chỉ đỏ mỗi cái đuôi như vừa bị comment review." |
| **Tổng** | **40%** | |

#### 4.2.4b Các loại trong từng con giáp (v0.4, tỉ lệ do BA đề xuất, chủ sở hữu duyệt 2026-12-01)

Quay 2 bước: con giáp theo bảng 4.2.3, rồi loại theo **trọng số trong con giáp** dưới đây (phổ biến → hiếm). Mọi tỉ lệ đều **bí mật** với người chơi, cấu hình ở `config.variantOdds`.

| Con giáp | Loại (trọng số) |
|---|---|
| Chuột | Chuột xám 40, Chuột bạch 25, Chuột cống 25, **Hamster 10** |
| Trâu | Trâu đen 40, Nghé con 30, Trâu trắng 20, **Bò tót 10** |
| Hổ | Hổ vàng 45, Hổ Siberia 25, Hổ trắng 20, **Hổ đen 10** |
| Mèo | Mèo cam 35, Mèo xám Anh 25, Mèo đen 25, **Mèo tam thể 15** (may mắn) |
| Rồng | Rồng đỏ 40, Rồng vàng 30, Thanh long 20, **Rồng băng 10** |
| Rắn | Đuôi chuông 10, Hổ mang 8, Cạp nong 8, Cạp nia 6, **Ráo 4**, **Lục đuôi đỏ 4** (tổng 40 = 40% mọi lần nở) |
| Ngựa | Ngựa nâu 40, Ngựa bạch 25, Pony hồng 20, **Ngựa vằn 15** |
| Dê | Dê trắng 40, Dê đen 25, Cừu bông 20, **Dê núi 15** |
| Khỉ | Khỉ vàng 30, Khỉ con 25, Khỉ đầu chó 20, Đười ươi 15, **Khỉ đột 10** |
| Gà | Gà mái 35, Gà trống 30, Gà con 25, **Gà ác 10** |
| Chó | Chó cỏ 35, Shiba 20, Corgi 20, Husky 15, **Dalmatian 10** |
| Lợn | Lợn nhà 30, Lợn hồng 25, Lợn đen 20, Lợn Móng Cái 15, **Lợn rừng 10** |

Ví dụ: hiếm nhất là Rồng băng = 3% × 10/100 = **0,3%** mỗi lần nở.

#### 4.2.5 Yêu cầu hình ảnh
| Mã | Yêu cầu | Nguồn |
|---|---|---|
| EG-15 | Mọi con vật có phong cách chibi/kawaii theo file mẫu `Bộ pet 12 con giáp_ bản thử Rắn, Lợn, Rồng.html`: mắt tròn có đốm sáng, má hồng, viền đậm, bo tròn | YC |
| EG-16 | Rắn không răng nanh, không nọc độc, không biểu cảm đáng sợ | ĐX |
| EG-17 | Mỗi loài có **3 hình theo level**, cộng biến thể biểu cảm "đói". Xuất PNG hoặc WebP nền trong suốt, kích thước 32/64/128/256 px. Tổng 17 loài × 3 level = **51 hình** | ĐX |
| EG-18 | Ảnh do PO tạo bằng công cụ AI theo bộ prompt ở Phụ lục B | GĐ |

---

### 4.3 Pet: nuôi, lên level, đói, bỏ nhà, tèo

#### 4.3.1 Số lượng và đặt tên
| Mã | Yêu cầu | Nguồn |
|---|---|---|
| PT-01 | (v0.6) Bộ sưu tập của mỗi người có tối đa **5 pet** còn sống (pet đang nuôi, pet đóng băng, pet Lv5, pet bỏ nhà đều tính). Mỗi lúc chỉ có **1 pet đang nuôi** (pet dưới Lv5 đang ở nhà hoặc đang bỏ nhà). Pet tèo trả lại chỗ | YC |
| PT-02 | Người dùng đặt tên pet (tối đa 20 ký tự, có lọc từ ngữ không phù hợp). Tên mặc định là tên loài | ĐX |

#### 4.3.2 Level và tiến hóa (5 level, v0.4)

Hình theo file mẫu chủ sở hữu đã duyệt `Bộ pet 12 con giáp_ nhiều loại, 5 level.html` (port 1:1 sang `src/components/game/pet-art-svg.ts`).

(v0.6) Pet lên level khi được cho ăn **đủ số ngày làm việc liên tiếp** của level đó. Mỗi lần lên level, chuỗi đếm lại từ 0.

| Level | Số ngày cho ăn liên tiếp để lên level này | Tổng tối thiểu từ khi nở | Hình thái |
|---|---|---|---|
| 1. Sơ sinh | (khi nở) | 0 | Nhỏ xíu, trơn, mắt to |
| 2. Nhóc con | **3** | 3 | To hơn, nơ hoặc khăn quàng |
| 3. Thiếu niên | **5** | 8 | Thẻ nhân viên. **Từ level này được đóng băng** |
| 4. Trưởng thành | **7** | 15 | Kính và cà vạt |
| 5. Huyền thoại | **9** | 24 | Hào quang vàng, sao lấp lánh, avatar có viền vàng. Không cần ăn nữa |

| Mã | Yêu cầu | Nguồn |
|---|---|---|
| PT-03 | Pet lên level khi chuỗi ngày ăn đạt số ngày ở bảng trên. Mỗi lần lên level hiển thị animation tiến hóa, hình pet và avatar tự cập nhật. Thẻ pet hiện "Cho ăn x/y ngày liên tiếp để lên LvN" | YC |
| PT-04 | (v0.6) **Mọi lần lên level** (Lv2 đến Lv5) đều tạo tin công khai trên Feed | YC |
| PT-05 | (v0.6) Level **không bao giờ giảm**. Lỡ 1 ngày làm việc thì chuỗi ngày ăn của pet đang nuôi **về 0**. Ngày không tính (cuối tuần, lễ) không làm đứt chuỗi | YC |

#### 4.3.3 Thức ăn
| Mã | Yêu cầu | Nguồn |
|---|---|---|
| PT-06 | Mỗi **ngày hợp lệ**, pet đang nuôi ở nhà (khỏe hoặc đói) nhận 1 phần ăn. Pet đóng băng và pet Lv5 không nhận phần ăn | YC |
| PT-07 | Người dùng bấm "Cho ăn" (+1 ngày vào chuỗi). Nếu đến cuối ngày hợp lệ mà chưa bấm, hệ thống **tự cho ăn** để pet không bị đói oan và chuỗi không đứt | ĐX |
| PT-08 | Phần ăn của ngày không cộng dồn sang ngày sau | ĐX |
| PT-09 | (v0.6) 🍖 cộng thêm 1 ngày vào chuỗi ngày ăn (có thể làm pet lên level ngay), và là cách duy nhất để hết đói ngay trong ngày lỡ. 🍖 không khôi phục chuỗi đã đứt. Không dùng cho pet bỏ nhà, pet đóng băng, pet Lv5 | ĐX |

#### 4.3.3b Đóng băng pet (v0.6) [YC]

| Mã | Yêu cầu | Nguồn |
|---|---|---|
| PT-20 | Người dùng bấm **"Đóng băng"** cho pet đang nuôi khi pet đạt **Lv3 hoặc Lv4**, đang ở nhà và **không đói**. Có hộp xác nhận. Người chơi có thể không đóng băng mà nuôi tiếp lên Lv5 | YC |
| PT-21 | Pet đóng băng **không ăn, không đói, không bỏ nhà, không tèo, không lên level**. Level và chuỗi ngày ăn được **giữ nguyên**. Ngày đóng băng không tính vào "số ngày làm việc đã nuôi" | YC |
| PT-22 | Pet đóng băng vẫn nằm trong bộ sưu tập và **làm avatar được**, nhưng **không đi dạo**. Ở Sở thú, pet đóng băng đứng yên và có dấu 🧊 | YC |
| PT-23 | **Rã băng** được khi không có pet đang nuôi và không đang ấp trứng. Pet rã băng về Khỏe, giữ level và chuỗi, được ăn ngay nếu hôm nay đã là ngày hợp lệ | ĐX |
| PT-24 | Pet **Lv5** không cần ăn nữa: không có nút "Cho ăn", không đói, không bỏ nhà, không tèo vì đói, không cần đóng băng, không chặn ấp trứng. Vẫn đi dạo và làm avatar | YC |

#### 4.3.4 Đói, bỏ nhà đi, tèo [YC]

| Mã | Yêu cầu | Nguồn |
|---|---|---|
| PT-10 | Lỡ **1 ngày làm việc** thì pet **Đói** (mắt buồn, gầy). Chủ pet nhận nhắc riêng: "Bé X đang đói, hôm nay dùng tool đủ 5 phút nhé" | YC |
| PT-11 | Pet đói được ăn (ngày hợp lệ kế tiếp hoặc 🍖) thì về **Khỏe** | YC |
| PT-12 | Pet đói mà lỡ thêm **ngày làm việc thứ 2 liên tiếp**: nếu pet **chưa từng bỏ nhà** thì pet **Bỏ nhà đi** | YC |
| PT-13 | Khi pet bỏ nhà, người dùng có **3 ngày làm việc** kế tiếp để gọi về. Pet về khi người dùng có **2 ngày hợp lệ bất kỳ** (không cần liên tiếp) trong 3 ngày đó. Pet về ngay khi đạt 5 phút của ngày hợp lệ thứ 2, trạng thái Khỏe, giữ nguyên level (chuỗi ngày ăn đã về 0 từ ngày lỡ) | YC |
| PT-14 | Hết 3 ngày làm việc mà chưa đủ 2 ngày hợp lệ thì pet **Tèo** | YC |
| PT-15 | Pet đã từng bỏ nhà mang dấu **"⚠️ lần sau là tèo"**. Pet này mà lại đói và lỡ ngày thứ 2 liên tiếp thì **tèo luôn**, không bỏ nhà nữa | YC |
| PT-16 | Thẻ của pet bỏ nhà hiện tờ giấy "Đi tìm chủ chăm hơn" và bộ đếm "Còn X ngày, đã đủ 5 phút Y/2 ngày" | ĐX |
| PT-17 | Pet tèo được đưa vào mục **Kỷ niệm** (tên, loài, level cao nhất, số ngày làm việc đã nuôi, ngày tèo). Không hồi sinh | ĐX |
| PT-18 | Mọi thông báo đói, bỏ nhà, gọi về, tèo đều **riêng tư** | ĐX |
| PT-19 | Ngày không tính (cuối tuần, lễ) không làm pet đói và **không tính vào hạn 3 ngày** | YC |

(v0.6) Các quy tắc đói, bỏ nhà, tèo chỉ áp dụng cho **pet đang nuôi**. Pet đóng băng và pet Lv5 không bị ảnh hưởng (PT-21, PT-24).

**Trạng thái của pet**

| Từ trạng thái | Sự kiện | Sang trạng thái |
|---|---|---|
| (trứng nở) | Nở thành công | Khỏe (Level 1) |
| Khỏe | Ngày lỡ | Đói |
| Đói | Được ăn (ngày hợp lệ hoặc 🍖) | Khỏe |
| Đói | Ngày lỡ thứ 2 liên tiếp, **chưa từng** bỏ nhà | **Bỏ nhà đi** (hạn 3 ngày làm việc) |
| Đói | Ngày lỡ thứ 2 liên tiếp, **đã từng** bỏ nhà | **Tèo** |
| Bỏ nhà đi | Đạt ngày hợp lệ thứ 2 trong hạn | Khỏe (mang dấu ⚠️) |
| Bỏ nhà đi | Hết 3 ngày làm việc, chưa đủ 2 ngày hợp lệ | **Tèo** |
| Khỏe | Chuỗi ngày ăn đủ số ngày của level kế tiếp | Khỏe (Level +1, chuỗi về 0) |
| Khỏe (Lv3, Lv4) | Bấm "Đóng băng" | **Đóng băng** |
| Đóng băng | Bấm "Rã băng" (không có pet đang nuôi, không ấp trứng) | Khỏe (giữ level và chuỗi) |
| Khỏe | Lên Lv5 | **Huyền thoại** (không cần ăn) |
| Tèo | (tự động) | Kỷ niệm, trả chỗ trong bộ sưu tập |

```mermaid
stateDiagram-v2
  [*] --> Khoe: nở
  Khoe --> Doi: lỡ 1 ngày (chuỗi về 0)
  Doi --> Khoe: ngày hợp lệ / 🍖
  Doi --> BoNha: lỡ ngày 2 (lần đầu)
  Doi --> Teo: lỡ ngày 2 (đã từng bỏ nhà)
  BoNha --> Khoe: 2/3 ngày hợp lệ
  BoNha --> Teo: hết 3 ngày
  Khoe --> DongBang: Lv3-4, bấm Đóng băng
  DongBang --> Khoe: Rã băng
  Khoe --> HuyenThoai: lên Lv5
  Teo --> [*]: vào Kỷ niệm
```

---

### 4.4 Avatar

| Mã | Yêu cầu | Nguồn |
|---|---|---|
| AV-01 | Khi trứng nở, pet mới **trở thành avatar** của người đó ngay | YC |
| AV-02 | Avatar pet hiển thị ở **mọi nơi có avatar** trong TTM (user menu, bình luận Epic, danh sách người dùng...), dùng chung một component `UserAvatar` | ĐX |
| AV-03 | Avatar phản ánh level hiện tại (Lv5 Huyền thoại có viền vàng) và biểu cảm (đói thì mắt buồn) | ĐX |
| AV-04 | (v0.6) Người dùng chọn được **pet bất kỳ đang ở nhà hoặc đang đóng băng** làm avatar, hoặc bật **"Dùng ảnh gốc"** | ĐX |
| AV-05 | Pet đang làm avatar mà **tèo hoặc bỏ nhà** thì avatar chuyển sang pet ở nhà mới nhất. Không còn pet ở nhà thì hiện ảnh gốc, kèm dấu **"📝 đi vắng"** nếu có pet đang bỏ nhà. Pet được gọi về không tự làm lại avatar | GĐ A4 |
| AV-06 | Hệ thống lưu ảnh gốc của người dùng (TTM hiện chưa có, mặc định dùng chữ viết tắt) | ĐX |

---

### 4.5 Thông báo và Feed

| Mã | Yêu cầu | Nguồn |
|---|---|---|
| NT-01 | Khi trứng nở, hệ thống **tạo và lưu tin công khai** để mọi người biết ai ấp được con gì | YC |
| NT-02 | Nội dung: avatar và tên người ấp, loài (kèm loại rắn), độ hiếm, ngày, liên kết xem pet | YC |
| NT-03 | Phạm vi công khai: **toàn bộ người dùng TTM** | YC |
| NT-04 | Tin nở **Rồng** có banner nổi bật. Tin nở **Rắn** kèm câu troll của loài đó (4.2.4). Câu troll do admin duyệt | ĐX |
| NT-05 | (v0.6) Tin pet lên **mọi level** (Lv2 đến Lv5) đều công khai. Tin lên Lv5 ghi "đã lên Huyền thoại ✨". Mã loại tin vẫn là `legend` để giữ tin và cài đặt tắt tin cũ | YC |
| NT-06 | Tin **riêng tư** (chỉ chủ thấy): trứng ung, pet đói, bỏ nhà, gọi về, tèo, nhận lượt Tarot, bốc được lộc | ĐX |
| NT-07 | Người dùng **tắt được từng loại** tin công khai (nở trứng, lên level) và **ẩn một người** cụ thể | ĐX |
| NT-08 | Chuông ở header có chấm đỏ khi có tin mới chưa xem | ĐX |
| NT-09 | Tin được lưu tối thiểu 90 ngày (cấu hình được) | ĐX |
| NT-10 | Giai đoạn 2: thả emoji vào tin | ĐX |
| NT-11 | (v0.7) Tin **riêng tư** thêm: nhận lượt quay quà Noel, quay trúng quà, gắn đồ cho pet, hết mùa Noel, pet con được sinh ra, lần sinh bị bỏ vì cả hai bộ sưu tập đủ 5 pet | ĐX |

---

### 4.6 Noel 2026: quà đăng nhập, ghép đôi, pet con (v0.7, REQ-20261209-01)

Chủ sản phẩm chốt 09/12/2026. Spec chi tiết: `docs/superpowers/specs/2026-12-09-goc-pet-noel-design.md`.

#### 4.6.1 Quà Noel
| Mã | Yêu cầu | Nguồn |
|---|---|---|
| NL-01 | Chương trình chạy từ **10/12/2026 đến hết 25/12/2026** (giờ máy chủ, UTC+7). Mọi ngày tính theo đồng hồ máy chủ (BR-04b) | YC |
| NL-02 | (sửa 09/12, REQ-20261209-03) Vào TTM **2 ngày làm việc liên tiếp** kể từ 10/12 thì nhận **1 lượt quay quà** (trước là 3 ngày). Cùng luật chuỗi với Tarot: cuối tuần, ngày lễ không làm đứt chuỗi, ngày làm việc không vào thì chuỗi về 0, đủ 2 ngày là cộng thêm lượt. Chuỗi Noel đếm riêng, không ảnh hưởng chuỗi Tarot | YC |
| NL-02b | (REQ-20261209-03) **Lượt quay tặng**: lần đầu người chơi vào TTM trong mùa Noel (từ 10/12, ngày nào cũng được, kể cả cuối tuần) được tặng **1 lượt quay**, mỗi người một lần. Đang giữ lượt chưa quay thì không cộng thêm (tối đa 1 lượt) | YC |
| NL-03 | Giữ tối đa **1 lượt** chưa quay (như Tarot). Đủ chuỗi khi đang giữ lượt thì lượt mới bỏ, chuỗi về 0 | YC |
| NL-04 | (sửa 09/12, REQ-20261209-03) Quay 1 lần ra một trong 4 kết quả: 🍀 **Chúc bạn may mắn lần sau 32%** (không có quà, lượt quay đã dùng), 🎅 mũ Noel **32%**, 🧣 khăn quàng cổ Noel **32%**, 🛷 xe tuần lộc **4%**. Máy chủ quay và ghi theo lượt, gửi lại yêu cầu không quay lại được. Tỉ lệ không hiển thị cho người chơi | YC |
| NL-04b | (REQ-20261209-03, chủ sản phẩm chốt 09/12) Kết quả định sẵn: tài khoản **dunglq1** nhận **xe tuần lộc ở lần quay thứ 2** thay cho kết quả ngẫu nhiên (cấu hình `noel.forcedDraws`). Không hiển thị trong popup hay giao diện game. Nếu bé nào của tài khoản này cũng đã có xe thì áp luật bỏ qua như NL-05 | YC |
| NL-04c | (REQ-20261210-02, chủ sản phẩm tặng 10/12) Quà riêng theo tài khoản (cấu hình `ownerGifts`), mỗi món trao một lần ở lần mở TTM kế tiếp: **maiptp** nở ngay **Trâu điên** (Trâu đen, tên đặt sẵn "Trâu điên"), **linhtm10** nở ngay **Khỉ đột**; trứng đang ấp (nếu có) bị thay, không cần đủ ngày. Từ **10:30 ngày 10/12/2026** (giờ VN), lần mở TTM kế tiếp của hai tài khoản này có **1 lượt quay quà Noel** (vẫn tối đa 1 lượt, kết quả ngẫu nhiên). Không hiển thị trong giao diện. Nếu đang nuôi một pet chưa đủ Lv thì quà nở chờ lần sau | YC |
| NL-05 | Một bé chỉ mặc **mỗi món 1 cái**. Quay trúng món nào thì người chơi **chọn một bé chưa có món đó** để gắn (bé nào còn sống cũng được, kể cả bé đóng băng). Nếu **bé nào cũng có món đó rồi** thì món quà **bị bỏ qua** (không quay lại). Cần có ít nhất 1 pet mới quay được, lượt quay vẫn được giữ | YC |
| NL-06 | Món quà chưa gắn chặn lượt quay kế tiếp cho đến khi gắn xong | ĐX |
| NL-07 | Hết ngày **25/12** (0h ngày 26/12): mọi đồ Noel trên pet, lượt quay chưa dùng và món quà chưa gắn **tự biến mất**. Người chơi nhận thông báo riêng | YC |
| NL-08 | Hiển thị đồ Noel trên pet ở Chuồng, Sở thú và pet đi dạo | ĐX |
| NL-09 | (REQ-20261209-02) **Popup thông báo cập nhật Noel**: từ **06:00 ngày 10/12/2026** (giờ máy chủ) đến hết 25/12, người dùng đăng nhập thấy popup ngắn giới thiệu Quà Noel, Ghép đôi, Pet con và Sở thú phủ tuyết. Hiện **một lần mỗi người** (đóng ở máy nào thì máy khác cũng không hiện lại); không mở chồng lên popup ra mắt Góc Pet (người chưa đóng popup ra mắt sẽ thấy popup Noel ngay sau). Nút "Xem quà Noel" mở tab Tarot, "Để sau" chỉ đóng | YC |

#### 4.6.2 Ghép đôi
| Mã | Yêu cầu | Nguồn |
|---|---|---|
| GD-01 | Ghép đôi giữa pet của **hai người chơi khác nhau**. Người này gửi lời mời, người kia **đồng ý** thì mới ghép. Chỉ gửi lời mời mới trong 10/12 đến 25/12; lời mời chưa trả lời sẽ hết hiệu lực sau 25/12 | YC |
| GD-02 | Cả hai pet phải đang **ở nhà** (khỏe hoặc đói). Pet đóng băng, bỏ nhà không ghép được | ĐX |
| GD-03 | **Không ghép** hai bé cùng nhóm tứ hành xung: Dần - Thân - Tỵ - Hợi (hổ, khỉ, rắn, lợn), Thìn - Tuất - Sửu - Mùi (rồng, chó, trâu, dê), Tý - Ngọ - Mão - Dậu (chuột, ngựa, mèo, gà) | YC |
| GD-04 | Một pet chỉ nằm trong **một lời mời hoặc một cặp** tại một thời điểm | ĐX |
| GD-05 | Cặp đôi **giữ nguyên cho đến khi một trong hai chủ hủy** (kể cả sau 25/12). Từ chối lời mời, hủy lời mời, hủy ghép đôi dùng chung một thao tác "kết thúc" | YC |
| GD-06 | Hai pet đã ghép **nắm tay cùng di chuyển** ở Sở thú | YC |
| GD-07 | Nếu **một trong hai pet có xe tuần lộc** thì pet kia **đi ké** (cùng ngồi một xe). Pet đi ké không được sở hữu món đó, hết hạn thì cả hai hết đi xe | YC |
| GD-08 | Một trong hai pet tèo thì cặp đôi **tự kết thúc** vào lần xử lý kế tiếp | ĐX |

#### 4.6.3 Pet con
| Mã | Yêu cầu | Nguồn |
|---|---|---|
| PC-01 | Cứ **30 ngày ghép đôi liên tục** thì sinh **1 pet con**, lặp lại mỗi 30 ngày cho đến khi cặp bị hủy. Máy chủ xử lý khi có người mở game hoặc Sở thú sau ngày đến hạn, bù đủ các kỳ đã bỏ lỡ (tối đa 12 kỳ mỗi lần), mỗi kỳ đúng một lần | YC |
| PC-02 | Pet con **sinh trực tiếp** (không qua trứng), Lv1, **loài và loại lấy từ một trong hai bố mẹ** (bốc thăm) | YC |
| PC-03 | Người nhận: cả hai còn chỗ (dưới 5 pet) thì **bốc thăm** một người; chỉ một người còn chỗ thì **người đó nhận**; **cả hai đủ 5 pet thì không sinh** (kỳ đó coi như đã qua, kỳ sau vẫn tính) | YC |
| PC-04 | Pet con vào trạng thái **ngủ đông** (dùng lại trạng thái đóng băng): không ăn, không đói, không lên level, không đi dạo, không chặn việc ấp trứng, chiếm 1 chỗ trong bộ sưu tập, **không tự đổi avatar**. Chủ đánh thức bằng nút "Rã băng" (cần không có pet đang nuôi và không ấp trứng). Muốn ghép đôi tiếp thì phải đánh thức trước | PO chốt 09/12 |

#### 4.6.4 Sở thú mùa Noel
| Mã | Yêu cầu | Nguồn |
|---|---|---|
| SZ-01 | Trong thời gian chương trình, Sở thú đổi sang giao diện **Giáng Sinh**: trời đêm, nền tuyết, **tuyết rơi**, **cây thông Noel**, dây đèn nhấp nháy, quà, người tuyết. Hết chương trình trở về giao diện thường. Chế độ giảm chuyển động thì tắt tuyết rơi và nhấp nháy | YC |
| SZ-02 | Panel "Ghép đôi mùa Noel" ở Sở thú: gửi lời mời, trả lời lời mời, danh sách cặp, hủy. Tab Sở thú báo số lời mời đang chờ | ĐX |

---

## 5. Trải nghiệm người dùng

### 5.1 Widget ở header (luôn nhìn thấy)
- Nằm ở góc phải header của TTM, dùng màu IAS (primary #141ED2) để hợp giao diện [GĐ A5].
- Gồm: hình trứng hoặc pet nhỏ, **vòng tròn tiến độ 0 đến 5 phút** quanh hình, **3 chấm** tiến độ ấp, chỉ báo **"🔥 2/3"** chuỗi Tarot.
- Đủ 5 phút: vòng tròn đầy, hiện "Hôm nay xong rồi 🎉".
- Có lượt Tarot: chấm hồng nhấp nháy "Có lượt bói!".
- Pet đói: hình pet mắt buồn kèm 😢. Pet bỏ nhà: hiện 📝.
- Ngày không tính: "Hôm nay nghỉ, trứng và pet đang ngủ 💤".
- Dòng nhỏ khi mở popover: **"Chỉ đếm số phút, không ghi nội dung bạn làm"**.
- Bấm vào widget mở trang **Góc Pet**.

### 5.2 Trang Góc Pet (4 tab)
Trong Góc Pet dùng bảng màu vui của file mẫu (nền #eceeff, nhấn #ff5c8a, vàng #f0a400, font Baloo 2 và Nunito) [GĐ A5].

| Tab | Nội dung |
|---|---|
| **Chuồng** | Lồng ấp (trứng, 3 chấm, vết nứt, 🛡️ 🍀 đang gắn, dòng "Nở ra con gì? Bí mật!", nút "Bắt đầu ấp" / "Dọn trứng"), bộ sưu tập 5 chỗ (hình, tên sửa được, level và thanh "Cho ăn x/y ngày liên tiếp", nút "Cho ăn", "Dùng 🍖", "Đóng băng" (Lv3, Lv4), "Làm avatar"; thẻ pet đóng băng có nút "Rã băng"), tùy chọn "Dùng ảnh gốc", bộ đếm trứng thối, mục Kỷ niệm |
| **Tarot** | Chuỗi đăng nhập 3 chấm, trạng thái lượt, 22 lá úp hình quạt để chọn, lá đã bốc, bộ sưu tập 22 lá (bóng mờ nếu chưa có) |
| **Feed** | Tin công khai của mọi người và tin riêng của mình, banner rồng, câu troll rắn, cài đặt tắt loại tin và ẩn người |
| **Sở thú** | Bãi cỏ có pet của mọi người đi lại, hover hiện tên chủ. Bảng đếm loài "Phòng đang có 7 rắn, 0 rồng". Mục tiêu chung kiểu "Phòng chưa có rồng nào" |

### 5.2b Hướng dẫn và thẻ "Hôm nay của bạn" (v0.3)
- Lần đầu vào Góc Pet hiện màn **Cách chơi** 6 bước có hình: 5 phút mỗi ngày, ấp 3 ngày, nở bí mật, nuôi bé lên Lv5 (3/5/7/9 ngày liên tiếp), đóng băng bé Lv3 để ấp bé mới, Tarot 3 ngày. Mở lại bằng nút "❓ Cách chơi".
- Đầu Góc Pet luôn có thẻ **Hôm nay của bạn**: checklist (dùng TTM x/5 phút, trứng ngày x/5, cho pet ăn x/y, chuỗi vào TTM x/3) và **một việc nên làm tiếp** kèm nút đi tới, ví dụ "Đến Lồng ấp", "Bốc bài", "Cho ăn".
- Không hiển thị danh sách ngày lễ, ngày nghỉ (ai cũng nắm được). Ngày nghỉ chỉ ghi ngắn "Hôm nay nghỉ, trứng và pet đang ngủ 💤".

### 5.2c Dắt pet đi dạo (v0.3)
- Các pet đang ở nhà **đi dạo dọc chân màn hình** ở mọi trang TTM, pet làm avatar đi đầu. Pet đi qua lại và dừng nghỉ ở hai đầu.
- Pet đói thì ngồi yên, mặt buồn 😢 và tự lên tiếng một lần: "Đói quá… hôm nay dùng tool đủ 5 phút cho mình ăn nha".
- Bấm vào pet để nói chuyện: nhắc số phút còn thiếu, nhắc cho ăn, đọc lại lời bói Tarot gần nhất, nhắc khi có lượt bói.
- Tắt được bằng tùy chọn "Dắt pet đi dạo trên màn hình" ở tab Chuồng. Chế độ giảm chuyển động thì pet đứng yên.

### 5.3 Màn nở trứng
1. Trứng rung mạnh, nứt toác.
2. Vòng quay 12 con giáp chạy chậm dần. **Không hiện tỉ lệ.**
3. Nếu kết quả là **Rắn**: vòng quay dừng ở **bóng Rồng**, nhấp nháy, rồi trượt sang Rắn. Hiện loài rắn và câu troll.
4. Nếu là **Rồng**: pháo hoa, banner "RỒNG!".
5. Pet mới hiện ra, mời đặt tên. Avatar đổi ngay.
6. Chế độ giảm chuyển động: bỏ vòng quay, hiện thẳng kết quả.

### 5.4 Giọng văn cho phần phạt (hài, không gây tội lỗi)
- Trứng ung: "Ối, trứng thối rồi 🥚💨. Bộ sưu tập trứng thối của bạn: 3 quả. Ấp quả mới nhé!"
- Pet bỏ nhà: tờ giấy "Đi tìm chủ chăm hơn 🎒". "Dùng tool đủ 5 phút 2 ngày trong 3 ngày tới để gọi bé về."
- Pet tèo: "Bé X đã lên thiên đường pet 🌈. Bé được lưu trong Kỷ niệm."

---

## 6. Luồng người dùng tổng quát

```
Đăng nhập (ngày làm việc)
  ├─ Chuỗi đăng nhập +1 → đủ 3 ngày → +1 lượt Tarot (tối đa 1)
  │     └─ Bốc: chọn 1/22 lá → lời bói + lộc (🍖 / 🛡️ / 🍀) + mở khóa bộ sưu tập
  └─ Dùng tool (máy chủ đếm phút)
        └─ Đủ 5 phút → ngày hợp lệ
              ├─ Trứng: +1 ngày (đủ 5 → màn nở → pet mới thành avatar → tin công khai)
              ├─ Pet đang nuôi ở nhà: nhận phần ăn → chuỗi +1 → đủ 3/5/7/9 → lên level (mọi level → tin công khai); Lv3, Lv4 đóng băng được để ấp trứng mới
              └─ Pet bỏ nhà: +1 ngày gọi về (đủ 2 → về nhà)
Hết ngày làm việc mà không đủ 5 phút (ngày lỡ):
  ├─ Trứng ung (trừ khi có 🛡️) → trứng thối +1
  ├─ Pet khỏe → Đói
  ├─ Pet đói → Bỏ nhà (lần đầu) hoặc Tèo (đã từng bỏ nhà)
  └─ Pet bỏ nhà: hết 3 ngày mà chưa đủ 2 ngày hợp lệ → Tèo
Cuối tuần, ngày lễ: mọi thứ đứng yên
```

---

## 7. Yêu cầu phi chức năng

| Nhóm | Yêu cầu |
|---|---|
| Chống gian lận | Heartbeat 30 giây, máy chủ tính thời gian, trần 60 phút/ngày, chỉ đếm khi tab hiển thị và có thao tác |
| Quyền riêng tư | Chỉ lưu tổng số phút theo ngày trong bảng riêng của game. Admin, quản lý, HR **không xem được** số phút từng người. Không dùng để đánh giá nhân sự (cần cam kết bằng văn bản) |
| Tính nhất quán | Kết quả ngẫu nhiên do máy chủ quyết định và ghi log. Xử lý cắt ngày idempotent, chạy bù được nhiều ngày |
| Hiệu năng | Ảnh pet qua cache/CDN, tải < 200 ms. Không gọi DB dồn dập (hosted DB của TTM giới hạn kết nối) |
| Múi giờ | Cắt ngày theo giờ Việt Nam (UTC+7) |
| Khả năng tiếp cận | Tôn trọng `prefers-reduced-motion`, độ tương phản tối thiểu WCAG AA, dùng tốt trên mobile, mọi nút có nhãn |
| Kiểm soát nội dung | Tên pet có lọc từ, lời bói và câu troll do admin duyệt |
| Cấu hình | Mọi tham số ở mục 12 nằm trong bảng cấu hình |

---

## 8. Mô hình dữ liệu tối thiểu

**Đã cài (v0.4, `db/migrations/20261207_game_pet.sql`, CHƯA chạy):** toàn bộ trạng thái của một người chơi nằm trong một dòng JSON, vì luật chơi là hàm thuần trên một object (`src/modules/game/domain`). Ít bảng hơn, ghi theo từng người trong một transaction, gỡ bằng `.down.sql`.

```
game_player_states(user_id PK → users, state JSONB, last_heartbeat_at, updated_at)   -- trứng, pet, kỷ niệm, phút 60 ngày gần nhất
game_feed(id BIGSERIAL, actor_user_id → users, type, visibility[public|private], event_date, payload JSONB, created_at)
game_feed_prefs(user_id PK → users, prefs JSONB, updated_at)                            -- loại tin tắt, người bị ẩn, tin đã xem
game_rng_log(id, user_id → users, event, event_date, odds JSONB, roll, variant_roll, result, clover, forced, created_at)
```

Mô hình chuẩn hoá dưới đây là phương án ban đầu, giữ để tham khảo:

```
game_daily_activity(user_id, work_date, active_seconds, logged_in BOOLEAN, valid BOOLEAN)  -- unique(user_id, work_date); admin không có quyền đọc
game_player_state(user_id PK, login_streak, last_login_workday, tarot_tickets, rotten_egg_count,
                  equipped_pet_id, use_original_avatar BOOLEAN, last_closed_date)
game_eggs(id, user_id, status[incubating|hatched|spoiled|cleared], started_on, valid_days,
          last_credited_date, hatched_pet_id)
game_pets(id, user_id, species, variant, name, level, streak_days, status[healthy|hungry|away|frozen|dead],
          has_run_away BOOLEAN, away_since, away_workdays_elapsed, away_valid_days,
          last_fed_date, hatched_on, died_on, workdays_owned)
game_buffs(id, user_id, type[meat|shield|clover], granted_on, expires_on, used_on)
game_tarot_draws(id, user_id, ticket_granted_on, drawn_on, deck_order_json, picked_index, card_id, reward)
game_tarot_collection(user_id, card_id, first_drawn_on)              -- PK(user_id, card_id)
game_feed(id, type, actor_user_id, visibility[public|private], payload_json, created_at)
game_feed_prefs(user_id, muted_types_json, hidden_user_ids_json, last_seen_feed_at)
game_rng_log(id, user_id, event[hatch|tarot_shuffle], odds_snapshot_json, roll, result, created_at)
game_settings(id smallint DEFAULT 1 CHECK (id = 1), config_json)      -- theo mẫu bảng 1 dòng của TTM
```
Lịch ngày làm việc dùng lại bảng `holidays` và `makeup_workdays` đã có trong TTM.

---

## 9. Tiêu chí nghiệm thu (Given / When / Then)

| # | Tình huống và kết quả kỳ vọng |
|---|---|
| AC-01 | **Given** người dùng có 1 lượt Tarot. **When** chọn 1 lá rồi tải lại trang. **Then** vẫn hiện đúng lá đã chọn, lượt về 0, không bốc thêm được |
| AC-02 | **Given** ngày làm việc, người dùng dùng 2 phút buổi sáng và 3 phút buổi chiều. **When** tổng đạt 5 phút. **Then** ngày được ghi nhận hợp lệ |
| AC-03 | **Given** trứng đang ở 2/3, không có 🛡. **When** hết một ngày làm việc không đủ 5 phút. **Then** lúc 00:00 trứng Ung, tiến độ về 0, trứng thối +1 |
| AC-04 | **Given** trứng ở 2/3. **When** người dùng đạt 5 phút ngày thứ 3. **Then** màn nở chạy, ra 1 con theo bảng tỉ lệ, con đó thành avatar |
| AC-05 | **Given** trứng nở. **When** sự kiện hoàn tất. **Then** có đúng 1 tin công khai ghi rõ ai ấp được con gì |
| AC-06 | **Given** bộ sưu tập đã có 5 pet (có thể gồm pet đóng băng, pet Lv5, pet bỏ nhà). **When** bấm "Bắt đầu ấp". **Then** hệ thống chặn và giải thích |
| AC-07 | **Given** pet đã từng bỏ nhà và đang đói. **When** lỡ thêm 1 ngày làm việc. **Then** pet Tèo, vào Kỷ niệm, chỗ trong bộ sưu tập được trả |
| AC-08 | **Given** pet đang làm avatar tèo hoặc bỏ nhà. **When** người dùng còn pet ở nhà. **Then** avatar chuyển sang pet ở nhà mới nhất |
| AC-09 | **Given** pet Lv1 đã được ăn 2 ngày liên tiếp. **When** cho ăn ngày kế tiếp. **Then** pet lên Lv2, chuỗi về 0, avatar đổi hình, có tin công khai |
| AC-10 | **Given** người dùng có 🛡️, trứng đang ấp. **When** lỡ 1 ngày làm việc. **Then** trứng giữ nguyên tiến độ, 🛡️ bị tiêu thụ |
| AC-11 | **Given** 10.000 lần quay thử. **When** so với bảng tỉ lệ. **Then** sai lệch mỗi loài không quá ±1 điểm % |
| AC-12 | **Given** trứng đang ấp, pet khỏe. **When** qua thứ Bảy, Chủ Nhật hoặc ngày lễ không vào tool. **Then** trứng không ung, pet không đói, chuỗi đăng nhập không đứt |
| AC-13 | **Given** pet chưa từng bỏ nhà, đang đói. **When** lỡ ngày làm việc thứ 2 liên tiếp. **Then** pet Bỏ nhà đi, vẫn chiếm chỗ trong bộ sưu tập, chỉ chủ thấy thông báo |
| AC-14 | **Given** pet bỏ nhà. **When** trong 3 ngày làm việc kế tiếp có 2 ngày hợp lệ (không cần liên tiếp). **Then** pet về Khỏe, giữ nguyên level, mang dấu ⚠️ |
| AC-15 | **Given** pet bỏ nhà. **When** hết 3 ngày làm việc mới có 1 ngày hợp lệ. **Then** pet Tèo |
| AC-16 | **Given** pet bỏ nhà, giữa hạn có ngày lễ. **When** tính hạn 3 ngày. **Then** ngày lễ không bị tính |
| AC-17 | **Given** người dùng đăng nhập 2 ngày làm việc liên tiếp (không cần 5 phút). **When** đăng nhập ngày thứ 3. **Then** +1 lượt Tarot, chuỗi về 0 |
| AC-18 | **Given** người dùng đang giữ 1 lượt. **When** chuỗi lại đủ 3. **Then** vẫn chỉ có 1 lượt |
| AC-19 | **Given** người dùng có 🍀. **When** mở Lồng ấp hoặc màn nở. **Then** thấy dòng "🍀 đang giúp lần nở này may mắn hơn" nhưng không thấy con số. Lần nở dùng bảng rắn 30%, rồng 5% (tổng 100%, ghi trong log). Khi nở, 🍀 bị tiêu thụ |
| AC-20 | **Given** pet đang nuôi bị đói. **When** dùng 🍖. **Then** pet Khỏe ngay, chuỗi ngày ăn +1 (tính từ 0 vì chuỗi đã đứt), 🍖 bị tiêu thụ |
| AC-21 | **Given** lộc được bốc ngày D. **When** sang ngày D + 8. **Then** lộc hết hạn, không còn tác dụng |
| AC-22 | **Given** không ai mở tool 10 ngày (Tết). **When** có lượt tải trang đầu tiên. **Then** hệ thống chạy bù đủ từng ngày và kết quả giống như chạy từng ngày |
| AC-23 | **Given** người dùng A ẩn người B. **When** B nở trứng. **Then** A không thấy tin của B. Tin riêng của B không bao giờ hiện với A |
| AC-24 | **(v0.5)** **Given** người dùng có 1 lượt Tarot. **When** chọn chủ đề "Sự nghiệp" rồi chọn 1 lá. **Then** lời bói hiện đúng câu của lá đó cho chủ đề Sự nghiệp, kèm **hoặc** 1 lộc của lá đó **hoặc** 1 lời chúc (không bao giờ cả hai) |
| AC-25 | **(v0.5)** **Given** 400 lượt bốc của nhiều người. **When** đếm kết quả. **Then** khoảng 50% có lộc (40% đến 60%) |
| AC-26 | **(v0.5)** **Given** người dùng có pet ở nhà và bật "Dắt pet đi dạo". **When** mở bất kỳ trang TTM nào. **Then** pet đi dọc chân màn hình, pet đói thì ngồi yên và tự nói 1 lần trong ngày. Tắt tùy chọn thì pet biến mất |
| AC-27 | **(v0.5)** **Given** nhiều người có pet. **When** mở tab Sở thú. **Then** thấy pet đang ở nhà của mọi người kèm tên chủ, pet bỏ nhà hoặc đã tèo không có trên bãi cỏ |
| AC-28 | **(v0.6)** **Given** pet mới nở, được cho ăn mọi ngày làm việc. **When** đủ 3, 8, 15, 24 ngày làm việc liên tiếp (cuối tuần, lễ xen giữa không tính). **Then** pet lần lượt lên Lv2, Lv3, Lv4, Lv5, mỗi lần có tin công khai |
| AC-29 | **(v0.6)** **Given** pet Lv3 có chuỗi 6/7 ngày. **When** lỡ 1 ngày làm việc. **Then** pet đói, chuỗi về 0/7, vẫn là Lv3 |
| AC-30 | **(v0.6)** **Given** người dùng đang nuôi pet Lv2. **When** bấm "Bắt đầu ấp". **Then** hệ thống chặn, nhắc nuôi lên Lv3 rồi đóng băng. **Given** pet Lv3 khỏe. **When** bấm "Đóng băng" rồi "Bắt đầu ấp". **Then** pet chuyển Đóng băng và trứng mới bắt đầu ấp |
| AC-31 | **(v0.6)** **Given** pet đóng băng ở Lv3, chuỗi 2/7. **When** bỏ 1 tuần không vào tool. **Then** pet không đói, không bỏ nhà, không tèo, vẫn Lv3 chuỗi 2/7; không đi dạo nhưng vẫn làm avatar và có mặt ở Sở thú với dấu 🧊 |
| AC-32 | **(v0.6)** **Given** có pet đóng băng. **When** bấm "Rã băng" lúc đang nuôi pet khác hoặc đang ấp trứng. **Then** hệ thống chặn và giải thích. Khi không có pet đang nuôi và không ấp trứng thì rã băng được, pet giữ level và chuỗi |
| AC-33 | **(v0.6)** **Given** pet Lv5. **When** qua nhiều ngày lỡ liên tiếp. **Then** pet không đói, không bỏ nhà, không có nút "Cho ăn" và không chặn việc ấp trứng mới |
| AC-34 | **(v0.6)** **Given** pet lưu từ trước v0.6 theo số bữa. **When** người chơi mở Góc Pet. **Then** pet giữ level tương ứng số bữa, chuỗi ngày ăn bắt đầu từ 0 |
| AC-35 | **(v0.7)** **Given** người chơi chưa vào TTM trong mùa Noel. **When** vào TTM lần đầu từ 10/12 (kể cả cuối tuần). **Then** có 1 lượt quay tặng, chỉ một lần. **Given** vào TTM 2 ngày làm việc liên tiếp (cuối tuần xen giữa không đứt chuỗi). **When** vào ngày thứ 2. **Then** có thêm 1 lượt; đang giữ lượt thì vẫn chỉ 1 lượt. Vào trước 10/12 hoặc sau 25/12 thì không tính |
| AC-36 | **(v0.7)** **Given** 10.000 lần quay. **When** so với 32/32/32/4 (may mắn lần sau / khăn / mũ / xe). **Then** sai lệch mỗi kết quả không quá ±1,5 điểm %; gửi lại cùng một lượt không đổi kết quả; "may mắn lần sau" dùng hết lượt và không có gì để gắn. Tài khoản dunglq1 nhận xe tuần lộc ở lần quay thứ 2, người khác không bị ảnh hưởng |
| AC-37 | **(v0.7)** **Given** quay trúng món X và có bé đã có X, bé chưa có X. **When** chọn bé đã có. **Then** bị từ chối; chọn bé chưa có thì mặc được. **Given** bé nào cũng có X. **Then** món quà bị bỏ qua, lượt quay đã dùng |
| AC-38 | **(v0.7)** **Given** bé mặc đồ Noel và có lượt chưa quay. **When** hết ngày 25/12. **Then** đồ, lượt quay, quà chưa gắn biến mất và người chơi được báo; trước đó (24/12) vẫn còn |
| AC-39 | **(v0.7)** **Given** hổ của A và rồng của B. **When** A mời, B đồng ý. **Then** hai bé nắm tay đi dạo ở Sở thú. **Given** hổ và khỉ (cùng nhóm Dần-Thân-Tỵ-Hợi), hoặc cùng chủ, hoặc bé đóng băng. **Then** không ghép được. Một bé không ở hai lời mời/cặp cùng lúc; bên nào hủy thì cặp kết thúc và hai bé ghép lại với bé khác được |
| AC-40 | **(v0.7)** **Given** cặp đôi mà một bé có xe tuần lộc. **When** xem Sở thú. **Then** cả hai ngồi chung xe; bé kia không có món đó trong danh sách đồ của mình |
| AC-41 | **(v0.7)** **Given** cặp đôi đủ 30 ngày. **When** có người mở game. **Then** có đúng 1 pet con Lv1 ngủ đông, loài của một trong hai bố mẹ, về bộ sưu tập của một người (bốc thăm nếu cả hai còn chỗ; người còn chỗ nếu chỉ một bên; không sinh nếu cả hai đủ 5 pet), cả hai được báo riêng, mở lại không sinh thêm; sau 30 ngày nữa sinh tiếp. Bỏ lỡ nhiều tháng thì bù từng kỳ |
| AC-43 | **(v0.7)** **Given** người dùng đã đóng popup ra mắt. **When** đăng nhập lúc 05:59 ngày 10/12. **Then** không có popup Noel; từ 06:00 thì có. Đóng một lần thì không hiện lại ở ngày sau hay máy khác; từ 0h 26/12 không hiện nữa. Người chơi mới thấy popup ra mắt trước, đóng xong mới thấy popup Noel |
| AC-42 | **(v0.7)** **Given** trong chương trình Noel. **When** mở tab Sở thú. **Then** thấy cảnh Giáng Sinh có tuyết rơi, cây thông, dây đèn; ngoài chương trình thì giao diện thường. Bảng `game_pet_pairs` chưa được tạo thì game vẫn chạy bình thường, chỉ không có ghép đôi |

---

## 10. Rủi ro và biện pháp giảm thiểu

| Rủi ro | Mức độ | Biện pháp |
|---|---|---|
| **Rắn 40% bị hiểu thành "gán nhãn" đồng nghiệp** | Cao | Troll nhắm vào loài, không nhắm vào người. Nội dung do admin duyệt. Cho phép ẩn người, tắt loại tin, dùng ảnh gốc |
| Bất công với người nghỉ phép, công tác | Trung bình | Đã loại cuối tuần và lễ. Cơ chế bỏ nhà và 🛡️ giảm thiệt hại. Chế độ "nghỉ phép cá nhân" đưa sang Giai đoạn 2 |
| Gamification bị hiểu thành **giám sát thời gian** | Cao | Bảng số phút riêng, admin không xem được. Câu "Chỉ đếm số phút, không ghi nội dung" trên widget |
| Người dùng treo máy cho đủ 5 phút | Trung bình | BR-04 đến BR-07. Giai đoạn 2 có thể thêm điều kiện 1 hành động có ý nghĩa |
| Pet tèo gây cảm giác tiêu cực | Trung bình | Có 1 lần bỏ nhà để cứu, nhắc riêng khi đói, tự cho ăn, 🍖, Kỷ niệm thay vì xóa, giọng văn hài |
| Khối lượng đồ họa | Trung bình | MVP chỉ 3 level (51 hình). PO tự tạo bằng AI theo prompt chung để giữ đồng bộ phong cách |
| Không có cron, cắt ngày dựa vào lượt tải trang đầu ngày | Trung bình | BR-10: chạy bù và idempotent. Có test cho kỳ nghỉ 10 ngày |
| Rồng quá hiếm (3%, mỗi người tối đa 3 pet) | Thấp | 🍀 tăng lên 5%. Theo dõi dữ liệu, cân nhắc pity ở Giai đoạn 2 |

---

## 11. Câu hỏi mở và giả định (đã chốt)

### 11.1 Các câu hỏi của v0.1

| # | Câu hỏi | Kết luận |
|---|---|---|
| Q1 | Ngày lịch hay ngày làm việc? | ✅ **Ngày làm việc.** Không tính cuối tuần và lễ, ngày làm bù vẫn tính |
| Q2 | Thức ăn 1 phần chung hay mỗi pet 1 phần? | ✅ 1 phần cho mỗi pet ở nhà |
| Q3 | Đủ 3 pet thì làm gì? | ✅ Chặn ấp trứng mới. "Thả pet" đưa sang Giai đoạn 2 |
| Q4 | Thông báo cho toàn tổ chức hay theo đơn vị? | ✅ **Toàn bộ người dùng TTM** (TTM chưa có dữ liệu phòng ban rõ ràng) |
| Q5 | Tắt avatar pet, ẩn thông báo? | ✅ Có "Dùng ảnh gốc", tắt loại tin, ẩn người |
| Q6 | Mão là mèo hay thỏ? | ✅ Mèo |
| Q7 | Pet chết có hồi sinh? | ✅ Không hồi sinh. Thay bằng cơ chế **bỏ nhà một lần** và gọi về |
| Q8 | Số level? | ✅ **3 level** (0/7/20 bữa) cho MVP. 5 level ở Giai đoạn 2 |
| Q9 | Cơ chế pity cho rồng? | ✅ Chưa cần, dùng 🍀 |
| Q10 | Tarot cần 5 phút không? | ✅ Không. Tarot là phần thưởng cho **3 ngày làm việc đăng nhập liên tiếp** |
| Q11 | Ngày hợp lệ có cần hành động có ý nghĩa? | ✅ Chỉ cần 5 phút (MVP 10 phút, giảm còn 5 phút ngày 10/12/2026) |
| Q12 | Giữ Bùa hộ trứng? | ✅ Giữ, đổi tên thành 🛡️ Khiên trứng |
| Q13 | Bấm "Ấp hôm nay" hay tự ghi nhận? | ✅ Tự ghi nhận |

### 11.2 Giả định đã duyệt

| # | Giả định |
|---|---|
| A1 | Prototype là project riêng tại `d:\workspace2\pet-game-prototype`, cùng stack TTM (Next.js 16, Tailwind 4, TypeScript strict, `node --test`, icon Phosphor). Logic game viết thuần, tách riêng để sau chuyển vào TTM |
| A2 | Lượt Tarot chưa bốc được giữ lại, tối đa 1 lượt |
| A3 | Ngưỡng level: 0, 7, 20 bữa. Ba level ứng với Lv1, Lv3, Lv5 của file mẫu |
| A4 | Avatar chuyển pet theo AV-05 |
| A5 | Góc Pet dùng bảng màu vui của file mẫu. Widget header dùng màu IAS |

---

## 12. Lộ trình

| Giai đoạn | Nội dung |
|---|---|
| **Đợt 1 (REQ-20261201-01)** | Đếm phút (heartbeat), ngày hợp lệ theo lịch TTM. Ấp trứng, trứng thối, nở 12 con giáp × nhiều loại (tỉ lệ bí mật), màn nở. Pet 3 slot, 5 level, cho ăn, đói, bỏ nhà, gọi về, tèo, Kỷ niệm. Avatar pet ở user menu và bình luận Epic. Widget header, trang Góc Pet (thẻ Hôm nay, Cách chơi, tab Chuồng, tab Bảng tin). Lưu trong bộ nhớ ở local (`GAME_STORE=memory`), có bảng mô phỏng ngày cho dev |
| **Ra mắt (REQ-20261202-12)** | Popup giới thiệu Góc Pet với hình **Rồng Huyền thoại (Lv5)**: hiện **từ 10:43 ngày 02/12/2026** (giờ server, Việt Nam; ban đầu 00:01 03/12, PO đổi lúc 22:45 02/12 để nghiệm thu ngay), **mỗi người chỉ 1 lần** (đóng bằng nút nào cũng tính, lưu trên server nên đổi máy cũng không hiện lại). Nút "Vào Góc Pet ấp trứng ngay" và "Để sau". Bật game trên UAT (`GAME_PET_ENABLED=true`, `GAME_STORE=db`) |
| **Đợt 2 (REQ-20261202-10)** | Tarot: chọn chủ đề (4 chủ đề), 22 lá úp, lời bói theo chủ đề, 50% lộc / 50% lời chúc, lịch sử, bộ sưu tập, dùng 🍖 ở thẻ pet. Sở thú (bãi cỏ chung, đếm loài, mục tiêu "chưa có rồng"). Dắt pet đi dạo ở chân màn hình (bật/tắt ở tab Chuồng). Widget header hiện chuỗi 🔥 và "Có lượt bói". Dữ liệu lưu Postgres (`GAME_STORE=db`) |
| **MVP (kế hoạch gốc)** | Đếm phút (heartbeat), ngày làm việc và ngày hợp lệ. Ấp trứng, ung, trứng thối, nở 12 con giáp, màn nở. Pet 3 slot, 3 level, đói, bỏ nhà, gọi về, tèo, Kỷ niệm. Avatar pet. Tarot phần thưởng (22 lá, 3 lộc, bộ sưu tập). Feed công khai/riêng tư, Sở thú. Widget header |
| **Giai đoạn 2** | 5 level. Lá Foil (5%, nhân đôi lộc). Nhiệm vụ lá bài. Chuỗi 7 ngày. Bói đôi với đồng nghiệp. Thả emoji vào tin. Thả pet. Nghỉ phép cá nhân. Pity cho rồng |
| **Giai đoạn 3** | Tặng, đổi pet. Bảng xếp hạng tùy chọn. Sự kiện theo mùa (Tết, Trung thu) |

---

## 13. Tham số cấu hình mặc định

| Tham số | Giá trị |
|---|---|
| Số phút để thành ngày hợp lệ | 10 |
| Trần cộng dồn thời gian/ngày | 60 phút |
| Chu kỳ heartbeat | 30 giây |
| Cửa sổ "có thao tác" | 60 giây |
| Số ngày ấp để nở (`hatchDays`) | 3 ngày hợp lệ liên tiếp |
| Số pet tối đa trong bộ sưu tập (`maxPets`) / số pet đang nuôi cùng lúc | 5 / 1 |
| Level tối thiểu để đóng băng (`freezeMinLevel`) | 3 |
| Số ngày cho ăn liên tiếp để lên Lv2, 3, 4, 5 (`levelUpDays`) | 3, 5, 7, 9 |
| Số ngày lỡ liên tiếp để bỏ nhà / tèo | 2 |
| Hạn gọi pet về | 3 ngày làm việc |
| Số ngày hợp lệ cần để gọi về | 2 |
| Chuỗi đăng nhập để nhận lượt Tarot | 3 ngày làm việc |
| Số lượt Tarot tối đa | 1 |
| Tỉ lệ bốc bài ra lộc (còn lại là lời chúc) | 50% |
| Chủ đề bói | Tình cảm, Sự nghiệp, Tài lộc, Sức khỏe |
| Hạn dùng lộc | 7 ngày lịch |
| Số lộc tối đa mỗi loại | 1 |
| 🍀: giảm tỉ lệ rắn / tăng tỉ lệ rồng | 10 / 2 điểm % |
| Thời gian giữ tin | 90 ngày |

---

## Phụ lục A. Ghi chú triển khai vào TTM

Phần này ghi lại những gì đã khảo sát trong repo `ttm-tool-full-261110.1831-20261111-083636`, để chuyển prototype vào TTM sau này.

| Chủ đề | Hiện trạng TTM | Cách làm |
|---|---|---|
| Stack | Next.js ^16.3 App Router (middleware là `src/proxy.ts`), Tailwind 4, `pg` thuần, Phosphor icon, `node --test` | Chuyển nguyên thư mục `src/game/domain` của prototype sang `src/modules/game/domain` (thuần, không import `@/lib/db`, `pg`, `next`, theo luật lint module của TTM). Cung cấp `public.ts` cho module |
| Bảng dữ liệu | Chưa có | Tạo các bảng ở mục 8 bằng migration `YYYYMMDD_game_pet.sql` kèm `.down.sql`. Chạy trên **cả** DB local và Supabase, chạy `db:export-schema`, khai báo bảng trong `scripts/db-schema-catalog.json` |
| Lịch | Có `holidays`, `makeup_workdays`, `src/lib/working-days.ts` | Dùng lại, nạp lịch vào domain dưới dạng tham số |
| Đếm phút | `user_usage_daily_stats` chỉ đếm số lượt và admin xem được qua báo cáo người dùng | Bảng riêng `game_daily_activity`, **không** đưa vào báo cáo admin. API heartbeat `POST /api/game/heartbeat` theo mẫu `useMenuDotRefresh` (chỉ khi tab hiển thị) |
| Cắt ngày | Không có cron. Job hằng ngày chạy khi có lượt tải trang đầu ngày (`DailyCacheWarmer`, `daily_cache_runs`, `runDailyHousekeeping`) | Thêm bước `catchUpAllPlayers(today)` vào job hằng ngày. Ngoài ra mỗi khi người dùng gọi API game thì chạy `catchUp` cho riêng người đó (idempotent qua `last_closed_date`) |
| Avatar | Không có component chung. 2 chỗ: `UserMenu.tsx` (icon `Baby`) và `EpicMarkModal.tsx` (chữ viết tắt) | Tạo `components/ui/UserAvatar.tsx`, thay 2 chỗ trên. API `GET /api/game/avatars?ids=` trả về batch để tránh N+1 |
| Header | AppShell header dòng ~846-884, component chạy ngầm ở dòng ~836-840 | Gắn `PetHeaderWidget` trước `</header>`, gắn heartbeat cạnh `DailyCacheWarmer` |
| Thông báo | Chưa có notification center | Dùng bảng `game_feed` riêng, chấm đỏ theo mẫu `useMenuDotRefresh` |
| Quyền | Ma trận `permission_features` | Thêm feature key `game_pet` để bật/tắt theo vai trò |
| Quy trình repo | Cập nhật `version.json` và `daily_change_log.md` sau mỗi thay đổi | Tuân theo khi đưa vào repo |

---

## Phụ lục B. Bộ prompt tạo ảnh AI

**Cách ghép prompt:** `[PHONG CÁCH CHUNG]` + `[LOÀI]` + `[LEVEL]`. Mỗi loài tạo 3 ảnh (Lv1, Lv2, Lv3), cộng 1 biến thể "đói" cho mỗi level nếu muốn (thêm `[ĐÓI]`). Nên tạo **Lv2 trước**, chọn ảnh ưng ý rồi dùng làm ảnh tham chiếu (image reference / style reference) cho Lv1 và Lv3 của cùng loài để giữ nhất quán.

**Xuất file:** PNG hoặc WebP nền trong suốt, vuông, ảnh gốc ≥ 1024 px rồi thu nhỏ ra 256, 128, 64, 32 px. Đặt tên `{species}-{variant}-lv{n}.webp`, ví dụ `snake-homang-lv2.webp`, `pig-default-lv3.webp`. Prototype tự dùng ảnh khi đặt vào `pet-game-prototype/public/pets/`.

### B.1 Phong cách chung (dùng cho mọi ảnh)

> Cute chibi kawaii mascot sticker, a single [SPECIES] character, front-facing, sitting, full body centered, big round head, small body, huge round dark-purple eyes with two white sparkle highlights, soft pink blush ovals on cheeks, small happy smile, thick clean darker-tone outline, flat pastel colors with soft cel shading, rounded shapes, no sharp teeth, no fangs, not scary, friendly office mascot vibe, soft small oval shadow under the character, transparent background, no text, no frame, consistent style for a 12 zodiac pet set.

Prompt phủ định (nếu công cụ hỗ trợ): `realistic, 3d render, scary, fangs, venom, blood, sharp claws, text, watermark, background scenery, multiple characters`.

### B.2 Level

| Level | Đoạn thêm vào |
|---|---|
| Lv1 Sơ sinh | `baby version, very small and round, simple plain body, no accessories, extra large eyes` |
| Lv2 Công sở | `young adult version, slightly bigger, species signature details visible, wearing a small blue lanyard with a white employee ID card, round glasses, a tiny red necktie, cute office worker look` |
| Lv3 Huyền thoại | `legendary version, biggest and most detailed, same glasses, red necktie and ID card, glowing golden halo ring above head, warm golden aura behind, four small twinkling yellow stars around, majestic but still cute` |
| [ĐÓI] (tùy chọn) | `sad hungry expression, droopy teary eyes, slightly thinner, small empty bowl next to it` |

### B.3 Loài (17 loài)

| # | Tên file (`species-variant`) | Đoạn [SPECIES] | Ghi chú theo level |
|---|---|---|---|
| 1 | `snake-chuong` | `rattlesnake, sandy beige body #d9b57c with brown diamond pattern, cream belly, coiled in three round stacked loops, cute rattle tail tip` | Lv1 chưa có hoa văn và chuông |
| 2 | `snake-homang` | `cobra, olive green body #a9a05a, wide rounded hood behind the head, pale yellow belly, coiled in three round loops` | Lv1 chưa bạnh cổ |
| 3 | `snake-capnong` | `banded krait, bold yellow #ffd43b and black thick stripes, coiled in three round loops` | Lv1 màu vàng trơn |
| 4 | `snake-capnia` | `many-banded krait, white #f4f1fa and black stripes, coiled in three round loops, calm sleepy smile` | Lv1 màu trắng trơn |
| 5 | `snake-rao` | `rat snake, light brown #c9a05a slim body, speed lines behind it, coiled in three round loops` | |
| 6 | `snake-luc` | `pit viper, bright mint green #6fdc7a body with a red tail tip, coiled in three round loops` | Lv1 chưa có đuôi đỏ |
| 7 | `pig-default` | `pink piglet #ffb7cb, round snout with two nostrils, floppy triangle ears, curly tail` | Lv2 và Lv3 thêm nơ đỏ trên tai |
| 8 | `dragon-default` | `Vietnamese style baby dragon, coral red #ff7b6b body, golden belly, small golden horns, golden head crest` | Lv1 chỉ có mầm sừng. Lv2 có râu rồng ngắn và vây má. Lv3 có râu dài, sừng vàng lớn và cầm ngọc rồng phát sáng |
| 9 | `rat-default` | `little grey mouse #b9b4cf, big round pink ears, long thin pink tail, tiny whiskers` | Lv3 ôm một hạt hướng dương vàng |
| 10 | `ox-default` | `chubby water buffalo calf, slate grey-blue #8c9bb5, curved light horns, small pink nose, no nose ring` | |
| 11 | `tiger-default` | `tiger cub, orange #ffa94d with dark stripes, white muzzle, round ears, "王" style stripes on forehead` | |
| 12 | `cat-default` | `Vietnamese cat (Mão), cream white #fff1d6 with orange patches, pointy ears, long tail` | Không dùng thỏ |
| 13 | `horse-default` | `pony, chestnut brown #c98a5a, fluffy dark mane and tail, small hooves` | |
| 14 | `goat-default` | `baby goat, white #f1efe8, small curled horns, little beard, floppy ears` | |
| 15 | `monkey-default` | `little monkey, warm brown #b0794e, peach face and big round ears, curly tail` | Lv3 cầm một quả chuối |
| 16 | `rooster-default` | `chick rooster, yellow #ffd84d body, red comb and wattle, orange beak, small wings` | Lv1 là gà con trơn chưa có mào |
| 17 | `dog-default` | `shiba puppy, orange-tan #e8a25a with cream chest and muzzle, perky triangle ears, curled tail` | |

**Ví dụ prompt hoàn chỉnh (Rắn hổ mang, Lv2):**

> Cute chibi kawaii mascot sticker, a single cobra, olive green body #a9a05a, wide rounded hood behind the head, pale yellow belly, coiled in three round loops character, front-facing, ... (phong cách chung) ..., young adult version, slightly bigger, species signature details visible, wearing a small blue lanyard with a white employee ID card, round glasses, a tiny red necktie, cute office worker look.
