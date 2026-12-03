import type { BadgeId } from './catalog';
import type { ScoringParameters } from './parameters';

/** "YYYY-MM-DD" — every date the scoring service touches is a plain calendar date. */
export type IsoDate = string;

/**
 * Epic "Loại Epic" (request-type × requirement-level combination). Company rule 2026-11-23 expanded the
 * 4-way classification to 9 valid combinations (Cải tiến / Tính năng mới / Sản phẩm / Hệ thống mới /
 * Quy trình / Dịch vụ / Giải pháp nền tảng × Lv12/Lv34). Request types other than CT/TNM only exist at Lv34, so
 * their Lv12 combinations are "Phân loại sai Epic" (a data error flagged by R6), still stored so the
 * Scoring Service can detect them (5 combinations: HTM/SP/QT/DV/GPNT-Lv12; TNM-Lv12 is valid).
 */
export type EpicComplexity =
  | 'CT-Lv12'
  | 'CT-Lv34'
  | 'TNM-Lv34'
  | 'HTM-Lv34'
  | 'SP-Lv34'
  | 'QT-Lv34'
  | 'DV-Lv34'
  | 'GPNT-Lv34'
  | 'TNM-Lv12'
  | 'HTM-Lv12'
  | 'SP-Lv12'
  | 'QT-Lv12'
  | 'DV-Lv12'
  | 'GPNT-Lv12';
export type TtmPhaseKey = 'DESIGN' | 'DEV' | 'TEST' | 'PENTEST' | 'R4GOLIVE';

export interface EpicPhaseCompletionFacts {
  designDone: boolean;
  /** Epic status R4GOLIVE or an R4G Date recorded — the Story half of R4GOLIVE's rule lives in story-phase.ts. */
  r4goliveRecorded: boolean;
  /** Epic Released / Due Date recorded / every Story Released — read by the Release cell and the "no current
   * phase once Released" rule. */
  releasedDone?: boolean;
  /** Current statuses of the Epic's non-Cancelled Stories (Pending included — story-phase.ts skips it). */
  storyStatuses: string[];
  /** The Epic's own Pentest status (CSV epic_pentest_status → issues.pentest_status, owner 2026-11-09); null = blank.
   * "Done" (any case) = phase PENTEST done; anything else, blank included, = not done. */
  pentestStatus?: string | null;
}

/** One Epic's raw data exactly as known at `ScoringContext.asOf` (the caller loads the matching
 * data layer — see scoring-facts-service.ts). */
