import 'server-only';
import pool from '@/lib/db';
import { loadTtmExclusionSources, resolveTtmExclusion } from '@/lib/black-listed-epic-service';
import { computeEpicPhaseCompletionByEpicKey } from '@/lib/epic-phase-completion-service';
import { EPIC_ISSUE_TYPES_SQL } from '@/lib/issue-resolution-sql';
import { toIsoDate } from '@/lib/scoring/dates';
import { normalizeTtmApplied, parseExceptPlanDate } from '@/lib/scoring/ttm-applied';
import { VALID_EPIC_COMPLEXITIES } from '@/lib/status-alert-rule-types';
import type { EpicComplexity, EpicFacts } from '@/lib/scoring/types';

const VALID_COMPLEXITY = VALID_EPIC_COMPLEXITIES;

interface EpicFactRow {
  epicKey: string;
  status: string;
  complexity: string | null;
  ideaApprovedDate: string | null;
  jiraCreatedAt: string | null;
  startDate: string | null;
  r4gDate: string | null;
  dueDate: string | null;
  requestType: string;
  requirementLevel: string | null;
  previousStatus: string | null;
  projectKey: string;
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
  epicExtraDay: number | null;
}

/**
 * Every Epic's facts as known at `asOf`: its newest `issues` row whose data layer is on/before that
 * date (same "latest known row per Epic" rule as fetchEpicAlertContext, bounded by asOf), plus the
 * story/subtask-derived phase completion read at that same date (decision D3). Permission-unscoped —
 * callers filter by access scope when reading. `ttmExclusion` (Epic ngoại lệ / project Time to
 * Market = N) is today's configuration, not a per-layer fact.
 */
export async function loadEpicFacts(asOf: string, options: { epicKeys?: string[]; withPhaseCompletion?: boolean } = {}): Promise<EpicFacts[]> {
  const epicKeys = options.epicKeys?.length ? options.epicKeys : null;
  const [rows, completionByEpicKey, exclusionSources] = await Promise.all([
    pool.query<EpicFactRow>(`
      SELECT DISTINCT ON (issues.issue_key)
        issues.issue_key AS "epicKey",
        issues.current_status AS status,
        issues.epic_complexity_type AS complexity,
        issues.idea_approved_date::text AS "ideaApprovedDate",
        issues.jira_created_at::text AS "jiraCreatedAt",
        issues.start_date::text AS "startDate",
        issues.r4g_date::text AS "r4gDate",
        issues.due_date::text AS "dueDate",
        COALESCE(NULLIF(issues.request_type, ''), '') AS "requestType",
        issues.requirement_level AS "requirementLevel",
        issues.previous_status AS "previousStatus",
        COALESCE(
          NULLIF(issues.project_key, ''),
          NULLIF(SPLIT_PART(issues.issue_key, '-', 1), ''),
          ''
        ) AS "projectKey",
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
        issues.epic_extra_day AS "epicExtraDay"
      FROM issues
      WHERE UPPER(issues.issue_type) IN (${EPIC_ISSUE_TYPES_SQL})
        AND issues.aggregated_at::date <= $1::date
        AND ($2::text[] IS NULL OR issues.issue_key = ANY($2::text[]))
      ORDER BY issues.issue_key ASC, issues.aggregated_at DESC
    `, [asOf, epicKeys]),
    // The story/subtask walk is the slow part; callers that don't look at phases (Rule Management preview) skip it.
    options.withPhaseCompletion === false ? new Map<string, never>() : computeEpicPhaseCompletionByEpicKey(asOf, epicKeys ?? undefined),
    loadTtmExclusionSources(),
  ]);

  return rows.rows.map((row) => {
    const completion = completionByEpicKey.get(row.epicKey);
    return {
      epicKey: row.epicKey,
      status: row.status ?? '',
      complexity: row.complexity && VALID_COMPLEXITY.has(row.complexity) ? (row.complexity as EpicComplexity) : null,
      ideaApprovedDate: toIsoDate(row.ideaApprovedDate),
      jiraCreatedAt: toIsoDate(row.jiraCreatedAt),
      startDate: toIsoDate(row.startDate),
      r4gDate: toIsoDate(row.r4gDate),
      dueDate: toIsoDate(row.dueDate),
      requestType: row.requestType,
      requirementLevel: row.requirementLevel,
      previousStatus: row.previousStatus,
      phaseCompletion: completion ?? null,
      ttmExclusion: resolveTtmExclusion(exclusionSources, row.epicKey, row.projectKey),
      khauBa: row.khauBa,
      khauCo: row.khauCo,
      khauDev: row.khauDev,
      khauPmSm: row.khauPmSm,
      khauPo: row.khauPo,
      khauPentest: row.khauPentest,
      khauSa: row.khauSa,
      khauSitUat: row.khauSitUat,
      noteLyDoKhac: row.noteLyDoKhac,
      responsibleDepartment: row.mainFailDept,
      ttmApplied: normalizeTtmApplied(row.ttmApplied),
      exceptPlanRaw: row.exceptTtmPlan,
      exceptPlanDate: parseExceptPlanDate(row.exceptTtmPlan),
      epicRealStartDate: toIsoDate(row.epicRealStartDate),
      changeId: row.changeId,
      changeIdAmt: row.changeIdAmt,
      epicExtraDay: row.epicExtraDay,
    };
  });
}
