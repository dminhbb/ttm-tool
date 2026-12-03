import { NextRequest, NextResponse } from 'next/server';
import { AuthError, requireUser } from '@/lib/auth-service';
import { getEpicAlertRowsForDisplay } from '@/lib/epic-alert-rows-service';
import { parseEpicAlertFiltersFromSearchParams } from '@/lib/epic-alert-filter-params';
import { getTtmScopeConfig } from '@/lib/ttm-scope-config-service';
import { resolveViewAsTarget } from '@/lib/view-as-user-service';
import { resolveViewGrants } from '@/lib/user-view-grants-service';
import { fetchEpicAlertHeaderContext, type AccessScope } from '@/lib/epic-alert-service';
import type { EpicAlertRowCacheFilters } from '@/lib/epic-alert-row-cache-query-service';
import { buildFilterClause, getEpicAlertRowCacheMeta } from '@/lib/epic-alert-row-cache-query-service';
import { filterFullModeRows, type FullModeFilterOptions } from '@/lib/epic-row-export';
import type { EpicAlertRowExport } from '@/lib/epic-row-export';
import { ALERT_FILTER_VALUES } from '@/lib/epic-row-verdicts';
import type { AlertFilterValue } from '@/lib/epic-row-verdicts';
import { getJiraSettings } from '@/lib/jira-settings-service';
import { getNewFailEpicKeys } from '@/lib/ttm-dashboard-trend-service';
import { applyEpicMarks, loadEpicMarkSummaries } from '@/lib/epic-mark-service';
import pool from '@/lib/db';

function authError(error: unknown): NextResponse | null {
  if (error instanceof AuthError) {
    return NextResponse.json({ error: error.code === 'FORBIDDEN' ? 'Bạn không có quyền xem màn hình này.' : 'Chưa đăng nhập.' }, { status: error.code === 'FORBIDDEN' ? 403 : 401 });
  }
  return null;
}

/** The export covers 1 to 3 projects (owner REQ-20261126-01) — same limit as the button on Quản trị Epic. */
const EXPORT_MAX_PROJECTS = 3;

/** Same toolbar-filter parsing as the Quản trị Epic list API (parseCacheFilters), reproduced here so
 * the export endpoint can reuse the cache query's SQL WHERE without importing the screen route. */
function parseCacheFilters(searchParams: URLSearchParams, viewerUserId: number): EpicAlertRowCacheFilters {
  const csv = (key: string) => {
    const raw = searchParams.get(key);
    return raw ? raw.split(',').map((value) => value.trim()).filter(Boolean) : undefined;
  };
  return {
    projectKeys: csv('projectKeys'),
    pmSm: csv('pmSm'),
    components: csv('components'),
    alertFilters: csv('alertFilter'),
    epicTypes: csv('epicType'),
    statuses: csv('statuses'),
    dataIssueOnly: searchParams.get('dataIssueOnly') === '1',
    requestingUnits: searchParams.getAll('requestingUnit').map((value) => value.trim()).filter(Boolean),
    ruleGroups: searchParams.getAll('ruleGroup').map((value) => value.trim()).filter(Boolean),
    search: searchParams.get('search') || undefined,
    markFilter: ['HIDDEN', 'MARKED', 'MINE'].includes(searchParams.get('markFilter') ?? '') ? (searchParams.get('markFilter') as 'HIDDEN' | 'MARKED' | 'MINE') : undefined,
    markedPmSm: csv('markedPmSm'),
    retyped: searchParams.get('retyped') === '1',
    viewerUserId,
  };
}

/** Same no-op-scope-drop as the list route, so an export of the default scope stays on the cache path. */
async function dropNoOpTtmScopeOverride(filters: ReturnType<typeof parseEpicAlertFiltersFromSearchParams>): Promise<ReturnType<typeof parseEpicAlertFiltersFromSearchParams>> {
  const keys = ['ttmScopeCnttFrom', 'ttmScopeCnttTo', 'ttmScopeQaFrom', 'ttmScopeQaTo'] as const;
  if (keys.every((key) => filters[key] === undefined)) return filters;
  const defaults = await getTtmScopeConfig();
  const defaultByKey = { ttmScopeCnttFrom: defaults.cnttFrom, ttmScopeCnttTo: defaults.cnttTo, ttmScopeQaFrom: defaults.qaFrom, ttmScopeQaTo: defaults.qaTo };
  const matchesDefault = keys.every((key) => filters[key] === undefined || (filters[key] || null) === (defaultByKey[key] || null));
  if (!matchesDefault) return filters;
  return { ...filters, ttmScopeCnttFrom: undefined, ttmScopeCnttTo: undefined, ttmScopeQaFrom: undefined, ttmScopeQaTo: undefined };
}

