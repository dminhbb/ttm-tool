import pool from '@/lib/db';
import type { AccessScope } from '@/lib/epic-alert-service';
import { DASHBOARD_EPIC_ROW_KEYS } from '@/lib/epic-alert-types';
import { EPIC_LIST_ORDER_SQL, LIST_GROUP_RANK_SQL } from '@/lib/epic-alert-sort-rules';
import type { DashboardEpicRow, EpicAlertRowPhased } from '@/lib/epic-alert-types';
import { UNASSIGNED_PM_SM } from '@/lib/epic-pm-sm-assignment';
import { NORMALIZATION_BADGE_CODES } from '@/lib/data-normalization';
import { summarizeTtmCnttFromCounts } from '@/lib/ttm-cntt-qa';
import type { TtmCnttSummary } from '@/lib/ttm-cntt-qa';
import { compareWorkflowStatus } from '@/lib/scoring/derive';
import { FILTER_PRESETS } from '@/lib/scoring/select';
import { hasViewGrants, viewGrantComponentKey, type ViewGrants } from '@/lib/user-view-grants';

/**
 * Server-side filter/sort/pagination reads for "Quản trị Epic" (đầy đủ), backed by
 * epic_alert_row_cache (see epic-alert-row-cache-service.ts) instead of recomputing every Epic's
 * alertLevel/stages/etc. on every page view. Only serves the default (newest layer, no advanced
 * date filter) view — the API route falls back to the live getEpicAlertRowsForDisplay path whenever a
 * layer window or an advanced date filter (createdDateFrom/startDateFrom/dueDateFrom) is active,
 * since those change which Epics are even in scope (a SQL WHERE on `issues`, upstream of this
 * cache) rather than just how the same Epic set is filtered/sorted/paginated.
 */
export interface EpicAlertRowCacheFilters {
  projectKeys?: string[];
  pmSm?: string[];
  components?: string[];
  /** "Nhận xét" — several values match an Epic that matches ANY of them. */
  alertFilters?: string[];
  epicTypes?: string[];
  statuses?: string[];
  dataIssueOnly?: boolean;
  requestingUnits?: string[];
  /** "Nhóm rule" (Rule Management) names — rule_group_name of the cache row. */
  ruleGroups?: string[];
  search?: string;
  /** Epic Mark quick filters (owner 2026-10-27): MARKED = has a comment (hidden ones included), HIDDEN = hidden by
   * the viewer, MINE = has a comment and the viewer is one of its PM/SMs. Without one, the Epics the viewer hid are
   * left out of the list. */
  markFilter?: 'HIDDEN' | 'MARKED' | 'MINE';
  /** "Epic đã chuyển type" quick filter (REQ-20261202-10 follow-up): only the Epics whose new_epic_type is set
   * (converted to CTNB/YCPT on Jira). Combined AND with every other filter. */
  retyped?: boolean;
  /** With MARKED: narrow to Epics of these PM/SMs (e-mail local parts, as in owner_names). */
  markedPmSm?: string[];
  /** The viewer (the previewed user under "Xem dưới quyền"): whose Hide applies, and MINE. */
  viewerUserId?: number;
  /** Only these Epics (a drill-down list, e.g. the new Fail TTM-CNTT Epics of the dashboard ticker); [] lists nothing.
   * The viewer's own Hide does not apply then, so the list matches the number that opened it. */
  epicKeys?: string[];
  /** The viewer's "Quyền xem" (owner 2026-11-01): Epics beyond the real scope that are LISTED (flagged viewOnly) but
   * never counted — the stat widgets and TTM indexes read the real scope only. */
  viewGrants?: ViewGrants | null;
}

export interface EpicAlertRowCachePage {
  rows: EpicAlertRowPhased[];
  totalCount: number;
  computedAt: string | null;
  sourceImportBatchId: number | null;
}

export interface EpicAlertStatCounts {
  dataIssue: number;
  failCntt: number;
  failE2e: number;
  late: number;
  pending: number;
  todo: number;
}

interface WhereClause {
  sql: string;
  params: unknown[];
}

