-- Reverse 20261204: đưa lại CT-Lv12 cho các dòng legacy (3 cụm) mà migration up đã đổi sang SP-Lv12 / SP-Lv34.
-- Lưu ý: dòng 2 cụm đã được 20261203 backfill cũng bị đổi lại (không phân biệt được) — chạy lại 20261203 nếu cần.
-- SỬA LẠI 2026-11-30 (REQ-20261130-01): bỏ `lower()` SQL (lỗi locale C/POSIX), dùng regexp_replace bỏ dấu + lower ASCII.
WITH stripped AS (
  SELECT id,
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
  WHERE epic_complexity_type IN ('SP-Lv12', 'SP-Lv34')
)
UPDATE issues
SET epic_complexity_type = 'CT-Lv12'
WHERE epic_complexity_type IN ('SP-Lv12', 'SP-Lv34')
  AND id IN (SELECT id FROM stripped WHERE type_n IN ('san pham/dich vu/quy trinh moi', 'san pham moi', 'phat trien moi'));
