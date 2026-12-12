import 'server-only';
import { createHash } from 'node:crypto';
import pool from '@/lib/db';
import type { UserRole } from '@/lib/auth-types';
import { resolveAccessScope, type AccessScope } from '@/lib/epic-alert-service';
import { getEpicAlertRowCacheMeta, queryDashboardEpicRows, rowInAccessScope } from '@/lib/epic-alert-row-cache-query-service';
import { loadDashboardEpicRows } from '@/lib/ttm-dashboard-summary-service';
import { hasViewGrants, type ViewGrants } from '@/lib/user-view-grants';
import { resolveViewGrants } from '@/lib/user-view-grants-service';
import {
  buildTtmDashboard2FilterOptions,
  summarizeTtmFunnel,
  toTtmFunnelRow,
  TTM_FUNNEL_ROW_KEYS,
  type TtmDashboard2FilterOptions,
  type TtmFunnelRow,
  type TtmFunnelSummary,
} from '@/lib/ttm-funnel-summary';

/**
 * TTM Dashboard 2 cache — the unfiltered funnel numbers + toolbar filter options of one data scope
 * (table ttm_dashboard_2_cache, migration 20261004). The first load of the screen reads one small
 * row from here; only once a toolbar filter is applied does the page fetch the Epic rows
 * (loadTtmDashboard2Rows) and recompute in the browser with the same functions (ttm-funnel-summary.ts).
 *
 * Scopes (owner rule, 2026-10-04):
 *   - SUPERADMIN + SUPERVISOR → one shared entry 'ALL' (both see every Epic);
 *   - ADMIN  → 'ADMIN:<id>': projects of the Domains they manage + projects they are PM/SM of;
 *   - USER   → 'USER:<id>' : projects they are PM/SM of (+ component narrowing).
 * The scope itself always comes from resolveAccessScope — the same one Quản trị Epic uses — so the
 * drill-down lists keep matching the funnel numbers.
 *
 * Freshness: an entry is used only if it was built from the current epic_alert_row_cache
 * (source_computed_at), with the current display engine, and for the viewer's current access scope
 * (scope_fingerprint — catches user/domain/project assignment changes). Otherwise it is rebuilt on
 * the spot and stored. refreshDerivedCaches also re-warms every ALL/ADMIN/USER entry after each
 * cache rebuild (import, daily refresh, scope/domain save), so most first loads are hits.
 */

export type TtmDashboard2CacheStatus = 'HIT' | 'MISS' | 'LIVE';

export interface TtmDashboard2Snapshot {
  cache: { computedAt: string | null; scopeKey: string; status: TtmDashboard2CacheStatus };
  filterOptions: TtmDashboard2FilterOptions;
  summary: TtmFunnelSummary;
}

interface CachedPayload {
  filterOptions: TtmDashboard2FilterOptions;
  summary: TtmFunnelSummary;
  /** PAYLOAD_VERSION the entry was built with — an entry of another version is rebuilt. */
  version?: number;
}

/** Bump whenever the meaning/shape of TtmFunnelSummary changes, so entries cached by older code are
 * not served. 2 = funnel limited to "Phạm vi dữ liệu cho TTM" (criteria L01…L05bb, 2026-10-04);
 * 3 = + insights (widget row, breakdown matrix, pie charts); 4 = matrix: "Sai lệch dữ liệu" counted on
 * its own (TtmBreakdownItem.anomaly), no longer inside "đúng tiến độ"; 5 = TTM-E2E ring = Đạt / (Đạt + Fail);
 * 6 = L02 also drops "Epic ngoại lệ" and non-TTM-project Epics (buckets BLACK_LISTED / PROJECT_NON_TTM);
 * 7 = PM/SM breakdown: one row per PM/SM name (an Epic with several PM/SMs counts under each);
 * 8 = "Chưa gán Domain" / "Chưa gán PM/SM" rows carry their project keys (TtmBreakdownItem.linkProjects);
 * 9 = the operational widgets (Cảnh báo, Sai lệch, Chờ / Giải trình golive) leave out "Epic ngoại lệ" too;
 * 10 = widget Fail TTM-CNTT shows subtitle with missingFailReason count & link;
 * 11 = PM/SM breakdown counts SHARES (an Epic of n PM/SMs adds 1/n to each) + filterOptions.projectComponents
 *      for the Component filter;
 * 12 = widget "Thiếu lý do" = Khâu fail + Chịu TN chính (insights.missingResponsibleDepartment);
 * 13 = Rule Groups: bucket NO_CNTT_RULE (L02), breakdown dimension `ruleGroup`, filterOptions.ruleGroups;
 * 14 = breakdown rows carry the widget "Thiếu lý do" split (missingStage / missingDepartment) for get_ttm_dashboard;
 * 15 = widget "Thiếu lý do" = DISTINCT Epics lacking either reason (insights.missingFailReasonAny), no longer the sum. */