/** Reproduces resolveAccessScope's project/component narrowing as a SQL predicate — a project
 * granted without component narrowing matches on project_key alone; a project narrowed to specific
 * components (PM/SM only) also requires components && the granted list. */
export function buildAccessScopeClause(scope: AccessScope, params: unknown[]): string {
  if (scope.sourceProjectKeys === null) return 'TRUE';
  if (scope.sourceProjectKeys.length === 0) return 'FALSE';
  const clauses: string[] = [];
  for (const projectKey of scope.sourceProjectKeys) {
    const narrowedComponents = scope.projectComponents.get(projectKey);
    if (narrowedComponents && narrowedComponents.length > 0) {
      params.push(projectKey, narrowedComponents);
      clauses.push(`(project_key = $${params.length - 1} AND components && $${params.length}::text[])`);
    } else {
      params.push(projectKey);
      clauses.push(`project_key = $${params.length}`);
    }
  }
  return `(${clauses.join(' OR ')})`;
}

/**
 * SQL twin of matchesViewGrants (user-view-grants.ts): an Epic granted by key, or an Epic of a granted project (narrowed
 * by components — an Epic without components is not narrowed) that passes the "Giới hạn thời gian". Keep the two in sync.
 */
export function buildViewGrantClause(grants: ViewGrants, params: unknown[]): string {
  const parts: string[] = [];
  if (grants.epicKeys.length > 0) {
    params.push([...grants.epicKeys]);
    parts.push(`epic_key = ANY($${params.length}::text[])`);
  }
  const projectParts: string[] = [];
  for (const [projectKey, components] of grants.projects) {
    params.push(projectKey);
    if (components.length > 0) {
      params.push(components.map(viewGrantComponentKey));
      // Same comparison as matchesViewGrants (viewGrantComponentKey): NFC, trimmed, single-spaced, lower case.
      projectParts.push(`(project_key = $${params.length - 1} AND (cardinality(components) = 0 OR EXISTS (SELECT 1 FROM unnest(components) AS c WHERE lower(regexp_replace(normalize(btrim(c), NFC), '\\s+', ' ', 'g')) = ANY($${params.length}::text[]))))`);
    } else {
      projectParts.push(`project_key = $${params.length}`);
    }
  }
  if (projectParts.length > 0) {
    const conditions = [`(${projectParts.join(' OR ')})`];
    if (grants.createdAfter) {
      params.push(grants.createdAfter);
      // Created date = the Epic's Jira creation date (not kept in the row cache — read off its newest issues row).
      conditions.push(`(SELECT (i.jira_created_at AT TIME ZONE 'UTC')::date FROM issues i WHERE i.issue_key = epic_alert_row_cache.epic_key ORDER BY i.aggregated_at DESC LIMIT 1) > $${params.length}::date`);
    }
    if (grants.startAfter) {
      params.push(grants.startAfter);
      conditions.push(`NULLIF(LEFT(row_data->>'t1StartDate', 10), '')::date > $${params.length}::date`);
    }
    parts.push(`(${conditions.join(' AND ')})`);
  }
  return parts.length > 0 ? `(${parts.join(' OR ')})` : 'FALSE';
}

/** What Quản trị Epic LISTS: the real scope, plus the "Quyền xem" grants of a viewer whose scope is not everything. */
export function buildListScopeClause(scope: AccessScope, viewGrants: ViewGrants | null | undefined, params: unknown[]): string {
  const real = buildAccessScopeClause(scope, params);
  if (scope.sourceProjectKeys === null || !hasViewGrants(viewGrants)) return real;
  return `(${real} OR ${buildViewGrantClause(viewGrants, params)})`;
}

/** In-memory twin of buildAccessScopeClause, for code that already holds the rows (the TTM
 * Dashboard 2 cache builds every scope off one read of the table). Keep the two in sync. */