export interface EpicFacts {
  epicKey: string;
  status: string;
  /** issues.epic_complexity_type — null when it couldn't be resolved (rules default to CT-Lv12). */
  complexity: EpicComplexity | null;
  /** T0 */
  ideaApprovedDate: IsoDate | null;
  jiraCreatedAt: IsoDate | null;
  /** T1 */
  startDate: IsoDate | null;
  r4gDate: IsoDate | null;
  dueDate: IsoDate | null;
  /** "Phân loại yêu cầu" */
  requestType: string | null;
  requirementLevel: string | null;
  /** issues.previous_status — the status the Epic had before its current one (mostly empty; only
   * filled for some transitions, e.g. a Pending Epic). Used by R5. */
  previousStatus?: string | null;
  /** Story/subtask-derived phase completion AT asOf; null = no data for that date. */
  phaseCompletion: EpicPhaseCompletionFacts | null;
  /** Set when the Epic is taken out of the TTM calculation (see TtmExclusion); absent/null = counted. */
  ttmExclusion?: TtmExclusion | null;
  /** 9 fields representing cause/reasons of Fail TTM (issues table) */
  khauBa?: string | null;
  khauCo?: string | null;
  khauDev?: string | null;
  khauPmSm?: string | null;
  khauPo?: string | null;
  khauPentest?: string | null;
  khauSa?: string | null;
  khauSitUat?: string | null;
  noteLyDoKhac?: string | null;
  /** "Phòng chịu trách nhiệm chính" of a Fail TTM — issues.main_fail_dept (CSV main_fail_dept, 2026-10-14).
   * Blank or "None" (what Jira sends for an empty field) = missing (REC_MISSING_RESPONSIBLE_DEPARTMENT). */
  responsibleDepartment?: string | null;
  /** "TTM-applied" (CSV, 2026-10-26): EXCEPTION = 'Ngoại lệ', NOT_APPLICABLE = 'Không áp dụng', STANDARD = anything else. */
  ttmApplied?: TtmAppliedKind;
  /** "except-TTM-plan" as the crawl sent it (dd-MM-yyyy), and parsed; the plan is the Target of a 'Ngoại lệ' Epic. */
  exceptPlanRaw?: string | null;
  exceptPlanDate?: IsoDate | null;
  /** issues.epic_real_start_date — the crawl tool's "Epic_Real_Start_Date" (CSV V16.1, 2026-11-04): the earliest start
   * among the Epic's Stories' subtasks. Read by the rule "Start sớm" (rules/early-start.ts). */
  epicRealStartDate?: IsoDate | null;
  /** issues.change_id / change_id_amt — CSV Change_ID, Change_ID_AMT (2026-11-09), read by "Thiếu Change ID" (rules/change-id.ts). */
  changeId?: string | null;
  changeIdAmt?: string | null;
  /** issues.epic_extra_day — "Epic extra day(s)" (2026-12-01, REQ-20261130-06): số ngày làm việc cộng
   * thêm vào ngày kết thúc THỰC TẾ (r4gDate / e2eEndDate) rồi mới so với Target cũ, trong đánh giá
   * pass/fail TTM-CNTT & TTM-E2E. null = không nới thời hạn (đọc là 0). */
  epicExtraDay?: number | null;
}

export type TtmAppliedKind = 'EXCEPTION' | 'NOT_APPLICABLE' | 'STANDARD';

/**
 * "Epic ngoại lệ" — why an Epic is outside every Time to Market calculation although it isn't
 * Cancelled (owner rule 2026-10-05, L02 of the TTM Dashboard 2 funnel). Both kinds go by that one
 * name since 2026-10-09:
 *   BLACK_LISTED    — declared in the black list (table black_listed_epics, menu "Epic ngoại lệ");
 *   PROJECT_NON_TTM — its project is marked "Time to Market = N" (Quản lý Dự án).
 * Since 2026-10-09 the Scoring Service does not judge such an Epic at all (score-epic.ts): it gets
 * the exception note only — no verdict, alert or recommendation — besides not being counted in the
 * funnel from L02 on, the TTM-CNTT (QLDA/QA) and TTM-E2E ratios, or the TTM Dashboard 2 widgets.
 */
export type TtmExclusion = 'BLACK_LISTED' | 'PROJECT_NON_TTM';

export interface ScoringHolidays {
  holidays: ReadonlySet<string>;
  /** "Ngày làm bù" — weekend dates declared working days; always win over holidays/weekends. */
  workdays: ReadonlySet<string>;
}

export interface ScoringTtmPolicy {
  epicComplexityType: EpicComplexity;
  fromTtmField: string;
  isActive: boolean;
  toTtmField: string;
  ttmType: 'TTM_CNTT' | 'TTM_E2E';
  workingDays: number;
  /** "Bộ ngân sách" this row belongs to (spec 2026-10-25 §17); absent = DEFAULT_POLICY_SET. A set only
   * holds the rows that differ — a missing (type, complexity) row is inherited from DEFAULT_POLICY_SET. */
  policySet?: string;
}

/** The budget set every Epic used before "Bộ ngân sách" existed (Tiêu chí Time to Market as configured today). */
export const DEFAULT_POLICY_SET = 'DEFAULT';

/** Bộ ngân sách of the rule `ttm-cntt-legacy-30d` (table ttm_policy_sets, migration 20261031). */
export const LEGACY_30D_POLICY_SET = 'legacy-30d';

