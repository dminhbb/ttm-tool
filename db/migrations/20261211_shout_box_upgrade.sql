-- "QLDALÔ" — nâng cấp Shout box (REQ-20261211-02). ALTER existing table (created by REQ-20261211-01)
-- 20261211_shout_box_messages + NEW mention-flags table. No other table is altered.
--
-- shout_box_messages:
--   + username   TEXT   — snapshot của username (local-part email, lowercase) lúc gửi, để hiển thị
--                         "{username}:{content}" inline. REQ-01 đã lưu user_name = full_name; giữ cả 2.
--   + mentions   TEXT[] — danh sách username được @tag trong tin (đã chuẩn hoá lowercase phía server),
--                         phục vụ highlight gạch dưới + sinh mention_flag cho user được tag.
--   + recalled_at TIMESTAMPTZ — null = chưa thu hồi. User thu hồi tin của mình trong 24h: content → '~~Đã thu hồi~~',
--                         recalled_at = now(). SUPERADMIN/ADMIN vẫn xoá vĩnh viễn (is_deleted) sau thu hồi.
--
-- shout_box_mention_flags  — NEW. Một row = "tin message_id là lần @tag gần nhất mà user user_id chưa xem".
--                         User được tag mở popup → auto-open + scroll tới tin đó → row bị xoá (clear flag).
--                         PK (user_id, message_id) nên mỗi user chỉ 1 flag cho tin tag cuối. FK ON DELETE CASCADE
--                         để khi xoá tin (retention/soft-delete) thì flag dọn theo.
-- Run it with the application owner role; on Supabase the default privileges migration (20261209) keeps anon and
-- authenticated away from the new table and off the altered one.
ALTER TABLE shout_box_messages
  ADD COLUMN IF NOT EXISTS username     TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS mentions     TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS recalled_at  TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS shout_box_mention_flags (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE DEFERRABLE INITIALLY IMMEDIATE,
  message_id BIGINT  NOT NULL REFERENCES shout_box_messages(id) ON DELETE CASCADE DEFERRABLE INITIALLY IMMEDIATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, message_id)
);
CREATE INDEX IF NOT EXISTS idx_shout_box_mention_flags_user_created ON shout_box_mention_flags (user_id, created_at);