export function rowInAccessScope(scope: AccessScope, projectKey: string, components: readonly string[] | null): boolean {
  if (scope.sourceProjectKeys === null) return true;
  if (!scope.sourceProjectKeys.includes(projectKey)) return false;
  const narrowedComponents = scope.projectComponents.get(projectKey);
  if (!narrowedComponents || narrowedComponents.length === 0) return true;
  return (components ?? []).some((component) => narrowedComponents.includes(component));
}

/** Everything from EpicAlertRowCacheFilters except pagination — shared by the page query, its
 * COUNT, and the stat-widget aggregate, all of which must agree on exactly the same row set. */
export function buildFilterClause(scope: AccessScope, filters: EpicAlertRowCacheFilters, options: { ignoreHidden?: boolean; realScopeOnly?: boolean } = {}): WhereClause & { realScopeSql: string } {
  const params: unknown[] = [];
  // The real data scope first (its SQL is reused to tell view-only rows apart), then the "Quyền xem" grants unless
  // the caller counts something (stat widgets, TTM indexes: realScopeOnly).
  const realScopeSql = buildAccessScopeClause(scope, params);
  const withViewGrants = !options.realScopeOnly && scope.sourceProjectKeys !== null && hasViewGrants(filters.viewGrants);
  const clauses: string[] = [withViewGrants ? `(${realScopeSql} OR ${buildViewGrantClause(filters.viewGrants as ViewGrants, params)})` : realScopeSql];

  // Epic Mark: an Epic the VIEWER hid (Hide is personal — epic_hidden_by_users) is left out of their list unless a
  // Mark quick filter is on. The TTM index badges pass ignoreHidden — hiding an Epic never changes a metric.
  const viewerHidClause = () => {
    params.push(filters.viewerUserId ?? 0);
    return `EXISTS (SELECT 1 FROM epic_hidden_by_users h WHERE h.epic_key = epic_alert_row_cache.epic_key AND h.user_id = $${params.length})`;
  };
  if (filters.markFilter === 'HIDDEN') {
    clauses.push(viewerHidClause());
  } else if (filters.markFilter === 'MARKED' || filters.markFilter === 'MINE') {
    clauses.push('EXISTS (SELECT 1 FROM epic_comments c WHERE c.epic_key = epic_alert_row_cache.epic_key)');
    if (filters.markFilter === 'MARKED' && filters.markedPmSm && filters.markedPmSm.length > 0) {
      params.push(filters.markedPmSm);
      clauses.push(`owner_names && $${params.length}::text[]`);
    }
    if (filters.markFilter === 'MINE') {
      params.push(filters.viewerUserId ?? 0);
      clauses.push(`owner_names @> ARRAY[(SELECT SPLIT_PART(LOWER(u.email), '@', 1) FROM users u WHERE u.id = $${params.length})]`);
    }
  } else if (!options.ignoreHidden && filters.epicKeys === undefined) {
    clauses.push(`NOT ${viewerHidClause()}`);
  }

  // "Epic đã chuyển type" (REQ-20261202-10 follow-up): new_epic_type lives in row_data (see epic-alert-types.ts);
  // a set, non-empty value is a converted Epic. Combined AND with every other filter.
  if (filters.retyped) {
    clauses.push(`(row_data->>'newEpicType') IS NOT NULL AND (row_data->>'newEpicType') <> ''`);
  }

  if (filters.epicKeys !== undefined) {
    params.push(filters.epicKeys);
    clauses.push(`epic_key = ANY($${params.length}::text[])`);
  }
  if (filters.projectKeys && filters.projectKeys.length > 0) {
    params.push(filters.projectKeys);
    clauses.push(`project_key = ANY($${params.length}::text[])`);
  }
  if (filters.pmSm && filters.pmSm.length > 0) {
    params.push(filters.pmSm);
    // UNASSIGNED_PM_SM in the selection also lists the Epics no PM/SM is responsible for.
    clauses.push(filters.pmSm.includes(UNASSIGNED_PM_SM)
      ? `(owner_names && $${params.length}::text[] OR cardinality(owner_names) = 0)`
      : `owner_names && $${params.length}::text[]`);
  }
  if (filters.components && filters.components.length > 0) {
    params.push(filters.components);
    clauses.push(`components && $${params.length}::text[]`);
  }
  if (filters.epicTypes && filters.epicTypes.length > 0) {
    params.push(filters.epicTypes);
    clauses.push(`epic_type = ANY($${params.length}::text[])`);
  }
  if (filters.statuses && filters.statuses.length > 0) {
    params.push(filters.statuses);
    clauses.push(`current_status = ANY($${params.length}::text[])`);
  } else {
    clauses.push(`current_status !~* 'cancel'`);
  }
  if (filters.dataIssueOnly) {
    clauses.push('has_data_anomaly = TRUE');
  }
  if (filters.requestingUnits && filters.requestingUnits.length > 0) {
    params.push(filters.requestingUnits);
    clauses.push(`requesting_unit = ANY($${params.length}::text[])`);
  }
  if (filters.ruleGroups && filters.ruleGroups.length > 0) {
    params.push(filters.ruleGroups);
    clauses.push(`rule_group_name = ANY($${params.length}::text[])`);
  }
  if (filters.search) {
    params.push(`%${filters.search}%`);
    clauses.push(`(epic_key ILIKE $${params.length} OR epic_name ILIKE $${params.length})`);
  }
  const alertClauses = (filters.alertFilters ?? [])
    .map((alertFilter) => buildFieldFilterClause(alertFilter) ?? buildBadgeFilterClause(alertFilter, params))
    .filter((clause): clause is string => Boolean(clause));
  if (alertClauses.length > 0) clauses.push(`(${alertClauses.map((clause) => `(${clause})`).join(' OR ')})`);

  return { params, realScopeSql, sql: clauses.join(' AND ') };
}

