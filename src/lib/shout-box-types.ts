/** Contract types cho "Shout box" (REQ-20261211-01) — kênh chat chung của mọi user.
 * File này không import DB/logic server để component client (ShoutBox.tsx) và API/service cùng dùng an toàn.
 */

/** Một tin nhắn trong QLDALÔ. `user_name` là snapshot users.full_name lúc gửi; `username` là snapshot
 * username (local-part email, lowercase) dùng để hiển thị `{username}:{content}`. */
export interface ShoutBoxMessage {
  id: number;
  user_name: string;
  username: string;
  content: string;
  /** Các username được @tag trong tin (lowercase, thứ tự xuất hiện) — để gạch dưới span. */
  mentions: string[];
  /** ISO datetime lúc thu hồi, null khi chưa thu hồi. Khi thu hồi content = '~~Đã thu hồi~~'. */
  recalled_at: string | null;
  /** ISO datetime (server) của tin. */
  created_at: string;
}

/** Body của POST /api/shout-box. */
export interface ShoutBoxSendInput {
  content: string;
}

/** Đáp án POST khi bị chặn bởi cooldown (10s) — client dùng `retryAfterMs` để đếm ngược "Wait..". */
export interface ShoutBoxCooldownResponse {
  error: string;
  code: 'COOLDOWN';
  retryAfterMs: number;
}

/** Đáp án POST khi bị chặn bởi rate limit (3 tin/phút). */
export interface ShoutBoxRateLimitResponse {
  error: string;
  code: 'RATE_LIMIT';
}