const PAYLOAD_VERSION = 15;

const ALL_SCOPE: AccessScope = { accessRole: 'CBQL_PHONG', projectComponents: new Map(), sourceProjectKeys: null };

export function ttmDashboard2ScopeKey(userId: number, role: UserRole): string {
  if (role === 'SUPERADMIN' || role === 'SUPERVISOR') return 'ALL';
  return role === 'ADMIN' ? `ADMIN:${userId}` : `USER:${userId}`;
}

export function scopeFingerprint(scope: AccessScope): string {
  const canonical = JSON.stringify({
    components: [...scope.projectComponents].map(([projectKey, components]) => [projectKey, [...components].sort()]).sort(),
    projects: scope.sourceProjectKeys === null ? null : [...scope.sourceProjectKeys].sort(),
  });
  return createHash('sha256').update(canonical).digest('hex').slice(0, 40);
}

/**
 * The scope TTM Dashboard 2 'Của tôi' reads for one viewer (owner 2026-12-10, REQ-20261210-02): the
 * real data scope (resolveAccessScope) PLUS — only when that scope is EMPTY, i.e. a USER/ADMIN who is
 * not PM/SM of any project — the viewer's "Quyền xem" (view grants) Epics. A viewer with ≥1 real
 * project keeps the real scope: their funnel never widens to view grants. Anyone whose scope is
 * everything (SUPERADMIN / SUPERVISOR) never gets view grants. This widens the funnel the screen
 * shows; it does NOT change any user evaluation — scoring / TTM Index read their own scope and never
 * this cache.
 */
export interface DashboardScope {
  scope: AccessScope;
  /** Non-null only when the real scope is empty and the viewer has "Quyền xem" grants to include. */
  viewGrants: ViewGrants | null;
}

export async function resolveDashboardScope(userId: number, role: UserRole): Promise<DashboardScope> {
  const scope = await resolveAccessScope(userId, role);
  const emptyRealScope = scope.sourceProjectKeys !== null && scope.sourceProjectKeys.length === 0;
  const viewGrants = emptyRealScope ? await resolveViewGrants(userId, role) : null;
  return { scope, viewGrants };
}

/**
 * Fingerprint of a dashboard scope — the cache key must change when the view grants change too. With no
 * grants it is identical to scopeFingerprint(scope), so the pre-warmed entries (which never carry grants)
 * stay cache HITs; a viewer with grants gets a distinct key that changes whenever their grants change.
 */
export function dashboardScopeFingerprint(dash: DashboardScope): string {
  if (!dash.viewGrants) return scopeFingerprint(dash.scope);
  const canonical = JSON.stringify({
    components: [...dash.scope.projectComponents].map(([projectKey, components]) => [projectKey, [...components].sort()]).sort(),
    projects: dash.scope.sourceProjectKeys === null ? null : [...dash.scope.sourceProjectKeys].sort(),
    viewGrants: {
      createdAfter: dash.viewGrants.createdAfter,
      epicKeys: [...dash.viewGrants.epicKeys].sort(),
      projects: [...dash.viewGrants.projects]
        .map(([projectKey, components]) => [projectKey, [...components].sort()])
        .sort(),
      startAfter: dash.viewGrants.startAfter,
    },
  });
  return createHash('sha256').update(canonical).digest('hex').slice(0, 40);
}

function buildPayload(rows: readonly TtmFunnelRow[], scope: AccessScope): CachedPayload {
  return { filterOptions: buildTtmDashboard2FilterOptions(rows, scope.projectComponents), summary: summarizeTtmFunnel(rows), version: PAYLOAD_VERSION };
}

/** Value of the (legacy) engine_mode column — the Scoring Service is the only engine now. */
const CACHE_ENGINE_MODE = 'scoring';