/** Vietnam calendar date as "YYYY-MM-DD" text — comparable with the ISO date strings in row_data. */
const VN_TODAY_TEXT_SQL = "to_char((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, 'YYYY-MM-DD')";

/**
 * TTM Dashboard sub-link filters (2026-10-01) — plain field checks. Mirrors the first switch in
 * matchesAlertFilter / waitingGoliveBucket (epic-row-verdicts.ts) exactly; returns null for every
 * other filter value so buildBadgeFilterClause handles those.
 */
function buildFieldFilterClause(alertFilter: string | undefined): string | null {
  const hasR4g = "(row_data->>'r4gDate') IS NOT NULL";
  // "Epic ngoại lệ" / project Time to Market = N (row_data.ttmExclusion, see applyTtmExclusions) and Epics whose
  // Rule Group has no TTM-CNTT rule (badge CNTT_NO_RULE) — outside L02, so none of the funnel layers below it may
  // list them.
  const counted = "(row_data->>'ttmExclusion') IS NULL AND NOT (badge_codes @> ARRAY['CNTT_NO_RULE'])";
  const waiting = "badge_codes @> ARRAY['RELEASE_WAITING_GOLIVE']";
  const withinGrace = `(row_data->>'releaseGraceDeadline') IS NOT NULL AND ${VN_TODAY_TEXT_SQL} <= (row_data->>'releaseGraceDeadline')`;
  switch (alertFilter) {
    case 'FAIL_LATE_R4G': return `ttm_cntt_in_scope AND alert_level = 'FAIL' AND ${hasR4g}`;
    case 'FAIL_MISSING_R4G': return `ttm_cntt_in_scope AND alert_level = 'FAIL' AND NOT ${hasR4g}`;
    case 'IN_SCOPE_CNTT': return 'ttm_cntt_in_scope';
    case 'DATA_ANOMALY_IN_SCOPE': return `ttm_cntt_in_scope AND has_data_anomaly AND ${counted}`;
    case 'MISSING_R4G_IN_SCOPE': return `ttm_cntt_in_scope AND NOT has_data_anomaly AND NOT ${hasR4g} AND ${counted}`;
    case 'TTM_ELIGIBLE_IN_SCOPE': return `ttm_cntt_in_scope AND ${hasR4g} AND NOT has_data_anomaly AND ${counted}`;
    case 'TTM_COUNTED_IN_SCOPE': return `ttm_cntt_in_scope AND current_status !~* 'cancel' AND ${counted}`;
    case 'TTM_BLACK_LISTED': return "ttm_cntt_in_scope AND current_status !~* 'cancel' AND row_data->>'ttmExclusion' = 'BLACK_LISTED'";
    case 'TTM_PROJECT_NON_TTM': return "ttm_cntt_in_scope AND current_status !~* 'cancel' AND row_data->>'ttmExclusion' = 'PROJECT_NON_TTM'";
    case 'TTM_NO_CNTT_RULE': return "ttm_cntt_in_scope AND current_status !~* 'cancel' AND (row_data->>'ttmExclusion') IS NULL AND badge_codes @> ARRAY['CNTT_NO_RULE']";
    case 'WAITING_GOLIVE_MISSING_R4G': return `${waiting} AND NOT ${hasR4g}`;
    case 'WAITING_GOLIVE_WITHIN_GRACE': return `${waiting} AND ${hasR4g} AND (${withinGrace})`;
    case 'WAITING_GOLIVE_OVERDUE': return `${waiting} AND ${hasR4g} AND NOT (${withinGrace})`;
    default: break;
  }
  // TTM Dashboard 2 funnel leaves — SQL twin of ttmFunnelBucket (epic-row-verdicts.ts), which also
  // excludes Cancelled rows on its own (not just via the default status filter).
  const clean = "current_status !~* 'cancel' AND NOT has_data_anomaly";
  const inScopeR4g = `${clean} AND ${counted} AND ttm_cntt_in_scope AND ${hasR4g}`;
  const inScopeNoR4g = `${clean} AND ${counted} AND ttm_cntt_in_scope AND NOT ${hasR4g}`;
  // isTtmIndexPass: the TTM_PASS index flag.
  const pass = "index_flags @> ARRAY['TTM_PASS']";
  switch (alertFilter) {
    case 'TTM_PASS_IN_SCOPE': return `${inScopeR4g} AND ${pass}`;
    case 'TTM_LATE_IN_SCOPE': return `${inScopeR4g} AND NOT (${pass}) AND alert_level = 'FAIL'`;
    case 'TTM_NOT_SCORED_IN_SCOPE': return `${inScopeR4g} AND NOT (${pass}) AND alert_level IS DISTINCT FROM 'FAIL'`;
    case 'OVERDUE_MISSING_R4G_IN_SCOPE': return `${inScopeNoR4g} AND alert_level = 'FAIL'`;
    case 'WITHIN_TARGET_MISSING_R4G': return `${inScopeNoR4g} AND alert_level IS DISTINCT FROM 'FAIL'`;
    case 'OUT_OF_SCOPE_NO_ANOMALY': return `${clean} AND NOT ttm_cntt_in_scope`;
    default: return null;
  }
}

