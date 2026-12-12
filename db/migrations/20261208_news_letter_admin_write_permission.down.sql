-- Revert 20261208_news_letter_admin_write_permission.sql: ADMIN chỉ còn Xem.
UPDATE role_feature_permissions SET can_add = FALSE, can_edit = FALSE, can_delete = FALSE WHERE feature_key = 'news_letter' AND role = 'ADMIN';