const UPSERT_SQL = `
  INSERT INTO ttm_dashboard_2_cache (scope_key, scope_fingerprint, source_computed_at, engine_mode, summary, computed_at)
  VALUES ($1, $2, $3, $4, $5::jsonb, CURRENT_TIMESTAMP)
  ON CONFLICT (scope_key) DO UPDATE SET
    scope_fingerprint = EXCLUDED.scope_fingerprint, source_computed_at = EXCLUDED.source_computed_at,
    engine_mode = EXCLUDED.engine_mode, summary = EXCLUDED.summary, computed_at = EXCLUDED.computed_at
`;

/**
 * The funnel rows of a viewer's scope, Cancelled included (the page filters them itself). The scope is
 * the dashboard scope — real scope plus, for a viewer with no real project, the "Quyền xem" Epics
 * (REQ-20261210-02). When the row cache is absent it falls back to the real-scope live read (rare
 * cold-start edge; a view-grant-only viewer then sees their real scope until the cache is built).
 */
export async function loadTtmDashboard2Rows(userId: number, role: UserRole): Promise<TtmFunnelRow[]> {
  const cacheMeta = await getEpicAlertRowCacheMeta();
  if (!cacheMeta.hasCache) {
    const { rows } = await loadDashboardEpicRows(userId, role, { includeCancelled: true });
    return rows.map(toTtmFunnelRow);
  }
  const dash = await resolveDashboardScope(userId, role);
  const rows = await queryDashboardEpicRows(dash.scope, { includeCancelled: true, viewGrants: dash.viewGrants });
  return rows.map(toTtmFunnelRow);
}

/**
 * The company-wide funnel rows (scope 'ALL') for the Lead view's per-filter summaries (2026-10-20).
 * Every chip a lead clicks asks the server for one filtered summary; re-reading and re-projecting the
 * whole company's Epic rows for each of them was the cost. The rows only change when
 * epic_alert_row_cache is rebuilt, so one copy per instance is kept, keyed by that cache's
 * computed_at, and read straight from the cache table the same way
 * refreshTtmDashboard2Caches builds the unfiltered 'ALL' entry — a filtered number and the unfiltered
 * snapshot always come off the same rows. Concurrent requests share one read. With no row cache it falls
 * back to the live read (never kept).
 */
let companyRowsMemo: { key: string; rows: Promise<TtmFunnelRow[]> } | null = null;

export async function loadCompanyTtmDashboard2Rows(userId: number): Promise<TtmFunnelRow[]> {
  const cacheMeta = await getEpicAlertRowCacheMeta();
  if (!cacheMeta.hasCache) return loadTtmDashboard2Rows(userId, 'SUPERVISOR');
  const key = `${cacheMeta.computedAt}`;
  if (companyRowsMemo?.key !== key) {
    const fieldsSql = TTM_FUNNEL_ROW_KEYS.map((field) => `'${field}', row_data->'${field}'`).join(', ');
    const rows = pool.query<{ row: TtmFunnelRow }>(`SELECT jsonb_build_object(${fieldsSql}) AS row FROM epic_alert_row_cache`)
      .then((result) => result.rows.map((item) => item.row));
    companyRowsMemo = { key, rows };
    // A failed read must not stay cached: the next request tries again.
    rows.catch(() => { if (companyRowsMemo?.rows === rows) companyRowsMemo = null; });
  }
  return companyRowsMemo.rows;
}