/** A "Nhận xét" filter value is a set of badge codes (FILTER_PRESETS); a value with
 * no preset (e.g. the removed "Cảnh báo sớm") matches nothing. */
function buildBadgeFilterClause(alertFilter: string | undefined, params: unknown[]): string | null {
  if (!alertFilter) return null;
  const badges = FILTER_PRESETS[alertFilter];
  if (!badges?.length) return 'FALSE';
  params.push([...badges]);
  return `badge_codes && $${params.length}::text[]`;
}

const ORDER_BY = `${LIST_GROUP_RANK_SQL} ASC, has_data_anomaly ASC, alert_rank ASC, remaining_working_days_rank ASC, epic_key ASC`;
/** "Quản trị Epic" list (owner 2026-11-10): T0 newest, then T1 newest, then Epic A→Z — see compareEpicListRows. */
const EPIC_LIST_ORDER_BY = EPIC_LIST_ORDER_SQL;

export async function queryEpicAlertRowCachePage(
  scope: AccessScope,
  filters: EpicAlertRowCacheFilters,
  page: number,
  pageSize: number,
): Promise<EpicAlertRowCachePage> {
  const { sql: whereSql, params, realScopeSql } = buildFilterClause(scope, filters);
  const countResult = await pool.query<{ n: string }>(`SELECT count(*)::text AS n FROM epic_alert_row_cache WHERE ${whereSql};`, params);
  const totalCount = Number(countResult.rows[0]?.n ?? 0);

  const pageParams = [...params, pageSize, (Math.max(1, page) - 1) * pageSize];
  const rowsResult = await pool.query<{ rowData: EpicAlertRowPhased; computedAt: string; sourceImportBatchId: number | null; viewOnly: boolean }>(
    `
    SELECT row_data AS "rowData", computed_at::text AS "computedAt", source_import_batch_id AS "sourceImportBatchId",
           NOT ${realScopeSql} AS "viewOnly"
    FROM epic_alert_row_cache
    WHERE ${whereSql}
    ORDER BY ${EPIC_LIST_ORDER_BY}
    LIMIT $${pageParams.length - 1} OFFSET $${pageParams.length};
    `,
    pageParams,
  );

  return {
    rows: rowsResult.rows.map((row) => (row.viewOnly ? { ...row.rowData, viewOnly: true } : row.rowData)),
    totalCount,
    computedAt: rowsResult.rows[0]?.computedAt ?? null,
    sourceImportBatchId: rowsResult.rows[0]?.sourceImportBatchId ?? null,
  };
}

