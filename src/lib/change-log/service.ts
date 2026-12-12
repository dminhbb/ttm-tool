import 'server-only';
import pool from '@/lib/db';
import { CHANGE_LOG_PAGE_SIZE, escapeLike, type ChangeLogGroup } from '@/lib/change-log/types';

/**
 * "Change log" / Release Notes (owner 2026-12-03, route /change-log) — the table is written by AI
 * agents / the owner at the end of each dev session (SQL INSERT or a migration, see AGENTS.md §
 * "Change log"), never through a public form, and read here by the /change-log page.
 *
 * Storage: one row per change item (version + change_date + detail). The page groups rows by
 * (change_date, version) — each date+version pair is ONE table row, its change items become
 * bullets; two builds on the same day (e.g. 261203.1607 and 261203.1707) each get their own row.
 * Only ADMIN+ may read it (enforced in the API route via requireUser(roles), not here). The table
 * is capped at 20 rows (date+version groups) per page, so pagination counts groups, not items.
 */

/**
 * The change-log table grouped by (change_date, version), newest first, for the groups
 * `[offset, offset+limit)`. GROUP BY at the SQL level so OFFSET/LIMIT operate on GROUPS (not
 * items) — a page holds at most `limit` date+version rows regardless of how many change items each
 * has. `detail` may itself contain newlines; the page splits each into bullets.
 *
 * When `q` is non-empty the search is over the WHOLE table (not just the current page): a group is
 * kept when ANY of its change items contains the keyword, and its full bullet list is kept (so the
 * page shows the whole build, not just the matching line); pagination counts those matching groups.
 * `%` / `_` in `q` are escaped so the user's keyword is literal, not a LIKE wildcard.
 */
export async function listChangeLogGroups(options: { offset: number; limit: number; q?: string }): Promise<ChangeLogGroup[]> {
  const offset = Math.max(0, options.offset);
  const limit = Math.min(100, Math.max(1, options.limit));
  const q = options.q?.trim();
  const search = q ? `%${escapeLike(q)}%` : null;
  const result = await pool.query<{ version: string; date: string; details: string[] }>(`
    SELECT
      cl.version AS version,
      cl.change_date::text AS date,
      array_agg(cl.detail ORDER BY cl.id DESC) AS details
    FROM change_log cl
    GROUP BY cl.change_date, cl.version
    ${search === null ? '' : `HAVING bool_or(cl.detail ILIKE $3 ESCAPE '\\')`}
    ORDER BY cl.change_date DESC, cl.version DESC
    OFFSET $1 LIMIT $2
  `, search === null ? [offset, limit] : [offset, limit, search]);
  return result.rows.map((row) => ({ version: row.version, date: row.date, details: row.details }));
}

/** Total number of (date, version) groups in the change-log table that match `q` (for pagination). */
export async function countChangeLogGroups(q?: string): Promise<number> {
  const search = q?.trim() ? `%${escapeLike(q.trim())}%` : null;
  const result = await pool.query<{ total: number }>(
    `SELECT COUNT(*)::int AS total FROM (
      SELECT change_date, version
      FROM change_log
      ${search === null ? '' : `WHERE detail ILIKE $1 ESCAPE '\\'`}
      GROUP BY change_date, version
    ) AS groups`,
    search === null ? [] : [search],
  );
  return result.rows[0]?.total ?? 0;
}

/** `listChangeLogGroups` + `countChangeLogGroups` together for the API route. */
export async function getChangeLogPage(page: number, q?: string): Promise<{ groups: ChangeLogGroup[]; total: number }> {
  const safePage = Math.max(1, page);
  const keyword = q?.trim() || undefined;
  const [groups, total] = await Promise.all([
    listChangeLogGroups({ offset: (safePage - 1) * CHANGE_LOG_PAGE_SIZE, limit: CHANGE_LOG_PAGE_SIZE, q: keyword }),
    countChangeLogGroups(keyword),
  ]);
  return { groups, total };
}
