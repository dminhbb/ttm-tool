/**
 * One-off backfill of issues.epic_complexity_type (REQ-20261130-01) — data repair, not a normal run.
 *
 * Why: migration 20261206_backfill_epic_complexity_unicode_case.sql used translate() to lowercase Vietnamese
 * request types, but translate() only works on single-byte (ASCII) chars, so accented capital letters
 * ("Sản", "Hệ", "Tính", "Quy", "Dịch", "Giải") were never lowered → every such request_type fell to ELSE 'CT'
 * and got stored as CT-Lv34 / CT-Lv12 (overwriting the correct values that migration 20261205 had written).
 * That mis-stamps SP/HTM/QT/DV/GPNT level-3/4 Epics as CT-Lv34, so TTM-CNTT budget is taken from 25 days (CT)
 * instead of 30 days (SP/HTM/…) — see derive.ts findActivePolicy + ttm_policy_configs.
 *
 * This script recomputes epic_complexity_type from (request_type, requirement_level) using the exact same
 * function the import adapter uses — computeEpicComplexity (toLocaleLowerCase('vi-VN')), which is correct on
 * every DB regardless of locale (lower() depends on lc_ctype, translate() can't handle multibyte). request_type
 * and requirement_level are left untouched (they are already correct).
 *
 *   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --import ./scripts/script-register.mjs \
 *        scripts/backfill-epic-complexity.ts              # --dry-run (default): count + sample, writes nothing
 *   … scripts/backfill-epic-complexity.ts --confirm        # does it, against DB_CONNECTION of .env.local
 *   … scripts/backfill-epic-complexity.ts --confirm --limit=200   # only the first 200 changed rows
 */
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEnvConfig } = require('@next/env') as { loadEnvConfig: (dir: string) => unknown };
loadEnvConfig(process.cwd());

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(`--${name}`);
const numberArg = (name: string, fallback: number) => {
  const raw = args.find((arg) => arg.startsWith(`--${name}=`))?.split('=')[1];
  const value = Number(raw);
  return raw !== undefined && Number.isFinite(value) && value >= 0 ? value : fallback;
};
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const { default: pool, resolveDbConnectionTarget } = await import('@/lib/db');
const { computeEpicComplexity } = await import('@/lib/epic-complexity');

const BATCH = 1_000;
const SAMPLE_LIMIT = 25;

type Row = {
  id: number;
  issue_key: string;
  request_type: string | null;
  requirement_level: string | null;
  epic_complexity_type: string;
};

async function main() {
  const target = resolveDbConnectionTarget();
  const confirm = flag('confirm');
  const limit = numberArg('limit', Number.POSITIVE_INFINITY);
  const pauseMs = numberArg('pause-ms', 1_000);

  // Load all rows that carry a stored complexity (same guard as migrations 20261205/20261206:
  // only Epics that were imported get a value). One pass, in id batches for memory safety.
  const ids = await pool.query<{ id: number }>(`
    SELECT id FROM issues WHERE epic_complexity_type IS NOT NULL ORDER BY id
  `);
  const allIds = ids.rows.map((r) => r.id);
  console.log(`Database: ${target}. Rows carrying epic_complexity_type: ${allIds.length}.`);

  const changes: { id: number; key: string; from: string; to: string }[] = [];

  for (let i = 0; i < allIds.length; i += BATCH) {
    const chunk = allIds.slice(i, i + BATCH);
    const res = await pool.query<Row>(
      `SELECT id, issue_key, request_type, requirement_level, epic_complexity_type
       FROM issues WHERE id = ANY($1::int[]) ORDER BY id`,
      [chunk],
    );
    for (const row of res.rows) {
      const computed = computeEpicComplexity(row.request_type ?? '', row.requirement_level ?? '');
      if (computed !== row.epic_complexity_type) {
        changes.push({ id: row.id, key: row.issue_key, from: row.epic_complexity_type, to: computed });
      }
    }
    if (changes.length >= limit) break;
    if (i + BATCH < allIds.length) await sleep(pauseMs);
  }

  // Tally by from → to.
  const byPair = new Map<string, number>();
  for (const c of changes) {
    const k = `${c.from} -> ${c.to}`;
    byPair.set(k, (byPair.get(k) ?? 0) + 1);
  }

  console.log(`Rows to change: ${changes.length}.`);
  for (const [k, n] of [...byPair.entries()].sort((a, b) => b[1] - a[1])) {
    console.log(`  ${k}: ${n}`);
  }
  console.log('\nSample:');
  for (const c of changes.slice(0, SAMPLE_LIMIT)) {
    console.log(`  ${c.key}\t${c.from} -> ${c.to}`);
  }

  if (!confirm) {
    console.log('\nNothing written (dry-run). Add --confirm to apply.');
    return;
  }

  // Apply in batches, pausing between to be gentle on free-tier DBs.
  let applied = 0;
  for (let i = 0; i < changes.length; i += BATCH) {
    const chunk = changes.slice(i, i + BATCH);
    await pool.query('BEGIN');
    try {
      for (const c of chunk) {
        await pool.query('UPDATE issues SET epic_complexity_type = $1, updated_at = NOW() WHERE id = $2', [
          c.to,
          c.id,
        ]);
      }
      await pool.query('COMMIT');
    } catch (err) {
      await pool.query('ROLLBACK');
      throw err;
    }
    applied += chunk.length;
    console.log(`Applied ${applied}/${changes.length}.`);
    if (i + BATCH < changes.length) await sleep(pauseMs);
  }

  console.log(`Done. Updated ${applied} rows. Cache will rebuild on next load (SCORING_CODE_VERSION bumped).`);
}

main().catch((err) => {
  console.error('ERROR:', err instanceof Error ? err.message : err);
  process.exit(1);
}).finally(() => pool.end());
