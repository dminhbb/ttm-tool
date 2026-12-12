import type { DashboardEpicRow } from '@/lib/epic-alert-types';
import { matchesPmSmFilter, splitOwnerNames } from '@/lib/epic-pm-sm-assignment';
import { isJustifyGolive, isWaitingGolive, ttmFunnelBucket, type TtmFunnelBucket } from '@/lib/epic-row-verdicts';
import { isOutsideTtmCalculation, summarizeE2e, summarizeQaIndex, summarizeTtmCnttFromCounts, type TtmCnttSummary } from '@/lib/ttm-cntt-qa';

/**
 * TTM Dashboard 2 numbers, computed the same way whether they come from the per-scope cache
 * (ttm-dashboard-2-cache-service.ts, unfiltered first load) or from the rows the page loads once a
 * toolbar filter is applied — so a cached number and a recomputed one can never disagree.
 */

/** The only Epic fields the funnel, the widget row, the breakdown matrix, the pie charts, their
 * filters and option lists read. */
export const TTM_FUNNEL_ROW_KEYS = [
  'alertLevel', 'components', 'currentStatus', 'domainName', 'epicType', 'hasDataAnomaly', 'ownerName', 'projectKey', 'projectName',
  'qaInScope', 'r4gDate', 'releaseAxisState', 'releaseGraceDeadline', 'requestingUnit', 'ruleGroupName', 'scoringBadges',
  'scoringIndexFlags', 'ttmCnttInScope', 'ttmE2eAlertLevel', 'ttmExclusion',
] as const satisfies readonly (keyof DashboardEpicRow)[];

export type TtmFunnelRow = Pick<DashboardEpicRow, (typeof TTM_FUNNEL_ROW_KEYS)[number]>;

export function toTtmFunnelRow(row: TtmFunnelRow): TtmFunnelRow {
  return Object.fromEntries(TTM_FUNNEL_ROW_KEYS.map((key) => [key, row[key]])) as TtmFunnelRow;
}

/** Dimensions the Epics are broken down by — the matrix uses domain/epicType/pmsm/project, the pie
 * chart sections all five. */
/** `ruleGroup` = the Rule Group that judged the Epic (Rule Management, spec 2026-10-25 D12). */
export type TtmBreakdownDimension = 'requestingUnit' | 'domain' | 'epicType' | 'pmsm' | 'project' | 'ruleGroup';

export const TTM_BREAKDOWN_DIMENSIONS: readonly TtmBreakdownDimension[] = ['requestingUnit', 'domain', 'epicType', 'pmsm', 'project', 'ruleGroup'];

/** One value of a dimension (one matrix row / one pie slice). Counts follow the funnel criteria of
 * the Epics that carry that value.
 *
 * In the PM/SM dimension the counts are SHARES, not whole Epics (owner rule 2026-10-12): an Epic that
 * n PM/SMs are responsible for adds 1/n to each of them, so the rows add up to the Epic total instead
 * of counting a shared Epic once per person. They are shown rounded to a whole Epic
 * (formatEpicCount); the ratios are computed on the unrounded shares. */
