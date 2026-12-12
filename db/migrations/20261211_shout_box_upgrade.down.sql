-- Rollback nâng cấp "QLDALÔ" (REQ-20261211-02): bỏ mention-flags và 3 cột mới trên shout_box_messages.
DROP TABLE IF EXISTS shout_box_mention_flags;
ALTER TABLE shout_box_messages
  DROP COLUMN IF EXISTS username,
  DROP COLUMN IF EXISTS mentions,
  DROP COLUMN IF EXISTS recalled_at;
