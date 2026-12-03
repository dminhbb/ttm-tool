-- 20261204_backfill_sanpham_moi_complexity
-- Bổ sung cho 20261203: migration đó chỉ backfill 2 cụm legacy ('Sản phẩm/dịch vụ/quy trình mới', 'Phát triển mới')
-- và so khớp chính xác chữ. `computeEpicComplexity` (epic-complexity.ts) map cả 'Sản phẩm mới' → Sản phẩm (SP) và
-- chuẩn hoá NFC + lower + trim + gom khoảng trắng; migration 20261201 lại đẩy mọi cụm legacy vào ELSE 'CT-Lv12'.
-- Ở đây chuẩn hoá cùng cách (normalize NFC, lower, gom khoảng trắng, trim) cho CẢ 3 cụm legacy, chỉ chạm dòng
-- đang bị gán sai 'CT-Lv12'. Level NULL / 'Chưa xác định' giữ nguyên (R5 sẽ đánh dấu). Chạy lại được nhiều lần.
--
-- SỬA LẠI 2026-11-30 (REQ-20261130-01): bản trước dùng `lower()` SQL — không hạ được chữ hoa có dấu ở locale
-- C/POSIX. Nay thay bằng `regexp_replace` bỏ dấu + lower ASCII, đúng trên mọi locale.
--
-- LƯU Ý (quyết định 26/11/2026, migration 20261205 chạy SAU): các dòng level NULL / 'Chưa xác định' của
-- legacy sau đó được chuyển sang `SP-Lv12` = "Phân loại sai Epic" (R6 loại khỏi chấm Đạt/Fail) — R5 không còn
-- đánh dấu thiếu level cho nhóm này; giá trị cuối do 20261205/20261206 quyết định.
WITH stripped AS (
  SELECT id, requirement_level,
    btrim(regexp_replace(
      lower(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(
        normalize(request_type, NFC),
        '[áàảãạăắằẳẵặâấầẩẫậÁÀẢÃẠĂẮẰẲẴẶÂẤẦẨẪẬ]', 'a', 'g'),
        '[éèẻẽẹêếềểễệÉÈẺẼẸÊẾỀỂỄỆ]', 'e', 'g'),
        '[íìỉĩịÍÌỈĨỊ]', 'i', 'g'),
        '[óòỏõọôốồổỗộơờớởỡợÓÒỎÕỌÔỐỒỔỖỘƠỜỚỞỠỢ]', 'o', 'g'),
        '[úùủũụưừứửữựÚÙỦŨỤƯỪỨỬỮỰ]', 'u', 'g'),
        '[ýỳỷỹỵÝỲỶỸỴ]', 'y', 'g'),
        '[đĐ]', 'd', 'g')
      ),
      '\s+', ' ', 'g'
    )) AS type_n
  FROM issues
  WHERE epic_complexity_type = 'CT-Lv12'
    AND btrim(requirement_level) IN ('1', '2', '3', '4')
)
UPDATE issues
SET epic_complexity_type = CASE WHEN btrim(requirement_level) IN ('1', '2') THEN 'SP-Lv12' ELSE 'SP-Lv34' END
WHERE epic_complexity_type = 'CT-Lv12'
  AND btrim(requirement_level) IN ('1', '2', '3', '4')
  AND id IN (SELECT id FROM stripped WHERE type_n IN ('san pham/dich vu/quy trinh moi', 'san pham moi', 'phat trien moi'));