/** statCounts widgets — computed over the filtered set (same WHERE as the page query), not just
 * the current page, matching the client's previous filteredRows-based computation exactly. */
export async function queryEpicAlertStatCounts(scope: AccessScope, filters: EpicAlertRowCacheFilters): Promise<EpicAlertStatCounts> {
  // "Quyền xem" Epics are listed but never counted (owner 2026-11-01).
  const { sql: whereSql, params } = buildFilterClause(scope, filters, { realScopeOnly: true });
  const result = await pool.query<{
    dataIssue: string; failCntt: string; failE2e: string; late: string; pending: string; todo: string;
  }>(
    `
    SELECT
      count(*) FILTER (WHERE has_data_anomaly)::text AS "dataIssue",
      count(*) FILTER (WHERE ttm_cntt_in_scope AND alert_level = 'FAIL')::text AS "failCntt",
      count(*) FILTER (WHERE ttm_e2e_alert_level = 'FAIL')::text AS "failE2e",
      count(*) FILTER (WHERE ttm_cntt_in_scope AND alert_level = 'LATE')::text AS "late",
      count(*) FILTER (WHERE UPPER(TRIM(current_status)) = 'PENDING')::text AS "pending",
      count(*) FILTER (WHERE UPPER(TRIM(current_status)) = 'TO DO')::text AS "todo"
    FROM epic_alert_row_cache WHERE ${whereSql};
    `,
    params,
  );
  const row = result.rows[0];
  return {
    dataIssue: Number(row?.dataIssue ?? 0),
    failCntt: Number(row?.failCntt ?? 0),
    failE2e: Number(row?.failE2e ?? 0),
    late: Number(row?.late ?? 0),
    pending: Number(row?.pending ?? 0),
    todo: Number(row?.todo ?? 0),
  };
}

/** TTM-CNTT (QLDA) / TTM-CNTT (QA) over exactly the Epic set the "Quản trị Epic" table is showing —
 * same WHERE as the page query (access scope + every toolbar filter), so the header badges move
 * with the table's data scope instead of staying fixed to the viewer's whole permitted scope. Same
 * ratio as summarizeTtmCntt/summarizeQaIndex (ttm-cntt-qa.ts), computed as a SQL aggregate instead
 * of hydrating rows into JS. Cancelled Epics never count, even when the Status filter includes them;
 * neither do "Epic ngoại lệ" / non-TTM-project Epics (scoring: their index_flags are already empty). */
export async function queryTtmCnttIndexes(scope: AccessScope, filters: EpicAlertRowCacheFilters): Promise<{ ttm: TtmCnttSummary; qa: TtmCnttSummary }> {
  const { sql: accessClause, params } = buildFilterClause(scope, filters, { ignoreHidden: true, realScopeOnly: true });
  return queryScoringIndexPm(accessClause, params);
}