export interface TtmBreakdownItem {
  /** Display name (project: its name; otherwise the value itself or its "chưa gán" placeholder). */
  name: string;
  /** Value to filter Quản trị Epic by (project: its key); null for a placeholder ("Chưa gán…"). */
  linkValue: string | null;
  /** Only on the "Chưa gán Domain" placeholder: the project keys of its Epics. Quản trị Epic has no
   * "no Domain" filter, but a Domain is a property of the project (Quản lý Dự án), so listing exactly
   * these projects IS the placeholder's Epics. Without it the drill-down opened unfiltered and listed
   * every Domain's Epics (2026-10-09). "Chưa gán PM/SM" no longer uses it (2026-10-12): being left
   * without a PM/SM is now a property of the Epic (its components), so its drill-down filters PM/SM
   * by UNASSIGNED_PM_SM instead. */
  linkProjects?: string[];
  /** L02 — Epic trong phạm vi tính TTM (L01 − Cancelled − Epic ngoại lệ − dự án Time to Market = N). */
  total: number;
  /** L05aa — Epic đạt TTM-CNTT. */
  pass: number;
  /** L05ab + L05ba — Epic không đạt TTM-CNTT (nhóm 1 + nhóm 2). */
  fail: number;
  /** The L05ab part of `fail` (R4G Date past Target); the rest is L05ba (no R4G Date, past Target). */
  failLateR4g: number;
  /** Epics of L03 without a recorded R4G Date (L04b): đúng / chậm tiến độ (chậm = alertLevel FAIL
   * or LATE). "Sai lệch dữ liệu" Epics are NOT here since 2026-10-05 — they get no TTM verdict
   * (alertLevel always NONE under the scoring engine), so they used to pass as "đúng tiến độ". */
  ok: number;
  late: number;
  /** "Sai lệch dữ liệu" Epics of L02 (L02 − L03) — their own column, outside đúng / chậm tiến độ. */
  anomaly: number;
  /** Widget "Thiếu lý do" by row (2026-10-27): Fail TTM-CNTT Epics lacking the failure stage / the responsible department — the same two counts as TtmDashboard2Insights, split by the dimension. */
  missingStage: number;
  missingDepartment: number;
  /** TTM-CNTT (QA) counts of the same Epics (MVP Done / Released, inside the QA scope). */
  qaPass: number;
  qaFail: number;
  qaTotal: number;
}

/** Everything TTM Dashboard 2 shows besides the funnel itself: the widget row's operational tiles,
 * the TTM-CNTT (QA) / TTM-E2E rings and the per-dimension breakdowns (matrix + pie charts). */
/** The "Thiếu lý do" widget number: distinct Epics lacking either reason (an older cached payload: the larger half). */
export function missingFailReasonTotal(insights: Pick<TtmDashboard2Insights, 'missingFailReason' | 'missingFailReasonAny' | 'missingResponsibleDepartment'>): number {
  return insights.missingFailReasonAny ?? Math.max(insights.missingFailReason ?? 0, insights.missingResponsibleDepartment ?? 0);
}

export interface TtmDashboard2Insights {
  /** "Sai lệch dữ liệu" among non-Cancelled Epics (same count as TTM Dashboard's tile). */
  anomalyCount: number;
  justifyGolive: number;
  lateWarning: number;
  /** "Thiếu lý do" — Khâu fail: Fail TTM-CNTT with a late R4G Date lacking every failure reason
   * (REC_MISSING_FAIL_REASON). */
  missingFailReason: number;
  /** "Thiếu lý do" — Chịu TN chính: Fail TTM-CNTT with a late R4G Date lacking "Phòng chịu trách nhiệm
   * chính" (REC_MISSING_RESPONSIBLE_DEPARTMENT, 2026-10-14). */
  missingResponsibleDepartment: number;
  /** "Thiếu lý do" — the widget's number (owner 2026-11-10): DISTINCT Epics lacking either of the two, since one Epic
   * often lacks both (the old sum counted it twice). Same Epics as the "Nhận xét" filter MISSING_FAIL_REASON.
   * Optional: payloads cached before it have none (readers fall back to the larger of the two). */
  missingFailReasonAny?: number;
  /** "Chờ golive": Epics without an R4G Date, and the rest counted per releaseGraceDeadline ('' =
   * none) so "Trong hạn / Quá hạn" can be split against today's date at view time. */
  waitingGolive: { byGraceDeadline: Record<string, number>; missingR4g: number; total: number };
  qa: TtmCnttSummary;
  e2e: TtmCnttSummary;
  breakdowns: Record<TtmBreakdownDimension, TtmBreakdownItem[]>;
}

