-- Migration: Add 'game_pet' (màn hình "Góc Pet", /goc-pet trong module Game Center) to the permission matrix.
-- View-only screen, open to every role by default (REQ-20261203-04). The env switch GAME_PET_ENABLED still
-- gates the game independently (kill-switch); this row makes the matrix control access on top of it.
INSERT INTO permission_features (feature_key, feature_name, category, display_order)
VALUES ('game_pet', 'Góc Pet', 'VIEW_ONLY', 108)
ON CONFLICT (feature_key) DO UPDATE
SET feature_name = EXCLUDED.feature_name, category = EXCLUDED.category, display_order = EXCLUDED.display_order;

INSERT INTO role_feature_permissions (feature_key, role, can_view, can_add, can_edit, can_delete) VALUES
    ('game_pet', 'SUPERADMIN', TRUE, TRUE, TRUE, TRUE),
    ('game_pet', 'ADMIN', TRUE, FALSE, FALSE, FALSE),
    ('game_pet', 'SUPERVISOR', TRUE, FALSE, FALSE, FALSE),
    ('game_pet', 'USER', TRUE, FALSE, FALSE, FALSE)
ON CONFLICT (feature_key, role) DO NOTHING;
