import pool from '@/lib/db';
import {
  EPIC_ISSUE_TYPES_SQL,
  LATEST_ISSUES_CTE,
  RESOLVED_DESCENDANTS_CTE,
  STORIES_CTE,
  STORY_ISSUE_TYPES_SQL,
} from '@/lib/issue-resolution-sql';
import type { DataReviewChildrenResponse, DataReviewIssue } from '@/lib/data-review-types';
import { isEpicBlackListed } from '@/lib/black-listed-epic-service';
import type { EpicAlertRowPhased } from '@/lib/epic-alert-types';
import { matchesAlertFilter } from '@/lib/epic-row-verdicts';

/**
 * Canonical row shape + mapper for every Epic Browser query (this file, and data-review-service.ts
 * which composes on top of it) — one place defining what a browsable issue looks like.
 */
export interface DataReviewIssueRow {
  aggregatedAt?: string;
  actualStartDate?: string | null;
  assignee: string | null;
  dueDate: string | null;
  hasChildren?: boolean;
  id: number;
  issueKey: string;
  issueType: string;
  jiraId: string | number;
  project: string | null;
  r4gDate: string | null;
  role?: string | null;
  startDate: string | null;
  status: string;
  summary: string;
}

export function toIssue(row: DataReviewIssueRow): DataReviewIssue {
  return {
    actualStartDate: row.actualStartDate ?? null,
    assignee: row.assignee ?? '',
    dataLayerDate: row.aggregatedAt ?? null,
    dueDate: row.dueDate,
    hasChildren: row.hasChildren ?? false,
    id: row.id,
    issueKey: row.issueKey,
    issueType: row.issueType,
    jiraId: String(row.jiraId),
    project: row.project ?? '',
    r4gDate: row.r4gDate,
    role: row.role || '-',
    startDate: row.startDate,
    status: row.status,
    summary: row.summary,
  };
}

/** LEFT JOIN + SELECT expression resolving an issue's team role from issue_type_role_mapping
 * ("Quản lý Issue Type" in Quản lý chung), "-" when its issue type isn't mapped. `alias` is the
 * table/CTE alias exposing an `issue_type` column in the query this is spliced into. */
function roleJoin(alias: string): string {
  return `LEFT JOIN issue_type_role_mapping itrm_${alias} ON UPPER(itrm_${alias}.issue_type) = UPPER(${alias}.issue_type)`;
}

/**
 * Resolves a single Epic (by key) to its latest known state, for browsing it directly without a
 * batch context — e.g. clicking an Epic Key on "Quản trị Epic" to open the Epic Browser popup.
 * Cross-batch, same as everywhere else (see issue-resolution-sql.ts). `hasChildren` counts both
 * Stories AND the Epic's own direct Subtasks (no parent Story — see EPIC_LEVEL_SUBTASKS_PREDICATE
 * below), so an Epic with only direct BA subtasks still shows as expandable.
 */
export async function getEpicBrowserRoot(epicKey: string): Promise<DataReviewIssue | null> {
  const result = await pool.query<DataReviewIssueRow>(`
    SELECT
      li.id, li.jira_id AS "jiraId", li.issue_key AS "issueKey", li.issue_type AS "issueType",
      li.current_status AS status, li.start_date::text AS "startDate", li.r4g_date::text AS "r4gDate",
      li.due_date::text AS "dueDate", li.issue_name AS summary, li.assignee_name AS assignee,
      li.aggregated_at::text AS "aggregatedAt", li.epic_real_start_date::text AS "actualStartDate",
      COALESCE(itrm_li.team_role, '-') AS role,
      COALESCE(
        NULLIF(li.project_key, ''),
        NULLIF(SPLIT_PART(li.issue_key, '-', 1), ''),
        ''
      ) AS project,
      (
        (li.epic_stories IS NOT NULL AND array_length(li.epic_stories, 1) > 0)
        OR EXISTS (
          SELECT 1 FROM issues child
          WHERE (child.epic_key = li.issue_key OR child.parent_key = li.issue_key OR child.parent_key = li.jira_id::text)
          LIMIT 1
        )
      ) AS "hasChildren"
    FROM issues li
    ${roleJoin('li')}
    WHERE li.issue_key = $1 AND UPPER(li.issue_type) IN (${EPIC_ISSUE_TYPES_SQL})
    ORDER BY li.aggregated_at DESC
    LIMIT 1;
  `, [epicKey]);
  return result.rows[0] ? toIssue(result.rows[0]) : null;
}

