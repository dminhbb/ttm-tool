import { addWorkingDays, diffWorkingDays, toIsoDate } from './dates';
import { DEFAULT_POLICY_SET } from './types';
import type { DerivedMetrics, EpicComplexity, EpicFacts, IsoDate, PhaseDerived, PolicySetSelection, ScoringContext, ScoringTtmPolicy, TtmPhaseKey } from './types';
import { exceptPlanProblem } from './ttm-applied';
import { evaluateStoryPhases } from './story-phase';

/**
 * Canonical Epic workflow. Jira's legacy "In Progress" is DEV. Owner rule 2026-10-05: 'MVP DONE'
 * (was spelled 'MVPDONE', which never matched Jira's "MVP Done"), PILOT and DONE are workflow
 * statuses of their own — DONE right after PILOT — and Pending / Reopened rank level with
 * "In Progress" (WORKFLOW_PEER_OF_DEV). The legacy engine keeps its own, older order in
 * ttm-phase-rules.ts.
 */
export const EPIC_WORKFLOW_ORDER = ['TO DO', 'IN PO', 'DESIGN', 'DEV', 'TEST', 'PENTEST', 'R4GOLIVE', 'MVP DONE', 'PILOT', 'DONE', 'RELEASED'] as const;
const STATUS_ALIASES: Record<string, string> = {
  'IN PROGRESS': 'DEV',
  'IN DEV': 'DEV',
  'PEN TEST': 'PENTEST',
  'READY FOR GOLIVE': 'R4GOLIVE',
  'READY4GOLIVE': 'R4GOLIVE',
  MVPDONE: 'MVP DONE',
};
/** Statuses that are not a step of the workflow but sit level with DEV ("In Progress") in it. */
const WORKFLOW_PEER_OF_DEV = new Set(['REOPENED', 'REOPEN']);

export function normalizeWorkflowStatus(status: string): string {
  const normalized = status.trim().toLocaleUpperCase('en-US').replace(/\s+/g, ' ');
  return STATUS_ALIASES[normalized] ?? normalized;
}

/** Reopened: an Epic taken back into work after it had moved on — possibly already past R4GOLIVE
 * with its R4G Date recorded (owner rule 2026-10-05: R8 doesn't apply to it, see data-quality.ts). */
export function isReopenedStatus(status: string): boolean {
  return WORKFLOW_PEER_OF_DEV.has(normalizeWorkflowStatus(status));
}

/** Pending / Reopened: outside the workflow steps, ranked level with DEV ("In Progress"). */
export function isDevPeerStatus(status: string): boolean {
  return isPendingStatus(status) || WORKFLOW_PEER_OF_DEV.has(normalizeWorkflowStatus(status));
}

/** Statuses outside the workflow (Cancelled, anything unrecognized) sort after RELEASED. */
export function workflowStatusIndex(status: string): number {
  const index = (EPIC_WORKFLOW_ORDER as readonly string[]).indexOf(normalizeWorkflowStatus(status));
  if (index !== -1) return index;
  return isDevPeerStatus(status) ? (EPIC_WORKFLOW_ORDER as readonly string[]).indexOf('DEV') : EPIC_WORKFLOW_ORDER.length;
}

/** Status filter menus: workflow order (Pending / Reopened next to In Progress), then by name;
 * Cancelled and unrecognized statuses last. */
export function compareWorkflowStatus(a: string, b: string): number {
  return workflowStatusIndex(a) - workflowStatusIndex(b) || a.localeCompare(b);
}

export const STATUS_INDEX = {
  DESIGN: workflowStatusIndex('DESIGN'),
  DEV: workflowStatusIndex('DEV'),
  R4GOLIVE: workflowStatusIndex('R4GOLIVE'),
  RELEASED: workflowStatusIndex('RELEASED'),
} as const;

export function isCancelledStatus(status: string): boolean {
  return /cancel/i.test(status);
}

export function isPendingStatus(status: string): boolean {
  return /pending/i.test(status);
}

export const PHASE_KEYS: readonly TtmPhaseKey[] = ['DESIGN', 'DEV', 'TEST', 'PENTEST', 'R4GOLIVE'];