/** Which "Bộ ngân sách" the Epic's TTM-CNTT / TTM-E2E numbers come from — set by the verdict rules of its Rule Group. */
export interface PolicySetSelection {
  cntt: string;
  e2e: string;
  /** Where Target_CNTT comes from: the budget (From +wd N−1, the default) or the Epic's "Kế hoạch ngoại lệ TTM". */
  cnttTarget?: CnttTargetSource;
}

export type CnttTargetSource = 'BUDGET' | 'EXCEPT_PLAN';

/** Epic dates a Rule Group can filter on (spec 2026-10-25 §6.1). */
export type RuleGroupDateField = 'jiraCreatedAt' | 'ideaApprovedDate' | 'startDate' | 'r4gDate' | 'dueDate';

/** One From/To bound of a Rule Group — both ends inclusive, null = open on that side. */
export interface RuleGroupDateRange {
  from: IsoDate | null;
  to: IsoDate | null;
}

/**
 * "Rule Group" (spec 2026-10-25): a range of Epics by their dates + the Rule objects that judge them. An Epic belongs
 * to the highest-priority enabled group whose every condition it meets; otherwise to the default group.
 */
export interface ScoringRuleGroup {
  id: number;
  name: string;
  /** 1 = highest. Ignored for the default group, which always comes last. */
  priority: number;
  isDefault: boolean;
  enabled: boolean;
  conditions: Partial<Record<RuleGroupDateField, RuleGroupDateRange>>;
  /** Also filter on the Epic's "TTM-applied": EXCEPTION = 'Ngoại lệ', STANDARD = blank / None / 'Theo quy định' / anything else. null/absent = any. */
  ttmApplied?: 'EXCEPTION' | 'STANDARD' | null;
  /** Ids of the selectable Rule objects (registry.ts) this group turns ON; unknown ids are ignored. */
  ruleIds: readonly string[];
  /** Ids of the rules this group turns OFF for its Epics, even when a lower group (or Default) turns them on. A rule
   * (slot) neither list names is inherited from the next matching group (spec 2026-10-26). Default never has any. */
  offRuleIds?: readonly string[];
}

/** The group an Epic was judged by, as stored on its scorecard. */
export interface ScorecardRuleGroup {
  id: number;
  name: string;
  isDefault: boolean;
}

export interface ScoringStatusAlertRule {
  epicComplexityType: EpicComplexity;
  epicStatus: string;
  /** Late alert = From date +wd ceil(percent × TTM-CNTT budget N of the Epic's set) — spec 2026-10-25 §17.6. */
  lateAlertPercent: number;
}

export interface ScoringScopeConfig {
  cnttFrom: string | null;
  cnttTo: string | null;
  qaFrom: string | null;
  qaTo: string | null;
}

export interface ScoringContext {
  /** Relative "now" — Vietnam calendar date. The service never reads the system clock. */
  asOf: IsoDate;
  holidays: ScoringHolidays;
  ttmPolicies: readonly ScoringTtmPolicy[];
  statusAlertRules: readonly ScoringStatusAlertRule[];
  scope: ScoringScopeConfig;
  parameters: ScoringParameters;
  /** Rule Groups (spec 2026-10-25). Absent or without a default group → the default group built in code
   * (DEFAULT_RULE_GROUP in registry.ts: every Rule object with defaultSelected), i.e. today's behavior. */
  ruleGroups?: readonly ScoringRuleGroup[];
  /** Identifies the rule code + configuration this scorecard was produced with. */
  rulesetVersion: string;
}

export interface Finding {
  badge: BadgeId;
  /** PHASE axis only. */
  subject?: TtmPhaseKey;
  message: string;
  evidence: Record<string, string | number | boolean | null>;
  /** Present = hidden by default (still returned for drill-down). */
  suppressedBy?: BadgeId[];
  /** RECOMMENDATION badges point back at the badge(s) that caused them. */
  relatedTo?: BadgeId[];
}

