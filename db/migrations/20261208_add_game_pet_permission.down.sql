-- Down Migration: Remove 'game_pet' from permission matrix
DELETE FROM role_feature_permissions WHERE feature_key = 'game_pet';
DELETE FROM permission_features WHERE feature_key = 'game_pet';
