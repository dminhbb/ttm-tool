-- Phân loại Epic: backfill lại issues.epic_complexity_type cho các dòng mà migration 20261205 tính lệch
-- vì dùng `lower()` SQL — hàm này chỉ lower đúng ASCII khi lc_ctype của DB là C / POSIX, nên chữ hoa CÓ DẤU
-- tiếng Việt (vd "SẢN PHẨM", "CẢI TIẾN") không được chuyển thành chữ thường → map sai mã Loại Epic.
--
-- SỬA LẠI 2026-11-30 (REQ-20261130-01): bản trước dùng `translate()` mapping thủ công chữ hoa có dấu → thường,
-- NHƯNG `translate()` của PostgreSQL chỉ tác động lên ký tự 1-byte (ASCII) nên KHÔNG hạ được chữ hoa có dấu
-- multi-byte tiếng Việt ("Sản", "Hệ", "Tính", "Quy", "Dịch", "Giải") → các request_type đó rơi vào ELSE 'CT'
-- và ghi đè dữ liệu ĐÚNG bằng CT-Lv34/CT-Lv12. Nay thay bằng `regexp_replace` bỏ dấu tiếng Việt (hoạt động đúng
-- với multi-byte) rồi `lower()` ASCII — luôn khớp code `toLocaleLowerCase('vi-VN')`, không phụ thuộc locale.
--
-- Chỉ cập nhật dòng có epic_complexity_type (dòng Epic) và dòng đang khác kết quả (idempotent, chạy lại an toàn).
WITH base AS (
  SELECT id,
    normalize(coalesce(request_type, ''), NFC) AS rt,
    normalize(coalesce(requirement_level, ''), NFC) AS rl
  FROM issues
  WHERE epic_complexity_type IS NOT NULL
),
stripped AS (
  SELECT id,
    lower(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(
      rt,
      '[áàảãạăắằẳẵặâấầẩẫậÁÀẢÃẠĂẮẰẲẴẶÂẤẦẨẪẬ]', 'a', 'g'),
      '[éèẻẽẹêếềểễệÉÈẺẼẸÊẾỀỂỄỆ]', 'e', 'g'),
      '[íìỉĩịÍÌỈĨỊ]', 'i', 'g'),
      '[óòỏõọôốồổỗộơờớởỡợÓÒỎÕỌÔỐỒỔỖỘƠỜỚỞỠỢ]', 'o', 'g'),
      '[úùủũụưừứửữựÚÙỦŨỤƯỪỨỬỮỰ]', 'u', 'g'),
      '[ýỳỷỹỵÝỲỶỸỴ]', 'y', 'g'),
      '[đĐ]', 'd', 'g')
    ) AS rt_stripped,
    lower(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(
      rl,
      '[áàảãạăắằẳẵặâấầẩẫậÁÀẢÃẠĂẮẰẲẴẶÂẤẦẨẪẬ]', 'a', 'g'),
      '[éèẻẽẹêếềểễệÉÈẺẼẸÊẾỀỂỄỆ]', 'e', 'g'),
      '[íìỉĩịÍÌỈĨỊ]', 'i', 'g'),
      '[óòỏõọôốồổỗộơờớởỡợÓÒỎÕỌÔỐỒỔỖỘƠỜỚỞỠỢ]', 'o', 'g'),
      '[úùủũụưừứửữựÚÙỦŨỤƯỪỨỬỮỰ]', 'u', 'g'),
      '[ýỳỷỹỵÝỲỶỸỴ]', 'y', 'g'),
      '[đĐ]', 'd', 'g')
    ) AS rl_stripped
  FROM base
),
normalized AS (
  SELECT id,
    btrim(regexp_replace(rt_stripped, '\s+', ' ', 'g')) AS type_n,
    btrim(regexp_replace(rl_stripped, '\s+', ' ', 'g')) AS level_n
  FROM stripped
),
computed AS (
  SELECT id,
    (CASE type_n
       WHEN 'cai tien' THEN 'CT'
       WHEN 'tinh nang moi' THEN 'TNM'
       WHEN 'san pham' THEN 'SP'
       WHEN 'he thong moi' THEN 'HTM'
       WHEN 'quy trinh' THEN 'QT'
       WHEN 'dich vu' THEN 'DV'
       WHEN 'giai phap nen tang' THEN 'GPNT'
       WHEN 'san pham/dich vu/quy trinh moi' THEN 'SP'
       WHEN 'san pham moi' THEN 'SP'
       WHEN 'phat trien moi' THEN 'SP'
       ELSE 'CT'
     END) || '-' || (CASE WHEN level_n IN ('3', '4') THEN 'Lv34' ELSE 'Lv12' END) AS complexity
  FROM normalized
)
UPDATE issues AS i
SET epic_complexity_type = c.complexity
FROM computed AS c
WHERE i.id = c.id
  AND i.epic_complexity_type IS DISTINCT FROM c.complexity;