/**
 * Children (Stories + the Epic's own direct Subtasks under an Epic; Subtasks under a Story)
 * resolve from each issue's latest known state across the FULL accumulated history, not just rows
 * sharing the parent's batch — daily incremental imports mean an Epic's Stories/Subtasks are very
 * often confirmed in a different day's batch than the Epic itself.
 *
 * Core logic: an Epic's Stories and a Story's Subtasks are keyed off the parent's own
 * `epic_stories`/`story_subtasks` list (set by the Py Jira API adapter) — each key resolved to
 * that issue's own latest known row (which is exactly the "layer fallback": a key not touched in
 * the newest batch simply keeps showing its last known state, since latest_issues always picks
 * the highest aggregated_at per issue_key regardless of batch). Epics/Stories imported before
 * these list columns existed (null/empty) fall back to the previous reverse-lookup
 * (`epic_key`/`parent_key` matching, via RESOLVED_DESCENDANTS_CTE) — unioned in rather than
 * gated on emptiness, so a partially-populated list never silently drops an issue the reverse
 * lookup would have found.
 *
 * `level: 'stories'` also includes the Epic's own direct Subtasks (no parent Story) as siblings
 * of the Stories, at the same tree depth — they ARE the Epic's direct children, just not
 * Story-typed. The frontend (EpicBrowser.tsx) picks the row's icon from its real `issueType`
 * rather than tree depth, so this renders correctly.
 */
