-- "Bản tin": ADMIN được gửi / sửa / xóa bài viết (REQ-20261208).
-- Quyền ghi thực tế được ép bởi code (canWriteNewsLetter/requireWriter + requireUser), nhưng cập nhật ma trận
-- để màn hình "Ma trận phân quyền" (/admin/permissions) phản ánh đúng hành vi.
UPDATE role_feature_permissions SET can_add = TRUE, can_edit = TRUE, can_delete = TRUE WHERE feature_key = 'news_letter' AND role = 'ADMIN';