/** TTM-/QA-Index counts straight from each Epic's index_flags (scoring/select.ts
 * indexFlagsOf) — "Đạt" is exactly the "Đạt TTM-CNTT" badge (decision D1). */
async function queryScoringIndexPm(accessClause: string, params: unknown[]): Promise<{ ttm: TtmCnttSummary; qa: TtmCnttSummary }> {
  const count = (flag: string) => `count(*) FILTER (WHERE index_flags @> ARRAY['${flag}'])::text AS "${flag}"`;
  const flags = ['TTM_COUNTED', 'TTM_ELIGIBLE', 'TTM_PASS', 'TTM_FAIL', 'QA_COUNTED', 'QA_ELIGIBLE', 'QA_PASS', 'QA_FAIL'];
  const result = await pool.query<Record<string, string>>(`SELECT ${flags.map(count).join(', ')} FROM epic_alert_row_cache WHERE ${accessClause};`, params);
  const row = result.rows[0] ?? {};
  const n = (flag: string) => Number(row[flag] ?? 0);
  return {
    ttm: summarizeTtmCnttFromCounts(n('TTM_ELIGIBLE'), n('TTM_PASS'), n('TTM_FAIL'), n('TTM_COUNTED')),
    qa: summarizeTtmCnttFromCounts(n('QA_ELIGIBLE'), n('QA_PASS'), n('QA_FAIL'), n('QA_COUNTED')),
  };
}

export interface EpicAlertFilterOptions {
  domainProjectKeys: Record<string, string[]>;
  pmSmNames: string[];
  projectKeys: string[];
  requestingUnits: string[];
  ruleGroups: string[];
  statuses: string[];
}

/** Distinct values for every toolbar filter dropdown (Project/PM-SM/Status/Requesting Unit/Domain),
 * over the viewer's FULL access scope — not just whatever page is currently on screen. Needed
 * because the paged query (queryEpicAlertRowCachePage) only ever returns one page of rows, unlike
 * the old client-side-everything model where the dropdowns could just read straight off `rows`. */
export async function queryEpicAlertFilterOptions(scope: AccessScope, viewGrants?: ViewGrants | null): Promise<EpicAlertFilterOptions> {
  const params: unknown[] = [];
  // The dropdowns offer what the list can show — "Quyền xem" Epics included.
  const accessClause = buildListScopeClause(scope, viewGrants, params);
  const result = await pool.query<{
    projectKey: string; status: string; requestingUnit: string | null; domainName: string | null; ownerNames: string[]; ruleGroupName: string | null;
  }>(
    `SELECT project_key AS "projectKey", current_status AS status, requesting_unit AS "requestingUnit", row_data->>'domainName' AS "domainName", owner_names AS "ownerNames", rule_group_name AS "ruleGroupName" FROM epic_alert_row_cache WHERE ${accessClause};`,
    params,
  );
  const projectKeys = new Set<string>();
  const pmSmNames = new Set<string>();
  let hasUnassignedEpic = false;
  const statuses = new Set<string>();
  const requestingUnits = new Set<string>();
  const ruleGroups = new Set<string>();
  const domainProjectKeys: Record<string, Set<string>> = {};
  for (const row of result.rows) {
    if (row.projectKey) projectKeys.add(row.projectKey);
    if (row.status) statuses.add(row.status);
    if (row.requestingUnit) requestingUnits.add(row.requestingUnit);
    if (row.ruleGroupName) ruleGroups.add(row.ruleGroupName);
    for (const name of row.ownerNames ?? []) pmSmNames.add(name);
    if ((row.ownerNames ?? []).length === 0) hasUnassignedEpic = true;
    if (row.domainName && row.projectKey) {
      (domainProjectKeys[row.domainName] ??= new Set()).add(row.projectKey);
    }
  }
  return {
    domainProjectKeys: Object.fromEntries(Object.entries(domainProjectKeys).map(([domain, keys]) => [domain, [...keys].sort()])),
    // Last in the list, and only when some Epic in scope has no PM/SM at all.
    pmSmNames: [...[...pmSmNames].sort((a, b) => a.localeCompare(b, 'vi')), ...(hasUnassignedEpic ? [UNASSIGNED_PM_SM] : [])],
    projectKeys: [...projectKeys].sort(),
    requestingUnits: [...requestingUnits].sort((a, b) => a.localeCompare(b, 'vi')),
    ruleGroups: [...ruleGroups].sort((a, b) => a.localeCompare(b, 'vi')),
    statuses: [...statuses].sort(compareWorkflowStatus),
  };
}