/**
 * Owner rule 2026-11-26: a phase is never "Trễ pha" once a LATER phase is done or the Epic is Released —
 * the Epic is past it. `isDone` is the per-phase completion map (index over `PHASE_KEYS`); the same helper
 * backs the Quản trị Epic cell colour (`laterPhaseDoneFor`) and the PHASE rule so both agree on what counts
 * as "a later phase done".
 */
export function isPhaseExcusedByLater(isDone: Record<TtmPhaseKey, boolean>, index: number, released: boolean): boolean {
  return released || PHASE_KEYS.slice(index + 1).some((later) => isDone[later]);
}

/** Active "Tiêu chí Time to Market" row for (type, complexity) in a "Bộ ngân sách" (spec 2026-10-25 §17): a set only
 * holds the rows that differ, so a row it lacks is inherited from DEFAULT_POLICY_SET. */
export function findActivePolicy(policies: readonly ScoringTtmPolicy[], ttmType: ScoringTtmPolicy['ttmType'], complexity: EpicComplexity, policySet: string = DEFAULT_POLICY_SET): ScoringTtmPolicy | null {
  const inSet = (set: string) => policies.find((policy) => policy.isActive && policy.ttmType === ttmType && policy.epicComplexityType === complexity && (policy.policySet ?? DEFAULT_POLICY_SET) === set);
  return inSet(policySet) ?? (policySet === DEFAULT_POLICY_SET ? null : inSet(DEFAULT_POLICY_SET)) ?? null;
}

/** Policy "From/To TTM Field" → the Epic's date (the aliases of the retired compliance engine). */
function fieldDate(facts: EpicFacts, field: string): IsoDate | null {
  const normalized = field.trim().toLocaleUpperCase('en-US').replace(/[ _-]+/g, '');
  if (normalized === 'IDEAAPPROVEDDATE' || normalized === 'IDEAAPPROVED') return facts.ideaApprovedDate;
  if (normalized === 'STARTDATE' || normalized === 'START') return facts.startDate;
  if (normalized === 'R4GDATE' || normalized === 'R4G' || normalized === 'READY4GOLIVEDATE') return facts.r4gDate;
  if (normalized === 'DUEDATE' || normalized === 'DUE') return facts.dueDate;
  return null;
}

/** Working days from the From date to the late-alert date: ceil(percent × budget). The 0.01 day tolerance absorbs the
 * 4-decimal rounding of the stored percent (e.g. 7/30 → 23,3333 % must give 7 days, not 8). */
export function lateOffsetDays(percent: number, budget: number): number {
  return Math.max(0, Math.ceil((percent / 100) * budget - 0.01));
}

/** Late-alert percent of the budget for (complexity, status); DEV/TEST/PENTEST inherit "In Progress" when not
 * configured on their own — same lookup as resolveOffsetRule in ttm-rules.ts. */
export function resolveLatePercent(ctx: ScoringContext, complexity: EpicComplexity, status: string): number | null {
  const normalized = status.trim().toLocaleUpperCase('en-US');
  const matches = (ruleStatus: string) => ruleStatus.trim().toLocaleUpperCase('en-US');
  const configured = ctx.statusAlertRules.find((rule) => rule.epicComplexityType === complexity && matches(rule.epicStatus) === normalized);
  if (configured) return configured.lateAlertPercent;
  if (['DEV', 'TEST', 'PENTEST'].includes(normalized)) {
    const inherited = ctx.statusAlertRules.find((rule) => rule.epicComplexityType === complexity && matches(rule.epicStatus) === 'IN PROGRESS');
    if (inherited) return inherited.lateAlertPercent;
  }
  return null;
}

/**
 * Phase baselines — the walk of the retired computeTtmPhaseBaselines: Start Date is day 1,
 * DESIGN rounds its share UP, DEV/TEST/PENTEST/R4GOLIVE round DOWN, each phase walks forward from
 * the previous phase's date, and R4GOLIVE is pinned to Start + (N − 1) = Target_CNTT.
 */