/**
 * Criteria of the TTM Dashboard 2 funnel (owner naming, 2026-10-04) — the single place their ids and
 * names live. Every criterion is counted inside "Phạm vi dữ liệu cho TTM" (ttmCnttInScope) and the
 * viewer's data scope + toolbar filters; see ttmFunnelBucket for the rule of each leaf.
 */
export const TTM_FUNNEL_CRITERIA = {
  L01: { name: 'Tổng epic', definition: 'Mọi Epic trong phạm vi dữ liệu để tính toán (kể cả Cancelled)' },
  L02: { name: 'Epic trong phạm vi tính TTM', definition: 'L01 − các Epic có status Cancelled − các Epic ngoại lệ (Epic trong danh sách Black listed + Epic thuộc dự án có Time to Market = N) − các Epic thuộc nhóm rule không có rule TTM-CNTT (Rule Management)' },
  L03: { name: 'Epic chuẩn hoá dữ liệu', definition: 'L02 − các Epic bị đánh dấu "Sai lệch dữ liệu"' },
  L04a: { name: 'Ready for Golive', definition: 'Các Epic có R4G Date trong L03' },
  L04b: { name: 'Epic chưa hoàn thành', definition: 'Các Epic không có R4G Date trong L03' },
  L05aa: { name: 'Epic đạt TTM-CNTT', definition: 'Các Epic Đạt TTM-CNTT trong L04a' },
  L05ab: { name: 'Epic không đạt TTM-CNTT (nhóm 1)', definition: 'Các Epic không Đạt TTM-CNTT trong L04a (R4G Date muộn hơn Target R4G)' },
  L05ac: { name: 'Epic chưa kết luận', definition: 'Các Epic trong L04a không tính được Target R4G TTM-CNTT (R4G Date còn ở tương lai là Sai lệch dữ liệu từ 09/10/2026, không còn thuộc nhóm này)' },
  L05ba: { name: 'Epic không đạt TTM-CNTT (nhóm 2)', definition: 'Các Epic trong L04b đã quá Target R4G → Fail TTM-CNTT (QLDA)' },
  L05bb: { name: 'Epic trong hạn', definition: 'Các Epic trong L04b chưa quá Target R4G — vẫn còn cơ hội Đạt TTM-CNTT' },
} as const;

export type TtmFunnelCriterionId = keyof typeof TTM_FUNNEL_CRITERIA;

export interface TtmFunnelSummary {
  /** Epic count per funnel leaf (ttmFunnelBucket) — every Epic is in exactly one. OUT_OF_SCOPE
   * (outside "Phạm vi dữ liệu cho TTM") is counted here but is not part of `total`. */
  buckets: Record<TtmFunnelBucket, number>;
  /** L01 — Epics inside "Phạm vi dữ liệu cho TTM", Cancelled included. */
  total: number;
  /** Every currentStatus present in L01 (its drill-down lists them all, Cancelled included). */
  allStatuses: string[];
  /** The Cancelled ones among them (L02's drill-down). */
  cancelledStatuses: string[];
  /** Every currentStatus among the Epics outside "Phạm vi dữ liệu cho TTM" (their drill-down). */
  outOfScopeStatuses: string[];
  /** L01 popup: how many distinct domains / projects / PM-SM / requesting units. */
  scopeStats: { domains: number; pms: number; projects: number; requestingUnits: number };
  /** Widget row, matrix and pie chart numbers of the same Epic set. */
  insights: TtmDashboard2Insights;
}

export interface TtmDashboard2FilterOptions {
  domainProjectKeys: Record<string, string[]>;
  domains: string[];
  pmSms: string[];
  /** Component names carried by the Epics of each project — the "Component" filter lists the ones of
   * the projects currently selected. A viewer narrowed to components only gets those. */
  projectComponents: Record<string, string[]>;
  projects: string[];
  requestingUnits: string[];
  /** Rule Groups that judged at least one Epic of the viewer's scope. */
  ruleGroups: string[];
}