/** TTM Dashboard's full row set — every non-cancelled Epic in the viewer's access scope (the
 * dashboard drops Cancelled everywhere, and filters/aggregates the rest client-side), already
 * slimmed to DashboardEpicRow in SQL so the unused bulk of row_data never leaves the database. */
export async function queryDashboardEpicRows(
  scope: AccessScope,
  options: { includeCancelled?: boolean; needsNormalizationOnly?: boolean; viewGrants?: ViewGrants | null } = {},
): Promise<DashboardEpicRow[]> {
  const params: unknown[] = [];
  // The real data scope first; when the caller opts in with "Quyền xem" grants (TTM Dashboard 2 'Của tôi'
  // for a viewer with an empty real scope, REQ-20261210-02), widen to real OR view-grant Epics. This is the
  // same buildListScopeClause shape, applied to the dashboard read. Other callers (Chuẩn hoá dữ liệu, etc.)
  // pass no grants and keep the real scope only.
  const accessClause = hasViewGrants(options.viewGrants)
    ? `(${buildAccessScopeClause(scope, params)} OR ${buildViewGrantClause(options.viewGrants as ViewGrants, params)})`
    : buildAccessScopeClause(scope, params);
  // "Chuẩn hoá dữ liệu": only the Epics that can be in one of its panels — a "Sai lệch dữ liệu" Epic
  // (has_data_anomaly, either display engine) or one carrying a badge the screen lists without it being
  // a violation. A superset on purpose (badge_codes also holds the shadow scorecard under the legacy
  // engine): the screen decides panel membership itself, this only keeps the other Epics in the database.
  let normalizationClause = '';
  if (options.needsNormalizationOnly) {
    params.push([...NORMALIZATION_BADGE_CODES]);
    // + the Epics of "Epic thay đổi dữ liệu" (derived table epic_field_changes, 2026-11-11).
    normalizationClause = ` AND (has_data_anomaly OR badge_codes && $${params.length}::text[] OR epic_key IN (SELECT epic_key FROM epic_field_changes))`;
  }
  const fieldsSql = DASHBOARD_EPIC_ROW_KEYS.map((key) => `'${key}', row_data->'${key}'`).join(', ');
  const result = await pool.query<{ row: DashboardEpicRow }>(
    `
    SELECT jsonb_build_object(
      ${fieldsSql},
      'stages', jsonb_build_object(
        'design', jsonb_build_object('isCurrentStage', row_data#>'{stages,design,isCurrentStage}'),
        'r4golive', jsonb_build_object('isCurrentStage', row_data#>'{stages,r4golive,isCurrentStage}'),
        'release', jsonb_build_object('isDone', row_data#>'{stages,release,isDone}')
      )
    ) AS row
    FROM epic_alert_row_cache
    WHERE ${accessClause}${options.includeCancelled ? '' : " AND current_status !~* 'cancel'"}${normalizationClause}
    ORDER BY ${ORDER_BY};
    `,
    params,
  );
  return result.rows.map((row) => row.row);
}

export async function getEpicAlertRowCacheMeta(): Promise<{ computedAt: string | null; hasCache: boolean }> {
  const result = await pool.query<{ computedAt: string }>('SELECT computed_at::text AS "computedAt" FROM epic_alert_row_cache ORDER BY computed_at DESC LIMIT 1;');
  return { computedAt: result.rows[0]?.computedAt ?? null, hasCache: result.rows.length > 0 };
}
