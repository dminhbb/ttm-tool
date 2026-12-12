import 'server-only';
import pool from '@/lib/db';
import { SHOUT_BOX_LIST_LIMIT, SHOUT_BOX_RECALL_TEXT } from '@/lib/shout-box';
import type { ShoutBoxMessage } from '@/lib/shout-box-types';

/**
 * "QLDALÔ" — DB access for the shared chat (table shout_box_messages, migrations 20261211_shout_box_messages +
 * 20261211_shout_box_upgrade; mention-flags table shout_box_mention_flags). Every query binds parameters (no SQL
 * splicing). Reads are for any signed-in user; writes go through the API which also enforces cooldown / rate-limit
 * server-side. Recall (24 h) and mentions (mention_flag) are REQ-20261211-02.
 */

interface ShoutBoxRow {
  id: string;
  user_name: string;
  username: string;
  content: string;
  mentions: string[] | null;
  recalled_at: string | null;
  created_at: string;
}

function toMessage(row: ShoutBoxRow): ShoutBoxMessage {
  return {
    id: Number(row.id),
    user_name: row.user_name,
    username: row.username,
    content: row.content,
    mentions: Array.isArray(row.mentions) ? row.mentions : [],
    recalled_at: row.recalled_at,
    created_at: row.created_at,
  };
}

/**
 * The newest `limit` non-deleted messages, returned oldest → newest (so the newest message sits at the bottom of the
 * feed). The inner query takes the NEWEST rows (DESC + LIMIT), the outer one only re-orders them: a plain
 * `ORDER BY created_at ASC LIMIT n` would return the OLDEST n and freeze the feed once the table passes n rows.
 * The sort columns are table-qualified because the select list aliases `id` / `created_at` as text, and a bare
 * ORDER BY name would then sort by the text alias instead of the real column.
 */
export async function listShoutBoxMessages(limit = SHOUT_BOX_LIST_LIMIT): Promise<ShoutBoxMessage[]> {
  const result = await pool.query<ShoutBoxRow>(
    `SELECT id, user_name, username, content, mentions, recalled_at, created_at
       FROM (
         SELECT id::text AS id, user_name, username, content, mentions, recalled_at::text AS recalled_at,
                created_at::text AS created_at, created_at AS sort_at, id AS sort_id
           FROM shout_box_messages
          WHERE is_deleted = false
          ORDER BY shout_box_messages.created_at DESC, shout_box_messages.id DESC
          LIMIT $1
       ) newest
      ORDER BY sort_at ASC, sort_id ASC`,
    [limit],
  );
  return result.rows.map(toMessage);
}

/** Insert a new message. `fullName` is snapshotted into user_name (like epic_comments); `username` is the
 * lowercase local-part of the sender's email (display prefix); `mentions` are the tagged usernames. Returns the
 * new row's id (so the caller can set mention flags for the tagged users). */
export async function createShoutBoxMessage(
  userId: number,
  username: string,
  fullName: string,
  content: string,
  mentions: string[],
): Promise<number> {
  const result = await pool.query<{ id: string }>(
    `INSERT INTO shout_box_messages (user_id, user_name, username, content, mentions)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id::text AS id`,
    [userId, fullName, username, content, mentions],
  );
  return Number(result.rows[0].id);
}

/**
 * Recall a message the caller owns, within 24 h of its creation (REQ-20261211-02): content → '~~Đã thu hồi~~',
 * recalled_at = now(). Refused (false) when the message is not the caller's, already recalled, soft-deleted, or
 * past the recall window. SUPERADMIN/ADMIN's permanent soft-delete is separate (softDeleteShoutBoxMessage).
 */
export async function recallShoutBoxMessage(id: number, actorUserId: number): Promise<boolean> {
  const result = await pool.query(
    `UPDATE shout_box_messages
        SET content = $3, recalled_at = now()
      WHERE id = $1 AND user_id = $2 AND is_deleted = false AND recalled_at IS NULL
        AND created_at >= now() - interval '24 hours'`,
    [id, actorUserId, SHOUT_BOX_RECALL_TEXT],
  );
  return (result.rowCount ?? 0) > 0;
}

/**
 * Flag the newest mention for every tagged username that is an active user. Each user keeps AT MOST ONE flag — the
 * newest message that tagged them and that they have not seen yet: in one statement the user's older flags are removed
 * and the flag of `messageId` is inserted. A user who already holds a flag of a NEWER message (two messages saved
 * concurrently, the older one finishing last) keeps it — the older message never replaces a newer flag. Called after
 * insert, with the new message id.
 */