export async function getEpicBrowserChildren(
  parentId: number,
  level: 'stories' | 'subtasks',
): Promise<DataReviewChildrenResponse> {
  const parent = await pool.query<{ issueKey: string; jiraId: string }>(
    'SELECT issue_key AS "issueKey", jira_id::text AS "jiraId" FROM issues WHERE id = $1 LIMIT 1;',
    [parentId],
  );
  if (parent.rows.length === 0) return { items: [] };
  const { issueKey, jiraId } = parent.rows[0];

  const childrenCte = level === 'stories'
    ? `
      children AS (
        SELECT li.* FROM latest_issues p
        CROSS JOIN LATERAL unnest(COALESCE(p.epic_stories, '{}')) AS story_key
        JOIN latest_issues li ON li.issue_key = story_key
        WHERE p.issue_key = $1 AND UPPER(li.issue_type) IN (${STORY_ISSUE_TYPES_SQL})
        UNION
        SELECT d.id, d.issue_key, d.issue_type, d.current_status, d.epic_key, d.parent_key, d.jira_id,
          d.issue_name, d.assignee_name, d.start_date, d.r4g_date, d.due_date,
          d.epic_stories, d.story_subtasks, d.components, d.source_import_batch_id, d.aggregated_at
        FROM descendants d
        WHERE d.resolved_epic_key = $1 AND UPPER(d.issue_type) IN (${STORY_ISSUE_TYPES_SQL})
        UNION
        SELECT d.id, d.issue_key, d.issue_type, d.current_status, d.epic_key, d.parent_key, d.jira_id,
          d.issue_name, d.assignee_name, d.start_date, d.r4g_date, d.due_date,
          d.epic_stories, d.story_subtasks, d.components, d.source_import_batch_id, d.aggregated_at
        FROM descendants d
        WHERE d.resolved_epic_key = $1
          AND UPPER(d.issue_type) NOT IN (${STORY_ISSUE_TYPES_SQL})
          AND (d.parent_key IS NULL OR d.parent_key = '')
      )
    `
    : `
      children AS (
        SELECT li.* FROM latest_issues p
        CROSS JOIN LATERAL unnest(COALESCE(p.story_subtasks, '{}')) AS subtask_key
        JOIN latest_issues li ON li.issue_key = subtask_key
        WHERE p.issue_key = $1 AND UPPER(li.issue_type) NOT IN (${STORY_ISSUE_TYPES_SQL})
        UNION
        SELECT d.id, d.issue_key, d.issue_type, d.current_status, d.epic_key, d.parent_key, d.jira_id,
          d.issue_name, d.assignee_name, d.start_date, d.r4g_date, d.due_date,
          d.epic_stories, d.story_subtasks, d.components, d.source_import_batch_id, d.aggregated_at
        FROM descendants d
        WHERE (d.parent_key = $1 OR d.parent_key = $2) AND UPPER(d.issue_type) NOT IN (${STORY_ISSUE_TYPES_SQL})
      )
    `;
  const queryParams = level === 'stories' ? [issueKey] : [issueKey, jiraId];
  const hasChildrenExpr = level === 'stories'
    ? `EXISTS (
        SELECT 1 FROM descendants sub
        WHERE (sub.parent_key = c.jira_id::text OR sub.parent_key = c.issue_key)
          AND UPPER(sub.issue_type) NOT IN (${STORY_ISSUE_TYPES_SQL})
      )`
    : 'FALSE';

  const result = await pool.query<DataReviewIssueRow>(`
    WITH ${LATEST_ISSUES_CTE}, ${STORIES_CTE}, ${RESOLVED_DESCENDANTS_CTE}, ${childrenCte}
    SELECT
      c.id, c.jira_id AS "jiraId", c.issue_key AS "issueKey", c.issue_type AS "issueType",
      c.current_status AS status, c.start_date::text AS "startDate", c.r4g_date::text AS "r4gDate",
      c.due_date::text AS "dueDate", c.issue_name AS summary, c.assignee_name AS assignee,
      c.aggregated_at::text AS "aggregatedAt",
      -- "Actual Start Date": a Story's Story_Real_Start_Date (crawl tool V16); none for a Subtask.
      CASE WHEN UPPER(c.issue_type) IN (${STORY_ISSUE_TYPES_SQL}) THEN ci.story_real_start_date::text END AS "actualStartDate",
      COALESCE(itrm_c.team_role, '-') AS role,
      COALESCE(
        NULLIF(ci.project_key, ''),
        NULLIF(SPLIT_PART(c.issue_key, '-', 1), ''),
        ''
      ) AS project,
      ${hasChildrenExpr} AS "hasChildren"
    FROM children c
    LEFT JOIN issues ci ON ci.id = c.id
    ${roleJoin('c')}
    ORDER BY c.issue_key ASC;
  `, queryParams);

  return { items: result.rows.map(toIssue) };
}

/**
 * Epic-level summary fields shown below the Jira issue tree on the "Duyệt Epic" (Epic Browser)
 * popup — the same info fields as the left column of the "Epic History" popup on Quản trị Epic /
 * Epic in PO (AlertPopupField list in those pages), independently resolvable from just an Epic
 * Key so this popup works from every context it's opened from (Quản trị Epic, Epic in PO, Báo
 * cáo, Dashboard), not only when the caller already has a fully-evaluated row in memory.
 */
