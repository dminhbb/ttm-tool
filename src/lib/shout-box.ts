/**
 * "Shout box" (owner 2026-12-11, REQ-20261211-01) — the anti-spam rules shared by the floating chat box
 * (ShoutBox.tsx) and the API (/api/shout-box). Pure, no database import.
 *
 * Content rules:
 *   - at most 100 characters, 1..100 after trim (SHOUT_BOX_MAX_LENGTH);
 *   - control characters (C0 range and DEL, e.g. NUL, \n, \t) are stripped by the box as typed/pasted
 *     (sanitizeShoutBoxContent) and refused by the API (isValidShoutBoxContent → 400);
 *   - Vietnamese diacritics and emoji are ALLOWED (deliberately unlike sanitizeEpicSearchInput, which only keeps
 *     A–Z0–9-). XSS is handled by rendering `content` through React JSX (escaped) — never dangerouslySetInnerHTML.
 *
 * Anti-spam (the server is the source of truth; the client only mirrors it for UX):
 *   - cooldown: two messages at least 5 s apart (SHOUT_BOX_COOLDOWN_MS) — while waiting, the Send button is
 *     disabled, and Enter is ignored;
 *   - rate limit: at most 3 messages per rolling 60 s window (SHOUT_BOX_RATE_PER_MINUTE).
 */

export const SHOUT_BOX_MAX_LENGTH = 100;
/** Two messages must be at least this far apart (server-enforced). */
export const SHOUT_BOX_COOLDOWN_MS = 5_000;
/** At most this many messages per rolling minute (server-enforced). */
export const SHOUT_BOX_RATE_PER_MINUTE = 3;
/** How old a message can be before housekeeping deletes it (see housekeeping-service.ts). */
export const SHOUT_BOX_RETENTION_DAYS = 30;
/** Client polling interval while the box is open. */
export const SHOUT_BOX_POLL_MS = 4000;
/** Newest messages returned by GET /api/shout-box. */
export const SHOUT_BOX_LIST_LIMIT = 50;

/** C0 control characters (U+0000–U+001F) and DEL (U+007F) — never useful in a chat line. */
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/g;

/** Strips control characters, trims, and caps at SHOUT_BOX_MAX_LENGTH. Keeps Vietnamese and emoji. */
export function sanitizeShoutBoxContent(raw: string): string {
  return raw.replace(CONTROL_CHARS, '').trim().slice(0, SHOUT_BOX_MAX_LENGTH);
}

/** A content the API accepts: 1..100 characters after sanitize, not only whitespace/control. */
export function isValidShoutBoxContent(value: string): boolean {
  const length = value.length;
  return length >= 1 && length <= SHOUT_BOX_MAX_LENGTH && /\S/.test(value);
}

/** Milliseconds still left of the 5 s cooldown, or 0 when the message may be sent now. */
export function cooldownRemainingMs(lastSentAtEpochMs: number, nowEpochMs: number): number {
  const remaining = SHOUT_BOX_COOLDOWN_MS - (nowEpochMs - lastSentAtEpochMs);
  return remaining > 0 ? remaining : 0;
}

/** Whether `countInWindow` messages in the rolling minute already hit the per-minute cap. */
export function rateLimitExceeded(countInWindow: number): boolean {
  return countInWindow >= SHOUT_BOX_RATE_PER_MINUTE;
}

/** Start (epoch ms) of the rolling 60 s window that `now` falls into. */
export function buildRateWindowStart(nowEpochMs: number): number {
  return nowEpochMs - 60_000;
}

// --- QLDALÔ tagging / recall (REQ-20261211-02) ---

/** Recall window: a user may recall their own message for 24 h from created_at. */
export const SHOUT_BOX_RECALL_WINDOW_MS = 24 * 60 * 60 * 1000;
/** The content a recalled message is rewritten to (kept so SUPERADMIN can still soft-delete after). */
export const SHOUT_BOX_RECALL_TEXT = '~~Đã thu hồi~~';
/** A username = the local part of an @mbbank.com.vn email (lowercase), 1..100 chars. */
const USERNAME_PATTERN = /^[a-z0-9._-]{1,100}$/;
/**
 * Every `@username` token in a message. A mention is `@` NOT immediately preceded by a username character
 * (so `abc@mbbank.com.vn` — the `@` follows `c` — is an email and is NOT a mention, while `nhờ @minhnd7` and a
 * leading `@minhnd7` are). Rebuilt on each call (lastIndex resets because the literal is fresh) so it is safe
 * to reuse.
 */
const MENTION_RE = /(?<![a-z0-9_.-])@([a-z0-9._-]{1,100})/gi;

/**
 * The distinct usernames mentioned in `raw` via `@username`, lowercased, in first-appearance order. Empty
 * when there is no mention. The server stores this into `mentions` and flags the tagged users; the client
 * uses it to underline the `@username` spans.
 */
export function extractMentions(raw: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const match of raw.matchAll(MENTION_RE)) {
    const username = match[1].toLowerCase();
    if (!USERNAME_PATTERN.test(username)) continue;
    if (seen.has(username)) continue;
    seen.add(username);
    result.push(username);
  }
  return result;
}

/** Whether a message sent at `createdAtMs` is past its 24 h recall window, relative to `nowMs`. */
export function recallExpired(createdAtMs: number, nowMs: number): boolean {
  return nowMs - createdAtMs > SHOUT_BOX_RECALL_WINDOW_MS;
}