export interface TtmDashboard2Filters {
  /** Component names; an Epic matches when it carries at least one of them. */
  components: string[];
  domain: string;
  pmSms: string[];
  projects: string[];
  requestingUnits: string[];
  /** Rule Group names (Rule Management); empty = every group. */
  ruleGroups: string[];
}

export function hasActiveTtmDashboard2Filter(filters: TtmDashboard2Filters): boolean {
  return Boolean(filters.domain || filters.projects.length || filters.components.length || filters.pmSms.length || filters.requestingUnits.length || filters.ruleGroups?.length);
}

/** A PM/SM share shown as whole Epics: 17,6 → 18. The epsilon keeps sums of thirds / sixths that are
 * mathematically x,5 from landing a hair under it. */
export function roundEpicCount(value: number): number {
  return Math.round(value + 1e-9);
}

/** Display form of a count that may be a PM/SM share: whole numbers as before; a share that rounds
 * to 0 is shown as "<1" so the row doesn't read as "no Epic". */
export function formatEpicCount(value: number): string {
  const rounded = roundEpicCount(value);
  return rounded === 0 && value > 1e-9 ? '<1' : rounded.toLocaleString('vi-VN');
}

export const EMPTY_TTM_FUNNEL_BUCKETS: Readonly<Record<TtmFunnelBucket, number>> = {
  BLACK_LISTED: 0,
  CANCELLED: 0,
  DATA_ANOMALY: 0,
  NO_R4G_OVERDUE: 0,
  NO_CNTT_RULE: 0,
  NO_R4G_WITHIN_TARGET: 0,
  OUT_OF_SCOPE: 0,
  PROJECT_NON_TTM: 0,
  R4G_LATE: 0,
  R4G_NOT_SCORED: 0,
  R4G_PASS: 0,
};

function ownerNames(row: Pick<TtmFunnelRow, 'ownerName'>): string[] {
  return splitOwnerNames(row.ownerName);
}

export function filterTtmDashboard2Rows<T extends TtmFunnelRow>(rows: readonly T[], filters: TtmDashboard2Filters): T[] {
  return rows.filter((row) => {
    if (filters.projects.length > 0 && !filters.projects.includes(row.projectKey)) return false;
    if (filters.domain && row.domainName !== filters.domain) return false;
    // `?? []`: rows served by code older than the Component filter carry no components.
    if (filters.components.length > 0 && !(row.components ?? []).some((component) => filters.components.includes(component))) return false;
    if (!matchesPmSmFilter(row.ownerName, filters.pmSms)) return false;
    if (filters.requestingUnits.length > 0 && (!row.requestingUnit || !filters.requestingUnits.includes(row.requestingUnit))) return false;
    // `?.`: filters saved before the Rule Group filter existed have no `ruleGroups`.
    if (filters.ruleGroups?.length && (!row.ruleGroupName || !filters.ruleGroups.includes(row.ruleGroupName))) return false;
    return true;
  });
}

type BreakdownKey = { key: string; linkValue: string | null; name: string };

/** The group(s) a row belongs to per dimension. Every dimension gives exactly one group, except
 * PM/SM: an Epic with several PM/SMs ("A, B") belongs to EACH of them (2026-10-05) — grouping by the
 * raw "A, B" string split one PM's numbers over several rows. Since 2026-10-12 the Epic is SHARED
 * between them (1/n each, see TtmBreakdownItem) instead of counted once per person, so the PM/SM rows
 * add up to the funnel total; a row's drill-down (owner_names && [A]) still lists every Epic A has a
 * share of, so it can hold more Epics than the row's rounded number. `ownerName` already names only
 * the PM/SMs responsible for the Epic's components (epic-pm-sm-assignment.ts). */