export interface EpicBrowserSummary {
  /** Which import data layer (aggregated_at) this Epic's latest known row currently comes from. */
  createdDate: string | null;
  dataLayerDate: string | null;
  domainName: string;
  epicKey: string;
  epicName: string;
  ideaApprovedDate: string | null;
  r4gDate: string | null;
  dueDate: string | null;
  epicComplexityType: string | null;
  epicType: string | null;
  requirementLevel: string | null;
  previousStatus: string | null;
  khauBa: string | null;
  khauCo: string | null;
  khauDev: string | null;
  khauPmSm: string | null;
  khauPo: string | null;
  khauPentest: string | null;
  khauSa: string | null;
  khauSitUat: string | null;
  noteLyDoKhac: string | null;
  mainFailDept: string | null;
  ttmApplied: string | null;
  exceptTtmPlan: string | null;
  /** "Actual Start Date" — issues.epic_real_start_date (crawl tool Epic_Real_Start_Date, V16.1, 2026-11-04). */
  epicRealStartDate: string | null;
  /** issues.change_id / change_id_amt — CSV Change_ID, Change_ID_AMT (2026-11-09; rule "Thiếu Change ID"). */
  changeId: string | null;
  changeIdAmt: string | null;
  /** "Trạng thái pentest" — issues.pentest_status (CSV epic_pentest_status, 2026-11-09): Done = phase PENTEST done. */
  pentestStatus: string | null;
  /** PM/SM of the Epic's project — comma-joined when there are several, derived live from
   * user_projects (getProjectMetaByProjectKeyMap), not the Jira assignee. */
  ownerName: string;
  projectKey: string;
  projectName: string;
  /** "Epic ngoại lệ" — true when the Epic has a row in black_listed_epics (false when it has none). */
  ttmBlackListed: boolean;
  /** "Đơn vị yêu cầu" — issues.requesting_unit, epic rows only (Py Jira API adapter). */
  requestingUnit: string | null;
  startDate: string | null;
  /** "R4G Date mục tiêu" — baseline TTM-CNTT (Start Date + ngân sách làm việc − 1 ngày), đọc từ displayed row cache
   * (`targetR4gDate` = `derived.cnttTargetDate` của Scoring Service); fallback `issues.target_r4g_date`. REQ-20261130-05. */
  targetR4gDate: string | null;
  /** "Epic extra day(s)" — issues.epic_extra_day (REQ-20261130-06): số ngày làm việc cộng thêm vào ngày
   * kết thúc thực tế khi đánh giá pass/fail TTM-CNTT & TTM-E2E. null = không nới thời hạn. */
  epicExtraDay: number | null;
  status: string;
  ttmCnttVerdict?: 'PASS' | 'FAIL' | 'DATA_ANOMALY' | 'EXCLUDED' | 'PENDING' | 'N_A';
  ttmCnttVerdictLabel?: string;
  hasMissingFailReason?: boolean;
  /** Fail TTM-CNTT with a late R4G Date but no "Phòng chịu trách nhiệm chính" (REC_MISSING_RESPONSIBLE_DEPARTMENT). */
  hasMissingResponsibleDepartment?: boolean;
  /** TTM-E2E verdict (badge E2E_PASS / E2E_FAIL) — shown beside the TTM-CNTT verdict in the "Đánh giá" row. */
  ttmE2eVerdict?: 'PASS' | 'FAIL' | 'N_A';
  ttmE2eVerdictLabel?: string;
  /** Ngân sách TTM-CNTT (working_days) theo `epicComplexityType`, policy_set DEFAULT — null khi không tìm thấy
   * (Epic ngoại lệ / type chưa có policy). Cho title popup Thông tin Epic (REQ-20261130-03). */
  ttmCnttBudgetWorkingDays?: number | null;
  /** Ngân sách TTM-E2E (working_days) — null khi không tìm thấy. */
  ttmE2eBudgetWorkingDays?: number | null;
}

interface EpicBrowserSummaryRow {
  aggregatedAt: string | null;
  createdAt: string | null;
  jiraCreatedAt: string | null;
  epicKey: string;
  epicName: string;
  ideaApprovedDate: string | null;
  r4gDate: string | null;
  dueDate: string | null;
  epicComplexityType: string | null;
  epicType: string | null;
  requirementLevel: string | null;
  previousStatus: string | null;
  khauBa: string | null;
  khauCo: string | null;
  khauDev: string | null;
  khauPmSm: string | null;
  khauPo: string | null;
  khauPentest: string | null;
  khauSa: string | null;
  khauSitUat: string | null;
  noteLyDoKhac: string | null;
  mainFailDept: string | null;
  ttmApplied: string | null;
  exceptTtmPlan: string | null;
  epicRealStartDate: string | null;
  changeId: string | null;
  changeIdAmt: string | null;
  pentestStatus: string | null;
  project: string | null;
  requestingUnit: string | null;
  startDate: string | null;
  targetR4gDate: string | null;
  epicExtraDay: number | null;
  status: string;
}

/**
 * The TTM-CNTT verdict shown in the "Duyệt Epic" popup, read off the Epic's displayed row — the one
 * "Quản trị Epic" lists, already carrying the verdicts of whichever display engine is switched on —
 * and judged through the same "Nhận xét" filters, so the popup can't disagree with the list.
 */