/** The viewer's name as it appears in an Epic's PM/SM list (e-mail local part) — for "My assigned epics". */
async function viewerOwnerName(userId: number): Promise<string> {
  const result = await pool.query<{ name: string }>(`SELECT SPLIT_PART(LOWER(email), '@', 1) AS name FROM users WHERE id = $1;`, [userId]);
  return result.rows[0]?.name ?? '';
}

/** Facts the row cache does not carry, read from the Epic's newest version in issues: Epic_Real_Start_Date ("Actual Start
 * date") and the raw Loại yêu cầu (issues.request_type — the "Loại Epic" export column, owner 2026-11-26). With
 * `asOfDate` the version in force AT that date is read, like the rows themselves (AGENTS.md "History of issues"). */
interface IssueExportFacts { epicRealStartDate: string | null; requestType: string | null }

async function loadIssueExportFacts(epicKeys: readonly string[], asOfDate: string | null): Promise<Map<string, IssueExportFacts>> {
  if (epicKeys.length === 0) return new Map();
  const result = await pool.query<{ issueKey: string } & IssueExportFacts>(
    `SELECT DISTINCT ON (issue_key) issue_key AS "issueKey", epic_real_start_date::text AS "epicRealStartDate",
            NULLIF(request_type, '') AS "requestType"
     FROM issues
     WHERE issue_key = ANY($1) AND ($2::date IS NULL OR aggregated_at::date <= $2::date)
     ORDER BY issue_key, aggregated_at DESC`,
    [epicKeys, asOfDate],
  );
  return new Map(result.rows.map((row) => [row.issueKey, { epicRealStartDate: row.epicRealStartDate, requestType: row.requestType }]));
}

/** Cache-backed (paged) path: the full filtered set, unpaginated, each row enriched with its latest
 * Epic_Real_Start_Date. Reuses buildFilterClause so the export set matches the screen's filter. */
async function queryAllCachedRows(
  scope: AccessScope,
  filters: EpicAlertRowCacheFilters,
): Promise<EpicAlertRowExport[]> {
  const { sql: whereSql, params, realScopeSql } = buildFilterClause(scope, filters);
  const result = await pool.query<{ rowData: unknown; epicRealStartDate: string | null; requestType: string | null; viewOnly: boolean }>(
    `
    SELECT row_data AS "rowData",
           latest."epicRealStartDate",
           latest."requestType",
           NOT (${realScopeSql}) AS "viewOnly"
    FROM epic_alert_row_cache
    LEFT JOIN LATERAL (
      SELECT i.epic_real_start_date::text AS "epicRealStartDate", NULLIF(i.request_type, '') AS "requestType"
      FROM issues i
      WHERE i.issue_key = epic_alert_row_cache.epic_key
        -- Same layer as the cached row: only the issues version in force when the cache was computed, so
        -- Loại Epic / Actual Start date never mix a newer import layer into a still-stale cache row.
        AND i.aggregated_at <= epic_alert_row_cache.computed_at
      ORDER BY i.aggregated_at DESC LIMIT 1
    ) latest ON TRUE
    WHERE ${whereSql}
    `,
    params,
  );
  return result.rows.map((row) => {
    const data = row.rowData as EpicAlertRowExport;
    const facts = { epicRealStartDate: row.epicRealStartDate, requestType: row.requestType };
    return row.viewOnly ? { ...data, viewOnly: true, ...facts } : { ...data, ...facts };
  });
}

/** Builds FullModeFilterOptions from the toolbar search params — a pure twin of the screen's filters. */
function fullModeOptions(searchParams: URLSearchParams, viewerOwner: string): FullModeFilterOptions {
  const csv = (key: string) => (searchParams.get(key)?.split(',').map((value) => value.trim()).filter(Boolean) ?? []);
  const markFilter = (['HIDDEN', 'MARKED', 'MINE'] as const).includes(searchParams.get('markFilter') as never)
    ? (searchParams.get('markFilter') as 'HIDDEN' | 'MARKED' | 'MINE')
    : null;
  const alertFilters = csv('alertFilter').filter((value): value is AlertFilterValue => ALERT_FILTER_VALUES.has(value as AlertFilterValue));
  return {
    projectFilters: csv('projectKeys'),
    pmSmFilters: csv('pmSm'),
    componentFilters: csv('components'),
    alertFilters,
    typeFilters: csv('epicType'),
    statusFilters: csv('statuses'),
    dataIssueFilter: searchParams.get('dataIssueOnly') === '1',
    requestingUnitFilters: searchParams.getAll('requestingUnit').map((value) => value.trim()).filter(Boolean),
    ruleGroupFilters: searchParams.getAll('ruleGroup').map((value) => value.trim()).filter(Boolean),
    search: searchParams.get('search') || '',
    markFilter,
    retyped: searchParams.get('retyped') === '1',
    markedPmSmFilters: csv('markedPmSm'),
    viewerOwnerName: viewerOwner,
  };
}

