import { purgeOrphanNewsLetterImages } from '@/lib/news-letter/service';
import pool, { getClient } from '@/lib/db';
import { runScheduledDataLayerRetention } from '@/lib/data-layer-retention-service';
import { recordHistoryProvenExemptions } from '@/lib/denied-import-service';
import { purgeExpiredUsageStats } from '@/lib/usage-stats-service';
import { VISIT_DETAIL_WINDOW_DAYS } from '@/lib/visit-counter-types';
import { SHOUT_BOX_RETENTION_DAYS } from '@/lib/shout-box';

/** audit_logs rows older than this many days are deleted (owner decision 2026-10-24: 90; 2026-10-26: 180 — the
 * trail of permanent deletions (EPIC_DELETION, DENIED_IMPORT_REMOVE…) must outlive a quarter). */
export const AUDIT_LOG_RETENTION_DAYS = 180;

export interface HousekeepingResult {
  /** Epics newly listed as "Miễn rule B" (AUTO_EXEMPT) because only the history proved them — before the thinning. */
  admissionExemptionsRecorded: number;
  auditLogsDeleted: number;
  importBatchesDeleted: number;
  issueVersionsDeleted: number;
  expiredSessionsDeleted: number;
  /** Shout box messages older than SHOUT_BOX_RETENTION_DAYS (REQ-20261211-01). */
  shoutBoxMessagesDeleted: number;
  visitLogsRolledUp: number;
}

/** Sessions past expires_at can never authenticate again (getCurrentUser checks it), so they are dead weight. */
async function purgeExpiredSessions(): Promise<number> {
  const result = await pool.query('DELETE FROM auth_sessions WHERE expires_at < CURRENT_TIMESTAMP;');
  return result.rowCount ?? 0;
}

/**
 * Visit Counter retention (owner 2026-10-24): visit_logs keeps per-event detail only for the days the
 * "T-7 → T vs T-15 → T-8" comparison reads (VISIT_DETAIL_WINDOW_DAYS). Every row before 00:00 (Vietnam) of
 * day T-15 is folded into visit_log_rollups — the cumulative totals per app / screen / user — and deleted,
 * in one transaction with a single fixed cutoff, so the all-time totals (live rows + rollups) never
 * double-count or drop a row. See 20261024_create_visit_log_rollups.sql.
 */
async function rollUpOldVisitLogs(): Promise<number> {
  const client = await getClient();
  try {
    await client.query('BEGIN');
    const cutoff = (await client.query<{ cutoff: Date }>(
      `SELECT (((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - $1::int)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh') AS cutoff;`,
      [VISIT_DETAIL_WINDOW_DAYS],
    )).rows[0].cutoff;
    await client.query(`
      INSERT INTO visit_log_rollups (event_type, screen_key, user_id, visit_count)
      SELECT event_type, COALESCE(screen_key, ''), COALESCE(user_id, 0), COUNT(*)
      FROM visit_logs
      WHERE created_at < $1
      GROUP BY event_type, COALESCE(screen_key, ''), COALESCE(user_id, 0)
      ON CONFLICT (event_type, screen_key, user_id) DO UPDATE
        SET visit_count = visit_log_rollups.visit_count + EXCLUDED.visit_count, updated_at = CURRENT_TIMESTAMP;
    `, [cutoff]);
    const deleted = await client.query('DELETE FROM visit_logs WHERE created_at < $1;', [cutoff]);
    await client.query('COMMIT');
    return deleted.rowCount ?? 0;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function purgeOldAuditLogs(): Promise<number> {
  const result = await pool.query(`DELETE FROM audit_logs WHERE created_at < CURRENT_TIMESTAMP - ($1::int * INTERVAL '1 day');`, [AUDIT_LOG_RETENTION_DAYS]);
  return result.rowCount ?? 0;
}

/** Shout box retention (owner 2026-12-11, REQ-20261211-01): keep only the last 30 days of chat. */
async function purgeOldShoutBoxMessages(): Promise<number> {
  const result = await pool.query(`DELETE FROM shout_box_messages WHERE created_at < CURRENT_TIMESTAMP - ($1::int * INTERVAL '1 day');`, [SHOUT_BOX_RETENTION_DAYS]);
  return result.rowCount ?? 0;
}

/**
 * The app's "dọn dẹp" job. There is no scheduler, so it runs once per Vietnam calendar day from the
 * daily cache run (runDailyCacheRefresh). Every step is an independent, idempotent delete: one
 * failing never blocks the others, and the next day simply retries. Never throws.
 */
export async function runDailyHousekeeping(): Promise<HousekeepingResult> {
  const result: HousekeepingResult = { admissionExemptionsRecorded: 0, auditLogsDeleted: 0, expiredSessionsDeleted: 0, importBatchesDeleted: 0, issueVersionsDeleted: 0, shoutBoxMessagesDeleted: 0, visitLogsRolledUp: 0 };
  const steps: [string, () => Promise<void>][] = [
    ['auth_sessions', async () => { result.expiredSessionsDeleted = await purgeExpiredSessions(); }],
    ['visit_logs', async () => { result.visitLogsRolledUp = await rollUpOldVisitLogs(); }],
    ['audit_logs', async () => { result.auditLogsDeleted = await purgeOldAuditLogs(); }],
    // "Từ chối import": keep the rule B proof of the Epics only the history exempts — BEFORE the thinning below
    // (and the RAW retention) can drop the versions that prove it (2026-10-26).
    ['admission_exemptions', async () => { result.admissionExemptionsRecorded = (await recordHistoryProvenExemptions()).length; }],
    // History of `issues`: weekly snapshot dates always; thinning beyond the 30 newest import days and empty expired
    // batches (data-layer-retention.ts) only when a SUPERADMIN switched it on, and at most the daily limit per run —
    // the first cleanup is large and irreversible, so it is never automatic (migration 20261029).
    ['issues_history', async () => {
      const retention = await runScheduledDataLayerRetention(pool);
      if ('skipped' in retention) return; // thinning switched off (tab "Dọn lịch sử") — nothing deleted
      result.issueVersionsDeleted = retention.issueVersionsDeleted;
      result.importBatchesDeleted = retention.batchesDeleted;
    }],
    ['user_usage_daily_stats', async () => { await purgeExpiredUsageStats(); }],
    // "Bản tin": images uploaded in the editor but never saved with an article (older than a day).
    ['news_letter_images', async () => { await purgeOrphanNewsLetterImages(); }],
    // "Shout box": drop chat messages older than 30 days (REQ-20261211-01).
    ['shout_box_messages', async () => { result.shoutBoxMessagesDeleted = await purgeOldShoutBoxMessages(); }],
  ];
  for (const [name, run] of steps) {
    try {
      await run();
    } catch (error: unknown) {
      console.error(`Housekeeping step "${name}" failed:`, error);
    }
  }
  return result;
}