const BREAKDOWN_KEYS: Record<TtmBreakdownDimension, (row: TtmFunnelRow) => BreakdownKey[]> = {
  requestingUnit: (row) => [row.requestingUnit ? { key: row.requestingUnit, linkValue: row.requestingUnit, name: row.requestingUnit } : { key: '', linkValue: null, name: 'Chưa xác định' }],
  domain: (row) => [row.domainName ? { key: row.domainName, linkValue: row.domainName, name: row.domainName } : { key: '', linkValue: null, name: 'Chưa gán Domain' }],
  // An Epic whose type couldn't be resolved is judged as CT-Lv12 (same default as the rule engine).
  epicType: (row) => [{ key: row.epicType || 'CT-Lv12', linkValue: row.epicType || 'CT-Lv12', name: row.epicType || 'CT-Lv12' }],
  pmsm: (row) => {
    const names = ownerNames(row);
    return names.length > 0 ? names.map((name) => ({ key: name, linkValue: name, name })) : [{ key: '', linkValue: null, name: 'Chưa gán PM/SM' }];
  },
  project: (row) => [row.projectKey ? { key: row.projectKey, linkValue: row.projectKey, name: row.projectName || row.projectKey } : { key: '', linkValue: null, name: 'Chưa gán' }],
  // A row cached before Rule Groups existed has no group yet (the next cache rebuild stamps it).
  ruleGroup: (row) => [row.ruleGroupName ? { key: row.ruleGroupName, linkValue: row.ruleGroupName, name: row.ruleGroupName } : { key: '', linkValue: null, name: 'Chưa xác định' }],
};

/** Widget row / matrix / pie chart numbers. `bucketOf` = each row's funnel leaf (already computed by
 * the caller), so a breakdown's columns always add up to the funnel's criteria. */
