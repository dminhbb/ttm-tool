-- "Shout box" (REQ-20261211-01): kênh chat chung của mọi user. NEW table only, no existing table is altered.
--
-- shout_box_messages  one row per chat message. "Mọi user đăng nhập" gửi được; SUPERADMIN/ADMIN xoá tin xấu
--                     bằng xoá mềm (is_deleted, deleted_at, deleted_by) — giữ row để dễ trace, giống epic_comments.
--                     content giới hạn 100 ký tự ngay ở cấp DB (CHECK char_length BETWEEN 1 AND 100) như lớp
--                     phòng thủ cuối ngoài validate ở service/API.
--                     user_name là snapshot lúc gửi (users.full_name), không join lại khi hiển thị.
--                     Retention 30 ngày: housekeeping xoá created_at cũ, index (created_at) phục vụ cả feed lẫn purge.
--                     Index (user_id, created_at) phục vụ rate limit 3/phút + cooldown 10s (server query).
-- Run it with the application owner role; on Supabase the default privileges migration (20261209) keeps anon and
-- authenticated away from the new table.
CREATE TABLE IF NOT EXISTS shout_box_messages (
  id          BIGSERIAL PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE DEFERRABLE INITIALLY IMMEDIATE,
  user_name   TEXT NOT NULL,
  content     VARCHAR(100) NOT NULL CHECK (char_length(content) BETWEEN 1 AND 100),
  is_deleted  BOOLEAN NOT NULL DEFAULT false,
  deleted_at  TIMESTAMPTZ,
  deleted_by  INTEGER REFERENCES users(id) DEFERRABLE INITIALLY IMMEDIATE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_shout_box_messages_created_at ON shout_box_messages (created_at);
CREATE INDEX IF NOT EXISTS idx_shout_box_messages_user_created ON shout_box_messages (user_id, created_at);