export async function getTtmDashboard2Snapshot(userId: number, role: UserRole): Promise<TtmDashboard2Snapshot> {
  const scopeKey = ttmDashboard2ScopeKey(userId, role);
  const cacheMeta = await getEpicAlertRowCacheMeta();

  // No row cache yet: served live, never cached — same rule as every other reader of the shared caches.
  if (!cacheMeta.hasCache) {
    const [liveRows, liveScope] = await Promise.all([loadTtmDashboard2Rows(userId, role), resolveAccessScope(userId, role)]);
    return { ...buildPayload(liveRows, liveScope), cache: { computedAt: null, scopeKey, status: 'LIVE' } };
  }

  const dash: DashboardScope = scopeKey === 'ALL' ? { scope: ALL_SCOPE, viewGrants: null } : await resolveDashboardScope(userId, role);
  const fingerprint = dashboardScopeFingerprint(dash);
  try {
    const cached = await pool.query<{ computedAt: string; summary: CachedPayload }>(
      `SELECT summary, computed_at::text AS "computedAt" FROM ttm_dashboard_2_cache
       WHERE scope_key = $1 AND scope_fingerprint = $2 AND source_computed_at = $3 AND engine_mode = $4`,
      [scopeKey, fingerprint, cacheMeta.computedAt, CACHE_ENGINE_MODE],
    );
    const hit = cached.rows[0];
    if (hit && hit.summary.version === PAYLOAD_VERSION) {
      return { filterOptions: hit.summary.filterOptions, summary: hit.summary.summary, cache: { computedAt: hit.computedAt, scopeKey, status: 'HIT' } };
    }
  } catch (error: unknown) {
    // e.g. the migration hasn't reached this database yet — still serve the screen, just uncached.
    console.error('TTM Dashboard 2 cache read failed:', error);
  }

  const rows = (await queryDashboardEpicRows(dash.scope, { includeCancelled: true, viewGrants: dash.viewGrants })).map(toTtmFunnelRow);
  const payload = buildPayload(rows, dash.scope);
  const stored = await pool.query<{ computedAt: string }>(
    `${UPSERT_SQL} RETURNING computed_at::text AS "computedAt"`,
    [scopeKey, fingerprint, cacheMeta.computedAt, CACHE_ENGINE_MODE, JSON.stringify(payload)],
  ).catch((error: unknown) => {
    console.error('TTM Dashboard 2 cache write failed:', error);
    return null;
  });
  return { ...payload, cache: { computedAt: stored?.rows[0]?.computedAt ?? null, scopeKey, status: 'MISS' } };
}

/**
 * Rebuilds every ALL / ADMIN:<id> / USER:<id> entry off ONE read of epic_alert_row_cache (called by
 * refreshDerivedCaches right after that cache is rebuilt). Entries for anything else (e.g. a
 * previewed Admin/Supervisor, scoped as USER) are dropped and rebuilt on demand. Returns the number
 * of entries written.
 */
export async function refreshTtmDashboard2Caches(): Promise<number> {
  const cacheMeta = await getEpicAlertRowCacheMeta();
  if (!cacheMeta.hasCache) return 0;

  const fieldsSql = TTM_FUNNEL_ROW_KEYS.map((key) => `'${key}', row_data->'${key}'`).join(', ');
  const [rowResult, userResult] = await Promise.all([
    pool.query<{ components: string[] | null; projectKey: string; row: TtmFunnelRow }>(
      `SELECT project_key AS "projectKey", components, jsonb_build_object(${fieldsSql}) AS row FROM epic_alert_row_cache`,
    ),
    pool.query<{ id: number; role: UserRole }>("SELECT id, role FROM users WHERE is_active AND role IN ('ADMIN', 'USER') ORDER BY id"),
  ]);

  const targets: { scope: AccessScope; scopeKey: string }[] = [{ scope: ALL_SCOPE, scopeKey: 'ALL' }];
  // Sequential on purpose: hosted connection caps are low (see db.ts). A viewer whose real scope is empty
  // AND has "Quyền xem" grants (REQ-20261210-02) is NOT pre-warmed here: the row cache lacks the Epic
  // created-date the grant date-limits need, so those scopes build on demand via the MISS path's SQL
  // (buildViewGrantClause) instead. An empty-scope user without grants is pre-warmed with an empty entry.
  for (const user of userResult.rows) {
    const scope = await resolveAccessScope(user.id, user.role);
    const emptyRealScope = scope.sourceProjectKeys !== null && scope.sourceProjectKeys.length === 0;
    if (emptyRealScope && hasViewGrants(await resolveViewGrants(user.id, user.role))) continue;
    targets.push({ scope, scopeKey: ttmDashboard2ScopeKey(user.id, user.role) });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM ttm_dashboard_2_cache');
    for (const { scope, scopeKey } of targets) {
      const rows = rowResult.rows.filter((item) => rowInAccessScope(scope, item.projectKey, item.components)).map((item) => item.row);
      await client.query(UPSERT_SQL, [scopeKey, scopeFingerprint(scope), cacheMeta.computedAt, CACHE_ENGINE_MODE, JSON.stringify(buildPayload(rows, scope))]);
    }
    await client.query('COMMIT');
  } catch (error: unknown) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
  return targets.length;
}

export async function getTtmDashboard2CacheOverview(): Promise<{ computedAt: string | null; entryCount: number }> {
  const result = await pool.query<{ computedAt: string | null; entryCount: number }>(
    'SELECT count(*)::int AS "entryCount", max(computed_at)::text AS "computedAt" FROM ttm_dashboard_2_cache',
  ).catch(() => null);
  return result?.rows[0] ?? { computedAt: null, entryCount: 0 };
}