function summarizeInsights(rows: readonly TtmFunnelRow[], bucketOf: ReadonlyMap<TtmFunnelRow, TtmFunnelBucket>): TtmDashboard2Insights {
  // The widgets' universe: every Epic of the viewed set that is neither Cancelled nor an "Epic ngoại
  // lệ" (black listed / project Time to Market = N — owner rule 2026-10-09). Before that the
  // operational tiles (Chậm tiến độ, Sai lệch dữ liệu, Chờ / Giải trình golive) still counted the
  // exceptions; now no widget, matrix column or pie chart does. Their drill-down lists agree: the
  // Scoring Service gives an exception no verdict, so no "Nhận xét" filter of Quản trị Epic matches it.
  const active = rows.filter((row) => !isOutsideTtmCalculation(row));
  const waitingGolive: TtmDashboard2Insights['waitingGolive'] = { byGraceDeadline: {}, missingR4g: 0, total: 0 };
  let anomalyCount = 0;
  let justifyGolive = 0;
  let lateWarning = 0;
  let missingFailReason = 0;
  let missingResponsibleDepartment = 0;
  let missingFailReasonAny = 0;
  for (const row of active) {
    if (row.ttmCnttInScope && row.alertLevel === 'LATE') lateWarning += 1;
    if (row.hasDataAnomaly) anomalyCount += 1;
    if (isJustifyGolive(row)) justifyGolive += 1;
    if (isWaitingGolive(row)) {
      waitingGolive.total += 1;
      if (!row.r4gDate) waitingGolive.missingR4g += 1;
      else waitingGolive.byGraceDeadline[row.releaseGraceDeadline ?? ''] = (waitingGolive.byGraceDeadline[row.releaseGraceDeadline ?? ''] ?? 0) + 1;
    }
    if (row.ttmCnttInScope && row.scoringBadges?.includes('REC_MISSING_FAIL_REASON')) {
      missingFailReason += 1;
    }
    if (row.ttmCnttInScope && row.scoringBadges?.includes('REC_MISSING_RESPONSIBLE_DEPARTMENT')) {
      missingResponsibleDepartment += 1;
    }
    if (row.ttmCnttInScope && (row.scoringBadges?.includes('REC_MISSING_FAIL_REASON') || row.scoringBadges?.includes('REC_MISSING_RESPONSIBLE_DEPARTMENT'))) {
      missingFailReasonAny += 1;
    }
  }

  const breakdowns = {} as Record<TtmBreakdownDimension, TtmBreakdownItem[]>;
  for (const dimension of TTM_BREAKDOWN_DIMENSIONS) {
    const groups = new Map<string, { item: TtmBreakdownItem; rows: TtmFunnelRow[]; shares: number[] }>();
    for (const row of active) {
      const bucket = bucketOf.get(row);
      const keys = BREAKDOWN_KEYS[dimension](row);
      // 1 everywhere but PM/SM, where an Epic of n PM/SMs is shared 1/n each (see TtmBreakdownItem).
      const share = 1 / keys.length;
      for (const { key, linkValue, name } of keys) {
        let group = groups.get(key);
        if (!group) {
          group = { item: { anomaly: 0, fail: 0, failLateR4g: 0, late: 0, linkValue, missingDepartment: 0, missingStage: 0, name, ok: 0, pass: 0, qaFail: 0, qaPass: 0, qaTotal: 0, total: 0 }, rows: [], shares: [] };
          groups.set(key, group);
        }
        group.rows.push(row);
        group.shares.push(share);
        if (row.ttmCnttInScope && row.scoringBadges?.includes('REC_MISSING_FAIL_REASON')) group.item.missingStage += share;
        if (row.ttmCnttInScope && row.scoringBadges?.includes('REC_MISSING_RESPONSIBLE_DEPARTMENT')) group.item.missingDepartment += share;
        // Not part of L02: outside "Phạm vi dữ liệu cho TTM" ("Epic ngoại lệ" never get here — see `active`).
        // Nor an Epic whose Rule Group has no TTM-CNTT rule — it still counts in TTM-E2E and the operational widgets.
        if (bucket === 'OUT_OF_SCOPE' || bucket === 'NO_CNTT_RULE') continue;
        group.item.total += share;
        if (bucket === 'R4G_PASS') group.item.pass += share;
        else if (bucket === 'R4G_LATE' || bucket === 'NO_R4G_OVERDUE') group.item.fail += share;
        if (bucket === 'R4G_LATE') group.item.failLateR4g += share;
        if (bucket === 'DATA_ANOMALY') group.item.anomaly += share;
        // "Đúng / Chậm tiến độ": Epics still on their way to R4G (no R4G Date yet, no Sai lệch dữ liệu).
        if (bucket === 'NO_R4G_OVERDUE' || bucket === 'NO_R4G_WITHIN_TARGET') {
          if (row.alertLevel === 'FAIL' || row.alertLevel === 'LATE') group.item.late += share;
          else group.item.ok += share;
        }
      }
    }
    breakdowns[dimension] = [...groups.values()]
      .map(({ item, rows: groupRows, shares }) => {
        const qa = dimension === 'pmsm' ? summarizeSharedQaIndex(groupRows, shares) : summarizeQaIndex(groupRows);
        const unassignedByProject = item.linkValue === null && dimension === 'domain';
        return {
          ...item, qaFail: qa.fail, qaPass: qa.pass, qaTotal: qa.total,
          ...(unassignedByProject ? { linkProjects: [...new Set(groupRows.map((row) => row.projectKey).filter(Boolean))].sort() } : {}),
        };
      })
      // A Rule Group without a TTM-CNTT rule has L02 = 0 but is still worth a row (its Epics are judged otherwise).
      .filter((item) => item.total > 0 || item.qaTotal > 0 || dimension === 'ruleGroup')
      .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, 'vi'));
  }

  return {
    anomalyCount,
    breakdowns,
    e2e: summarizeE2e(active),
    justifyGolive,
    lateWarning,
    missingFailReason,
    missingFailReasonAny,
    missingResponsibleDepartment,
    qa: summarizeQaIndex(active),
    waitingGolive,
  };
}