export async function setMentionFlags(mentions: string[], messageId: number): Promise<void> {
  if (mentions.length === 0) return;
  await pool.query(
    `WITH targets AS (
       SELECT u.id
         FROM users u
        WHERE u.is_active = TRUE
          AND SPLIT_PART(LOWER(u.email), '@', 1) = ANY($2)
     ), cleared AS (
       DELETE FROM shout_box_mention_flags
        WHERE user_id IN (SELECT id FROM targets) AND message_id < $1
     )
     INSERT INTO shout_box_mention_flags (user_id, message_id)
     SELECT t.id, $1
       FROM targets t
      WHERE NOT EXISTS (
        SELECT 1 FROM shout_box_mention_flags f WHERE f.user_id = t.id AND f.message_id > $1
      )
     ON CONFLICT (user_id, message_id) DO NOTHING`,
    [messageId, mentions],
  );
}

/** The id of the newest message that @tagged `userId` and that they have not yet seen, or null. */
export async function listPendingMentionFlagForUser(userId: number): Promise<number | null> {
  const result = await pool.query<{ message_id: string }>(
    `SELECT mf.message_id::text AS message_id
       FROM shout_box_mention_flags mf
       JOIN shout_box_messages m ON m.id = mf.message_id AND m.is_deleted = false
      WHERE mf.user_id = $1
      ORDER BY mf.message_id DESC
      LIMIT 1`,
    [userId],
  );
  const row = result.rows[0];
  return row ? Number(row.message_id) : null;
}

/**
 * Clear a user's mention flag once they have seen the tagged message. Removes the flag of `messageId` AND any older
 * flag of the same user (rows left by the earlier one-flag-per-message behaviour), so nothing re-opens the popup later.
 */
export async function clearMentionFlag(userId: number, messageId: number): Promise<void> {
  await pool.query(
    'DELETE FROM shout_box_mention_flags WHERE user_id = $1 AND message_id <= $2',
    [userId, messageId],
  );
}

/** Active usernames whose lowercase local-part starts with `query` (for the @-suggestion popup). */
export async function searchUsernames(query: string, limit = 10): Promise<string[]> {
  const result = await pool.query<{ username: string }>(
    `SELECT SPLIT_PART(LOWER(email), '@', 1) AS username
       FROM users
      WHERE is_active = TRUE
        AND SPLIT_PART(LOWER(email), '@', 1) ILIKE $1
      ORDER BY SPLIT_PART(LOWER(email), '@', 1)
      LIMIT $2`,
    [`${query.toLowerCase()}%`, limit],
  );
  return result.rows.map((row) => row.username);
}

/** Number of the user's messages in the rolling minute [windowStartMs, now] — for the 3-per-minute rate limit. */
export async function countRecentForUser(userId: number, windowStartEpochMs: number): Promise<number> {
  const result = await pool.query<{ count: string }>(
    `SELECT count(*)::text AS count
       FROM shout_box_messages
      WHERE user_id = $1 AND is_deleted = false AND created_at >= to_timestamp($2 / 1000.0)`,
    [userId, windowStartEpochMs],
  );
  return Number(result.rows[0]?.count ?? 0);
}

/** Epoch ms of the user's most recent non-deleted message, or null if none — for the 5 s cooldown. */
export async function lastMessageAtForUser(userId: number): Promise<number | null> {
  const result = await pool.query<{ ms: string | null }>(
    `SELECT max(extract(epoch from created_at) * 1000)::text AS ms
       FROM shout_box_messages
      WHERE user_id = $1 AND is_deleted = false`,
    [userId],
  );
  const ms = result.rows[0]?.ms;
  return ms === null || ms === undefined || ms === '' ? null : Number(ms);
}

/** Soft-delete one message (SUPERADMIN/ADMIN). Returns false if it was already deleted or did not exist. */
export async function softDeleteShoutBoxMessage(id: number, actorUserId: number): Promise<boolean> {
  const result = await pool.query(
    `UPDATE shout_box_messages
        SET is_deleted = true, deleted_at = now(), deleted_by = $2
      WHERE id = $1 AND is_deleted = false`,
    [id, actorUserId],
  );
  return (result.rowCount ?? 0) > 0;
}