export async function GET(request: NextRequest) {
  try {
    const actor = await requireUser(request);
    const searchParams = request.nextUrl.searchParams;
    // Same rule as the "Xuất Dữ Liệu" button (1–3 projects), enforced here too so a direct call cannot dump the whole scope.
    const exportProjectCount = (searchParams.get('projectKeys') ?? '').split(',').map((value) => value.trim()).filter(Boolean).length;
    if (exportProjectCount < 1 || exportProjectCount > EXPORT_MAX_PROJECTS) {
      return NextResponse.json({ error: `Chọn từ 1 đến ${EXPORT_MAX_PROJECTS} dự án để xuất dữ liệu.` }, { status: 400 });
    }
    const { userId, role } = await resolveViewAsTarget(actor, searchParams.get('viewAsUserId'));
    const parsedFilters = await dropNoOpTtmScopeOverride(parseEpicAlertFiltersFromSearchParams(searchParams));
    const viewGrants = await resolveViewGrants(userId, role);
    const filters = { ...parsedFilters, viewGrants };

    const usesAdvancedFilter = Boolean(
      filters.asOfDate || filters.createdDateFrom || filters.startDateFrom || filters.dueDateFrom
      || filters.ttmScopeCnttFrom !== undefined || filters.ttmScopeCnttTo !== undefined
      || filters.ttmScopeQaFrom !== undefined || filters.ttmScopeQaTo !== undefined,
    );

    // Same choice as the list route: the cache only when no advanced filter is on AND it has been built; else live rows.
    const cacheMeta = usesAdvancedFilter ? null : await getEpicAlertRowCacheMeta();
    // Drill-down of the dashboard ticker "Fail TTM-CNTT tăng": only its new Fail Epics (an unknown scope key lists nothing).
    const newFailScope = searchParams.get('newFailScope');
    const newFailKeys = newFailScope ? (await getNewFailEpicKeys(newFailScope)) ?? [] : null;

    let rows: EpicAlertRowExport[];
    if (cacheMeta?.hasCache) {
      const header = await fetchEpicAlertHeaderContext(userId, role);
      const cacheFilters = { ...parseCacheFilters(searchParams, userId), viewGrants };
      if (newFailKeys) cacheFilters.epicKeys = newFailKeys;
      rows = await queryAllCachedRows(header.scope, cacheFilters);
    } else {
      const fullData = await getEpicAlertRowsForDisplay(userId, role, filters);
      // Stamp Epic Marks (comments / the viewer's own Hide) BEFORE filtering, because the Mark quick
      // filters (Hidden/MARKED/MINE) read them — exactly what the list route does before the browser filters.
      const newFailSet = newFailKeys ? new Set(newFailKeys) : null;
      const listRows = newFailSet ? fullData.rows.filter((row) => newFailSet.has(row.epicKey)) : fullData.rows;
      const marks = await loadEpicMarkSummaries(listRows.map((row) => row.epicKey), userId);
      const markedRows = applyEpicMarks(listRows, marks);
      const filtered = filterFullModeRows(markedRows, fullModeOptions(searchParams, await viewerOwnerName(userId)));
      const facts = await loadIssueExportFacts(filtered.map((row) => row.epicKey), filters.asOfDate?.slice(0, 10) ?? null);
      rows = filtered.map((row) => ({ ...row, epicRealStartDate: facts.get(row.epicKey)?.epicRealStartDate ?? null, requestType: facts.get(row.epicKey)?.requestType ?? null }));
    }

    const [jiraSettings] = await Promise.all([getJiraSettings()]);
    const projectNames = [...new Set(rows.map((row) => row.projectName || row.projectKey))].sort((a, b) => a.localeCompare(b, 'vi', { sensitivity: 'base' }));
    const exportedAt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
    const dataLayerDate = rows[0]?.dataLayerDate ?? null;

    return NextResponse.json({
      rows,
      viewIssueBaseUrl: jiraSettings.viewIssueBaseUrl,
      exportedAt,
      projectNames,
      dataLayerDate,
    });
  } catch (error: unknown) {
    console.error('API Error in epic-alerts-15/export route:', error);
    // The server log keeps the detail; the browser only gets a generic message (no SQL / internal error text).
    return authError(error) ?? NextResponse.json({ error: 'Lỗi hệ thống khi xuất dữ liệu Quản trị Epic.' }, { status: 500 });
  }
}