export interface PhaseDerived {
  baselineDate: IsoDate;
  isDone: boolean;
  isCurrent: boolean;
  /** Why the phase is (not) done — Story share / Pentest subtasks (story-phase.ts); null when nothing to add. */
  note: string | null;
}

/** Numbers the screens draw (stripes, phase columns) — computed once here, never re-derived in UI. */
export interface DerivedMetrics {
  complexity: EpicComplexity;
  /** "Bộ ngân sách" the TTM-CNTT / TTM-E2E budgets below were read from. */
  cnttPolicySet: string;
  e2ePolicySet: string;
  statusIndex: number;
  isCancelled: boolean;
  cnttFromDate: IsoDate | null;
  cnttBudgetWorkingDays: number | null;
  /** Target_CNTT = From +wd (N − 1), or the Epic's "Kế hoạch ngoại lệ TTM" date (cnttTargetSource). */
  cnttTargetDate: IsoDate | null;
  cnttTargetSource: CnttTargetSource;
  cnttLateAlertDate: IsoDate | null;
  cnttRemainingWorkingDays: number | null;
  cnttCalcBroken: boolean;
  e2eBaselineSourceDate: IsoDate | null;
  e2eBaselineFromJiraCreated: boolean;
  e2eBudgetWorkingDays: number | null;
  e2eTargetDate: IsoDate | null;
  e2eEndDate: IsoDate | null;
  e2eActualToDate: IsoDate | null;
  /** End date recorded, already reached (<= asOf) and not before T0. */
  e2eEndRecorded: boolean;
  e2eCalcBroken: boolean;
  releaseGraceDeadline: IsoDate | null;
  phases: Record<TtmPhaseKey, PhaseDerived> | null;
  /** issues.epic_extra_day (REQ-20261130-06): số ngày làm việc cộng thêm vào ngày kết thúc THỰC TẾ
   * (r4gDate / e2eEndDate) rồi mới so với Target cũ, trong đánh giá pass/fail TTM-CNTT & TTM-E2E.
   * Không dời Target hiển thị (cnttTargetDate/e2eTargetDate giữ nguyên). ≥ 0; 0 = không nới thời hạn. */
  epicExtraDay: number;
}

export interface IndexFlags {
  counted: boolean;
  eligible: boolean;
  pass: boolean;
  fail: boolean;
}

export interface IndexMembership {
  ttm: IndexFlags;
  qa: IndexFlags;
}

export interface EpicScorecard {
  epicKey: string;
  asOf: IsoDate;
  rulesetVersion: string;
  /** The Rule Group that judged the Epic; null for an "Epic ngoại lệ" (not judged at all). */
  ruleGroup: ScorecardRuleGroup | null;
  /** Every finding, suppressed ones included, sorted by badge precedence within axis. */
  findings: Finding[];
  indexMembership: IndexMembership;
  derived: DerivedMetrics;
  /** Only when the Epic has the active recommendation "Start sớm" (REC_EARLY_START). */
  earlyStart?: EarlyStartEvaluation | null;
}

/**
 * TTM-CNTT (QLDA) judged again with Start Date = Epic_Real_Start_Date (owner 2026-11-04, "Báo cáo Epic start sớm").
 * Same Rule Group, budget, data quality, scope and denominator as the Epic's own verdict — only T1 of the TTM-CNTT
 * verdict changes. It never replaces the Epic's verdict anywhere else.
 */
export interface EarlyStartEvaluation {
  startDate: IsoDate;
  realStartDate: IsoDate;
  /** Calendar days: Start Date − Epic_Real_Start_Date (> 0). */
  daysEarly: number;
  /** Target_CNTT counted from the real start date. */
  cnttTargetDate: IsoDate | null;
  /** TTM-CNTT (QLDA) membership with that verdict — read as "TTM_PASS" / "TTM_FAIL"… like scoringIndexFlags. */
  ttm: IndexFlags;
}