export function computePhaseBaselines(startDate: IsoDate, budget: number, percentages: Record<TtmPhaseKey, number>, ctx: ScoringContext): Record<TtmPhaseKey, IsoDate> {
  const result = {} as Record<TtmPhaseKey, IsoDate>;
  let cursor = startDate;
  PHASE_KEYS.forEach((phase, index) => {
    const share = budget * percentages[phase];
    const roundedShare = phase === 'DESIGN' ? Math.ceil(share) : Math.floor(share);
    const workingDays = Math.max(0, roundedShare - (index === 0 ? 1 : 0));
    cursor = addWorkingDays(cursor, workingDays, ctx.holidays);
    result[phase] = cursor;
  });
  result.R4GOLIVE = addWorkingDays(startDate, Math.max(0, budget - 1), ctx.holidays);
  return result;
}

/** The phase the Epic is in (the dot), or null once it's Released or every phase is done (owner rule 2026-11-08). */
function resolveCurrentPhase(statusIndex: number, done: Record<TtmPhaseKey, boolean>, released: boolean): TtmPhaseKey | null {
  if (released || PHASE_KEYS.every((phase) => done[phase])) return null;
  if (statusIndex === STATUS_INDEX.DESIGN) return 'DESIGN';
  if (statusIndex >= STATUS_INDEX.R4GOLIVE) return 'R4GOLIVE';
  if (!done.DEV) return 'DEV';
  if (!done.TEST) return 'TEST';
  if (!done.PENTEST) return 'PENTEST';
  return 'R4GOLIVE';
}

/** `policySets`: the "Bộ ngân sách" of the Epic's Rule Group verdict rules (rule-groups.ts policySetsOf) — the budgets,
 * Targets, late-alert dates and phase baselines below all come from it. */