function ttmCnttVerdictOf(row: EpicAlertRowPhased | null, ttmBlackListed: boolean): Pick<EpicBrowserSummary, 'hasMissingFailReason' | 'hasMissingResponsibleDepartment' | 'ttmCnttVerdict' | 'ttmCnttVerdictLabel'> {
  if (!row) {
    // No displayed row (cache not built yet, or the Epic isn't in the latest data layer): no verdict to show.
    return ttmBlackListed
      ? { hasMissingFailReason: false, hasMissingResponsibleDepartment: false, ttmCnttVerdict: 'EXCLUDED', ttmCnttVerdictLabel: 'Epic ngoại lệ' }
      : { hasMissingFailReason: false, hasMissingResponsibleDepartment: false, ttmCnttVerdict: 'N_A', ttmCnttVerdictLabel: 'Chưa kết luận' };
  }
  // Only the "khâu fail" half of "Thiếu lý do": the popup shows it next to the stage fields it is about.
  const hasMissingFailReason = matchesAlertFilter(row, 'MISSING_FAIL_STAGE');
  const hasMissingResponsibleDepartment = matchesAlertFilter(row, 'MISSING_RESPONSIBLE_DEPARTMENT');
  if (matchesAlertFilter(row, 'ACHIEVED_CNTT')) return { hasMissingFailReason, hasMissingResponsibleDepartment, ttmCnttVerdict: 'PASS', ttmCnttVerdictLabel: 'Pass TTM-CNTT' };
  if (matchesAlertFilter(row, 'FAIL')) return { hasMissingFailReason, hasMissingResponsibleDepartment, ttmCnttVerdict: 'FAIL', ttmCnttVerdictLabel: 'Fail TTM-CNTT' };
  if (row.hasDataAnomaly) return { hasMissingFailReason, hasMissingResponsibleDepartment, ttmCnttVerdict: 'DATA_ANOMALY', ttmCnttVerdictLabel: 'Sai lệch dữ liệu' };
  if (row.ttmExclusion) return { hasMissingFailReason, hasMissingResponsibleDepartment, ttmCnttVerdict: 'EXCLUDED', ttmCnttVerdictLabel: 'Epic ngoại lệ' };
  if (!row.ttmCnttInScope) return { hasMissingFailReason, hasMissingResponsibleDepartment, ttmCnttVerdict: 'N_A', ttmCnttVerdictLabel: 'Ngoài phạm vi TTM-CNTT' };
  if (row.scoringFindings?.some((item) => item.badge === 'CNTT_NOT_APPLICABLE' || item.badge === 'CNTT_CALC_BROKEN')) {
    return { hasMissingFailReason, hasMissingResponsibleDepartment, ttmCnttVerdict: 'N_A', ttmCnttVerdictLabel: 'Chưa kết luận' };
  }
  return { hasMissingFailReason, hasMissingResponsibleDepartment, ttmCnttVerdict: 'PENDING', ttmCnttVerdictLabel: 'Đang thực hiện' };
}

/**
 * The TTM-E2E verdict shown next to the TTM-CNTT one in the "Đánh giá" row of "Thông tin Epic". Reads the
 * same displayed row's badges (E2E_PASS / E2E_FAIL); falls back to the legacy `ttmE2eAlertLevel` (FAIL/NONE)
 * when the row predates the scoring badges. Anything else (no row, no verdict yet) is "N_A" — shown as no
 * assessment.
 */
function ttmE2eVerdictOf(row: EpicAlertRowPhased | null): Pick<EpicBrowserSummary, 'ttmE2eVerdict' | 'ttmE2eVerdictLabel'> {
  if (!row) return { ttmE2eVerdict: 'N_A', ttmE2eVerdictLabel: undefined };
  if (row.scoringBadges?.includes('E2E_PASS')) return { ttmE2eVerdict: 'PASS', ttmE2eVerdictLabel: 'Pass TTM-E2E' };
  if (row.scoringBadges?.includes('E2E_FAIL')) return { ttmE2eVerdict: 'FAIL', ttmE2eVerdictLabel: 'Fail TTM-E2E' };
  if (row.ttmE2eAlertLevel === 'FAIL') return { ttmE2eVerdict: 'FAIL', ttmE2eVerdictLabel: 'Fail TTM-E2E' };
  return { ttmE2eVerdict: 'N_A', ttmE2eVerdictLabel: undefined };
}