/** TTM-CNTT (QA) counts of a PM/SM's Epics, each weighted by that PM/SM's share of the Epic. */
function summarizeSharedQaIndex(rows: readonly TtmFunnelRow[], shares: readonly number[]): Pick<TtmCnttSummary, 'fail' | 'pass' | 'total'> {
  const sum = { fail: 0, pass: 0, total: 0 };
  rows.forEach((row, index) => {
    const qa = summarizeQaIndex([row]);
    sum.fail += qa.fail * shares[index];
    sum.pass += qa.pass * shares[index];
    sum.total += qa.total * shares[index];
  });
  return sum;
}

export function summarizeTtmFunnel(rows: readonly TtmFunnelRow[]): TtmFunnelSummary {
  const buckets = { ...EMPTY_TTM_FUNNEL_BUCKETS };
  const bucketOf = new Map<TtmFunnelRow, TtmFunnelBucket>();
  const allStatuses = new Set<string>();
  const cancelledStatuses = new Set<string>();
  const outOfScopeStatuses = new Set<string>();
  const domains = new Set<string>();
  const projects = new Set<string>();
  const pms = new Set<string>();
  const units = new Set<string>();
  for (const row of rows) {
    const bucket = ttmFunnelBucket(row);
    bucketOf.set(row, bucket);
    buckets[bucket] += 1;
    // Outside "Phạm vi dữ liệu cho TTM": counted in its own bucket only, never part of L01.
    if (bucket === 'OUT_OF_SCOPE') {
      if (row.currentStatus) outOfScopeStatuses.add(row.currentStatus);
      continue;
    }
    if (row.currentStatus) {
      allStatuses.add(row.currentStatus);
      if (bucket === 'CANCELLED') cancelledStatuses.add(row.currentStatus);
    }
    if (row.domainName) domains.add(row.domainName);
    if (row.projectKey) projects.add(row.projectKey);
    if (row.requestingUnit) units.add(row.requestingUnit);
    for (const name of ownerNames(row)) pms.add(name);
  }
  return {
    allStatuses: [...allStatuses].sort(),
    buckets,
    cancelledStatuses: [...cancelledStatuses].sort(),
    insights: summarizeInsights(rows, bucketOf),
    outOfScopeStatuses: [...outOfScopeStatuses].sort(),
    scopeStats: { domains: domains.size, pms: pms.size, projects: projects.size, requestingUnits: units.size },
    total: rows.length - buckets.OUT_OF_SCOPE,
  };
}

/**
 * `grantedComponents` — the viewer's own component narrowing per project (AccessScope.projectComponents;
 * omit for an unrestricted viewer): a narrowed project only offers the components the viewer was
 * granted, not the other components its multi-component Epics happen to carry as well.
 */
export function buildTtmDashboard2FilterOptions(rows: readonly TtmFunnelRow[], grantedComponents?: ReadonlyMap<string, readonly string[]>): TtmDashboard2FilterOptions {
  const domainProjects = new Map<string, Set<string>>();
  const projectComponents = new Map<string, Set<string>>();
  for (const row of rows) {
    if (!row.projectKey) continue;
    if (row.domainName) domainProjects.set(row.domainName, (domainProjects.get(row.domainName) ?? new Set<string>()).add(row.projectKey));
    const granted = grantedComponents?.get(row.projectKey);
    for (const component of row.components ?? []) {
      if (!component || (granted && granted.length > 0 && !granted.includes(component))) continue;
      projectComponents.set(row.projectKey, (projectComponents.get(row.projectKey) ?? new Set<string>()).add(component));
    }
  }
  const byVi = (a: string, b: string) => a.localeCompare(b, 'vi');
  return {
    domainProjectKeys: Object.fromEntries([...domainProjects].map(([domain, keys]) => [domain, [...keys].sort()])),
    domains: [...domainProjects.keys()].sort(),
    pmSms: [...new Set(rows.flatMap(ownerNames))].sort(byVi),
    projectComponents: Object.fromEntries([...projectComponents].map(([projectKey, components]) => [projectKey, [...components].sort(byVi)])),
    projects: [...new Set(rows.map((row) => row.projectKey).filter(Boolean))].sort(),
    requestingUnits: [...new Set(rows.map((row) => row.requestingUnit).filter((unit): unit is string => Boolean(unit)))].sort(byVi),
    ruleGroups: [...new Set(rows.map((row) => row.ruleGroupName).filter((name): name is string => Boolean(name)))].sort(byVi),
  };
}