export function deriveMetrics(facts: EpicFacts, ctx: ScoringContext, policySets: PolicySetSelection = { cntt: DEFAULT_POLICY_SET, e2e: DEFAULT_POLICY_SET }): DerivedMetrics {
  const complexity: EpicComplexity = facts.complexity ?? 'CT-Lv12';
  const statusIndex = workflowStatusIndex(facts.status);
  const isCancelled = isCancelledStatus(facts.status);
  const { holidays } = ctx;
  // "Epic extra day(s)" (REQ-20261130-06): số ngày làm việc cộng thêm vào ngày kết thúc THỰC TẾ khi
  // đánh giá pass/fail TTM-CNTT & TTM-E2E. null/âm → 0 (không nới thời hạn). Không dời Target hiển thị.
  const epicExtraDay = Math.max(0, facts.epicExtraDay ?? 0);

  // ---- TTM-CNTT ----
  const cnttPolicy = findActivePolicy(ctx.ttmPolicies, 'TTM_CNTT', complexity, policySets.cntt);
  // "Kế hoạch ngoại lệ TTM": the Epic's own date is the Target and N = the working days from Start Date to it (day 1 =
  // Start Date, like the budget), so the late alert (% of N) and the phase baselines follow it. A plan that can't be
  // used (blank, unreadable, before Start Date, absurdly far — rule R11 flags those) falls back to the budget.
  const exceptPlan = policySets.cnttTarget === 'EXCEPT_PLAN' && !exceptPlanProblem(facts.exceptPlanRaw, facts.startDate) ? facts.exceptPlanDate ?? null : null;
  const cnttBudget = exceptPlan && facts.startDate ? diffWorkingDays(facts.startDate, exceptPlan, holidays) + 1 : cnttPolicy?.workingDays ?? null;
  const cnttFromDate = exceptPlan && facts.startDate ? facts.startDate : cnttPolicy ? fieldDate(facts, cnttPolicy.fromTtmField) : null;
  const cnttTargetDate = exceptPlan ?? (cnttFromDate && cnttBudget ? addWorkingDays(cnttFromDate, Math.max(0, cnttBudget - 1), holidays) : null);
  const latePercent = resolveLatePercent(ctx, complexity, facts.status);
  const cnttLateAlertDate = cnttFromDate && cnttBudget && latePercent !== null ? addWorkingDays(cnttFromDate, lateOffsetDays(latePercent, cnttBudget), holidays) : null;
  const cnttCalcBroken = !facts.startDate || Boolean(facts.r4gDate && facts.r4gDate < facts.startDate);

  // ---- TTM-E2E ----
  const e2ePolicy = findActivePolicy(ctx.ttmPolicies, 'TTM_E2E', complexity, policySets.e2e);
  const e2eBudget = e2ePolicy?.workingDays ?? null;
  const e2eBaselineSourceDate = facts.ideaApprovedDate ?? toIsoDate(facts.jiraCreatedAt);
  // Target_E2E = T0 +wd (N − 1) — T0 is day 1, same convention as Target_CNTT (decision 2026-10-01).
  const e2eTargetDate = e2eBaselineSourceDate && e2eBudget ? addWorkingDays(e2eBaselineSourceDate, Math.max(0, e2eBudget - 1), holidays) : null;
  const endField = (e2ePolicy?.toTtmField ?? 'R4G_DATE').trim().toLocaleUpperCase('en-US').replace(/[ _-]+/g, '');
  const e2eEndDate = endField === 'DUEDATE' ? facts.dueDate : facts.r4gDate;
  const endRecorded = Boolean(e2eEndDate && e2eEndDate <= ctx.asOf && e2eBaselineSourceDate && e2eEndDate >= e2eBaselineSourceDate);
  const e2eActualToDate = endRecorded ? e2eEndDate : ctx.asOf;
  const e2eCalcBroken = Boolean(facts.ideaApprovedDate && facts.r4gDate && facts.r4gDate < facts.ideaApprovedDate);

  // ---- Release ----
  const releaseGraceDeadline = facts.r4gDate ? addWorkingDays(facts.r4gDate, ctx.parameters['release.graceWorkingDays'], holidays) : null;

  // ---- Phases (need T1 + a TTM-CNTT budget) ----
  let phases: DerivedMetrics['phases'] = null;
  if (facts.startDate && cnttBudget) {
    const baselines = computePhaseBaselines(facts.startDate, cnttBudget, ctx.parameters['phase.percentages'], ctx);
    const completion = facts.phaseCompletion;
    const evaluation = completion ? evaluateStoryPhases(completion, ctx.parameters) : null;
    const doneOf: Record<TtmPhaseKey, boolean> = evaluation?.done ?? { DESIGN: false, DEV: false, TEST: false, PENTEST: false, R4GOLIVE: false };
    const released = statusIndex === STATUS_INDEX.RELEASED || (completion?.releasedDone ?? false);
    const current = resolveCurrentPhase(statusIndex, doneOf, released);
    phases = Object.fromEntries(PHASE_KEYS.map((phase): [TtmPhaseKey, PhaseDerived] => [phase, {
      baselineDate: baselines[phase],
      isDone: doneOf[phase],
      isCurrent: phase === current,
      note: evaluation?.notes[phase] ?? null,
    }])) as Record<TtmPhaseKey, PhaseDerived>;
  }

  return {
    complexity,
    cnttPolicySet: policySets.cntt,
    e2ePolicySet: policySets.e2e,
    statusIndex,
    isCancelled,
    cnttFromDate,
    cnttBudgetWorkingDays: cnttBudget,
    cnttTargetDate,
    cnttTargetSource: exceptPlan ? 'EXCEPT_PLAN' : 'BUDGET',
    cnttLateAlertDate,
    cnttRemainingWorkingDays: cnttTargetDate ? diffWorkingDays(ctx.asOf, cnttTargetDate, holidays) : null,
    cnttCalcBroken,
    e2eBaselineSourceDate,
    e2eBaselineFromJiraCreated: !facts.ideaApprovedDate && Boolean(e2eBaselineSourceDate),
    e2eBudgetWorkingDays: e2eBudget,
    e2eTargetDate,
    e2eEndDate,
    e2eActualToDate,
    e2eEndRecorded: endRecorded,
    e2eCalcBroken,
    releaseGraceDeadline,
    phases,
    epicExtraDay,
  };
}
