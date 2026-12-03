-- Không khôi phục: migration này chỉ đưa epic_complexity_type về đúng kết quả của code
-- (computeEpicComplexity, lower theo toLocaleLowerCase('vi-VN')) — giá trị cũ có thể là chỗ lệch
-- (chữ hoa có dấu không được lower bởi `lower()` SQL) cần sửa, và lần import kế tiếp cũng tính lại bằng code.
-- Để trống có chủ đích (giống 20261205).
SELECT 1;