/** Every criterion L01…L05bb derived from the leaves (L02 = L01 − Cancelled − Epic ngoại lệ −
 * dự án Time to Market = N − nhóm rule không có rule TTM-CNTT; L03 = L04a + L04b). */
export function ttmFunnelLayers(summary: TtmFunnelSummary) {
  const { buckets } = summary;
  const l1 = summary.total;
  // `?? 0`: a summary cached before these two buckets existed has no such keys.
  const l2 = l1 - buckets.CANCELLED - (buckets.BLACK_LISTED ?? 0) - (buckets.PROJECT_NON_TTM ?? 0) - (buckets.NO_CNTT_RULE ?? 0);
  const l3 = l2 - buckets.DATA_ANOMALY;
  const l4a = buckets.R4G_PASS + buckets.R4G_LATE + buckets.R4G_NOT_SCORED;
  const l4b = buckets.NO_R4G_OVERDUE + buckets.NO_R4G_WITHIN_TARGET;
  return {
    l1, l2, l3, l4a, l4b,
    l5aa: buckets.R4G_PASS, l5ab: buckets.R4G_LATE, l5ac: buckets.R4G_NOT_SCORED,
    l5ba: buckets.NO_R4G_OVERDUE, l5bb: buckets.NO_R4G_WITHIN_TARGET,
  };
}

/**
 * TTM-CNTT (QLDA) of the funnel's Epic set — Tỷ lệ % Pass = L05aa / (L05aa + L05ab + L05ba), Tỷ lệ %
 * Fail = (L05ab + L05ba) / the same denominator. Same formula (summarizeTtmCnttFromCounts) as every
 * other TTM-CNTT (QLDA) number in the app, so this never drifts from the header index.
 */
export function ttmFunnelCnttIndex(summary: TtmFunnelSummary): TtmCnttSummary {
  const { l2, l4a, l5aa, l5ab, l5ba } = ttmFunnelLayers(summary);
  return summarizeTtmCnttFromCounts(l4a, l5aa, l5ab + l5ba, l2);
}

/** "Chờ golive" split against `today` ("YYYY-MM-DD", Vietnam) — same rule as waitingGoliveBucket. */
export function splitWaitingGolive(waitingGolive: TtmDashboard2Insights['waitingGolive'], today: string): { missingR4g: number; overdue: number; withinGrace: number } {
  let withinGrace = 0;
  let overdue = 0;
  for (const [deadline, count] of Object.entries(waitingGolive.byGraceDeadline)) {
    if (deadline && today <= deadline) withinGrace += count;
    else overdue += count;
  }
  return { missingR4g: waitingGolive.missingR4g, overdue, withinGrace };
}

/** A breakdown item's TTM-CNTT (QLDA) / TTM-CNTT (QA) ratios — the app-wide formula. */
export function breakdownIndexes(item: TtmBreakdownItem): { qa: TtmCnttSummary; qlda: TtmCnttSummary } {
  return {
    qa: summarizeTtmCnttFromCounts(item.qaPass + item.qaFail, item.qaPass, item.qaFail, item.qaTotal),
    qlda: summarizeTtmCnttFromCounts(item.pass + item.fail, item.pass, item.fail, item.total),
  };
}