export async function getEpicBrowserSummary(epicKey: string): Promise<EpicBrowserSummary | null> {
  const [result, projectMetaResult, ttmBlackListed, displayedRow] = await Promise.all([
    pool.query<EpicBrowserSummaryRow>(`
      SELECT
        issues.issue_key AS "epicKey", issues.issue_name AS "epicName", issues.current_status AS status,
        issues.start_date::text AS "startDate", issues.target_r4g_date::text AS "targetR4gDate", issues.idea_approved_date::text AS "ideaApprovedDate",
        issues.r4g_date::text AS "r4gDate", issues.due_date::text AS "dueDate",
        issues.jira_created_at::text AS "jiraCreatedAt", issues.created_at::text AS "createdAt",
        issues.requirement_level AS "requirementLevel",
        issues.epic_complexity_type AS "epicComplexityType",
        COALESCE(NULLIF(issues.request_type, ''), '') AS "epicType",
        issues.previous_status AS "previousStatus",
        issues.khau_ba AS "khauBa",
        issues.khau_co AS "khauCo",
        issues.khau_dev AS "khauDev",
        issues.khau_pm_sm AS "khauPmSm",
        issues.khau_po AS "khauPo",
        issues.khau_pentest AS "khauPentest",
        issues.khau_sa AS "khauSa",
        issues.khau_sit_uat AS "khauSitUat",
        issues.note_ly_do_khac AS "noteLyDoKhac",
        issues.main_fail_dept AS "mainFailDept",
        issues.ttm_applied AS "ttmApplied",
        issues.except_ttm_plan AS "exceptTtmPlan",
        issues.epic_real_start_date::text AS "epicRealStartDate",
        issues.change_id AS "changeId",
        issues.change_id_amt AS "changeIdAmt",
        issues.pentest_status AS "pentestStatus",
        issues.epic_extra_day AS "epicExtraDay",
        issues.requesting_unit AS "requestingUnit", issues.aggregated_at::text AS "aggregatedAt",
        COALESCE(
          NULLIF(issues.project_key, ''),
          NULLIF(SPLIT_PART(issues.issue_key, '-', 1), ''),
          ''
        ) AS project
      FROM issues
      WHERE issues.issue_key = $1 AND UPPER(issues.issue_type) IN (${EPIC_ISSUE_TYPES_SQL})
      ORDER BY issues.aggregated_at DESC
      LIMIT 1;
    `, [epicKey]),
    pool.query<{ domainName: string; leadName: string; projectName: string }>(`
      SELECT
        p.project_name AS "projectName",
        COALESCE(leads.lead_name, '') AS "leadName",
        COALESCE(d.domain_name, '') AS "domainName"
      FROM projects p
      LEFT JOIN domains d ON d.id = p.domain_id AND d.is_active
      LEFT JOIN (
        SELECT up.project_id, STRING_AGG(SPLIT_PART(LOWER(u.email), '@', 1), ', ' ORDER BY SPLIT_PART(LOWER(u.email), '@', 1)) AS lead_name
        FROM user_projects up
        JOIN users u ON u.id = up.user_id
        GROUP BY up.project_id
      ) leads ON leads.project_id = p.id
      WHERE p.source_project_key = SPLIT_PART($1, '-', 1) AND p.is_active
      LIMIT 1;
    `, [epicKey]),
    // A database the black list migration hasn't reached yet still browses Epics — just as "false".
    isEpicBlackListed(epicKey).catch(() => false),
    pool.query<{ rowData: EpicAlertRowPhased }>('SELECT row_data AS "rowData" FROM epic_alert_row_cache WHERE epic_key = $1 LIMIT 1;', [epicKey])
      .then((cached) => cached.rows[0]?.rowData ?? null)
      .catch(() => null),
  ]);

  const row = result.rows[0];
  if (!row) return null;

  // Ngân sách TTM-CNTT / TTM-E2E theo loại phân loại Epic (policy DEFAULT) — cho title popup Thông tin Epic.
  let ttmCnttBudgetWorkingDays: number | null = null;
  let ttmE2eBudgetWorkingDays: number | null = null;
  const complexity = row.epicComplexityType?.trim();
  if (complexity) {
    const budgetResult = await pool.query<{ ttmType: string; workingDays: number }>(`
      SELECT ttm_type AS "ttmType", working_days AS "workingDays"
      FROM ttm_policy_configs
      WHERE policy_set = 'DEFAULT' AND is_active AND epic_complexity_type = $1
        AND ttm_type IN ('TTM_CNTT', 'TTM_E2E');
    `, [complexity]);
    for (const item of budgetResult.rows) {
      if (item.ttmType === 'TTM_CNTT') ttmCnttBudgetWorkingDays = item.workingDays;
      else if (item.ttmType === 'TTM_E2E') ttmE2eBudgetWorkingDays = item.workingDays;
    }
  }

  const { hasMissingFailReason, ttmCnttVerdict, ttmCnttVerdictLabel } = ttmCnttVerdictOf(displayedRow, ttmBlackListed);
  const { ttmE2eVerdict, ttmE2eVerdictLabel } = ttmE2eVerdictOf(displayedRow);

  const projectMeta = projectMetaResult.rows[0];
  return {
    createdDate: row.jiraCreatedAt || row.createdAt || null,
    dataLayerDate: row.aggregatedAt,
    domainName: projectMeta?.domainName ?? '',
    epicKey: row.epicKey,
    epicName: row.epicName,
    ideaApprovedDate: row.ideaApprovedDate,
    r4gDate: row.r4gDate,
    dueDate: row.dueDate,
    epicComplexityType: row.epicComplexityType,
    epicType: row.epicType,
    requirementLevel: row.requirementLevel,
    previousStatus: row.previousStatus,
    khauBa: row.khauBa,
    khauCo: row.khauCo,
    khauDev: row.khauDev,
    khauPmSm: row.khauPmSm,
    khauPo: row.khauPo,
    khauPentest: row.khauPentest,
    khauSa: row.khauSa,
    khauSitUat: row.khauSitUat,
    noteLyDoKhac: row.noteLyDoKhac,
    mainFailDept: row.mainFailDept,
    ttmApplied: row.ttmApplied,
    exceptTtmPlan: row.exceptTtmPlan,
    epicRealStartDate: row.epicRealStartDate,
    changeId: row.changeId,
    changeIdAmt: row.changeIdAmt,
    pentestStatus: row.pentestStatus,
    // The PM/SMs responsible for this Epic's components (epic-pm-sm-assignment.ts) — the displayed row
    // already carries them; without one, every PM/SM of the project as before.
    ownerName: displayedRow ? displayedRow.ownerName : projectMeta?.leadName ?? '',
    projectKey: row.project ?? '',
    projectName: projectMeta?.projectName ?? '',
    requestingUnit: row.requestingUnit,
    startDate: row.startDate,
    // "R4G Date mục tiêu" = baseline TTM-CNTT mà màn Quản trị Epic hiển thị. `issues.target_r4g_date` hầu như luôn
    // NULL trong dữ liệu → dùng `targetR4gDate` của displayed row cache (đã tính `cnttTargetDate` = Start + ngân sách − 1
    // ngày làm việc qua Scoring Service), fallback `issues.target_r4g_date` khi không có cache. REQ-20261130-05.
    targetR4gDate: displayedRow?.targetR4gDate ?? row.targetR4gDate,
    epicExtraDay: row.epicExtraDay,
    status: row.status,
    ttmBlackListed,
    ttmCnttVerdict,
    ttmCnttVerdictLabel,
    hasMissingFailReason,
    ttmE2eVerdict,
    ttmE2eVerdictLabel,
    ttmCnttBudgetWorkingDays,
    ttmE2eBudgetWorkingDays,
  };
}
