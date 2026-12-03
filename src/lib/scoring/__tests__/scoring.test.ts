import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BADGES, BADGE_BY_ID, BADGE_LIST, FINDING_GROUPS, SCORING_AXES, SUPPRESSIONS } from '../catalog';
import type { BadgeId } from '../catalog';
import { addWorkingDays, addWorkingDaysIfPositive, diffWorkingDays, toIsoDate } from '../dates';
import { compareWorkflowStatus, deriveMetrics, STATUS_INDEX, workflowStatusIndex } from '../derive';
import { resolveScoringParameters } from '../parameters';
import { hasDataAnomalyBadge, scoreEpic } from '../score-epic';
import { activeFindings, badgeCodesOf, hasBadge, indexFlagsOf, primaryFinding } from '../select';
import { DEFAULT_RULE_GROUP } from '../registry';
import type { EpicFacts, ScoringContext, ScoringRuleGroup } from '../types';
import { makeContext, makeFacts, withoutRules } from './fixtures';

const NO_HOLIDAYS = { holidays: new Set<string>(), workdays: new Set<string>() };

function active(facts: EpicFacts, ctx: ScoringContext): Set<BadgeId> {
  return new Set(activeFindings(scoreEpic(facts, ctx)).map((item) => item.badge));
}

describe('catalog', () => {
  it('every badge belongs to exactly one known axis and one known group, ids unique', () => {
    const axes = new Set(SCORING_AXES.map((axis) => axis.id));
    const groups = new Set(FINDING_GROUPS.map((group) => group.id));
    const ids = new Set<string>();
    for (const badge of BADGES) {
      assert.ok(axes.has(badge.axis), `${badge.id} axis`);
      assert.ok(groups.has(badge.group), `${badge.id} group`);
      assert.ok(!ids.has(badge.id), `${badge.id} duplicated`);
      ids.add(badge.id);
    }
  });

  it('suppression rules only reference catalog badges', () => {
    for (const rule of SUPPRESSIONS) {
      assert.ok(BADGE_BY_ID.has(rule.when));
      rule.suppress.forEach((badge) => assert.ok(BADGE_BY_ID.has(badge)));
    }
  });

  it('decisions of 2026-09-29 are reflected', () => {
    assert.equal(BADGE_BY_ID.get('CNTT_STATUS_MISMATCH')?.group, 'RECOMMENDATION');
    assert.equal(BADGE_BY_ID.get('RELEASE_STATUS_MISMATCH')?.group, 'RECOMMENDATION');
    assert.equal(BADGE_BY_ID.get('ANOMALY_R2_PENDING_TOO_LONG')?.group, 'RECOMMENDATION');
    assert.equal(BADGE_BY_ID.get('RELEASE_JUSTIFY_GOLIVE')?.group, 'FAIL');
    assert.equal(BADGE_BY_ID.get('RELEASE_WAITING_GOLIVE')?.group, 'ALERT');
    assert.equal(BADGE_BY_ID.get('PHASE_DONE')?.group, 'NOTE');
    assert.ok(!BADGE_LIST.some((badge) => badge.label === 'Cảnh báo sớm'));
  });
});

describe('dates', () => {
  it('adds and diffs working days independent of time zone, honoring holidays and makeup days', () => {
    assert.equal(addWorkingDays('2026-08-07', 1, NO_HOLIDAYS), '2026-08-10'); // Fri → Mon
    assert.equal(addWorkingDays('2026-08-03', 14, NO_HOLIDAYS), '2026-08-21');
    const holidays = { holidays: new Set(['2026-08-10']), workdays: new Set(['2026-08-08']) };
    assert.equal(addWorkingDays('2026-08-07', 1, holidays), '2026-08-08'); // makeup Saturday
    assert.equal(addWorkingDays('2026-08-08', 1, holidays), '2026-08-11'); // skips holiday Monday
    assert.equal(diffWorkingDays('2026-08-03', '2026-08-21', NO_HOLIDAYS), 14);
    assert.equal(diffWorkingDays('2026-08-21', '2026-08-03', NO_HOLIDAYS), -14);
    assert.equal(toIsoDate('2026-07-20 10:23:00+07'), '2026-07-20');
  });

  it('addWorkingDaysIfPositive (REQ-20261130-06): chỉ cộng extra khi date khác null và extra > 0, ngược lại trả nguyên', () => {
    assert.equal(addWorkingDaysIfPositive('2026-08-18', 2, NO_HOLIDAYS), '2026-08-20');
    assert.equal(addWorkingDaysIfPositive('2026-08-18', 0, NO_HOLIDAYS), '2026-08-18');
    assert.equal(addWorkingDaysIfPositive('2026-08-18', -3, NO_HOLIDAYS), '2026-08-18');
    assert.equal(addWorkingDaysIfPositive(null, 5, NO_HOLIDAYS), null);
  });
});

describe('TTM-CNTT', () => {
  const ctx = makeContext();

  it('Target_CNTT = T1 +wd (N − 1) — Start Date is day 1', () => {
    assert.equal(deriveMetrics(makeFacts(), ctx).cnttTargetDate, '2026-08-21');
  });

  it('epic_extra_day (REQ-20261130-06): normalized ≥ 0 in DerivedMetrics, and does NOT move the displayed Target', () => {
    assert.equal(deriveMetrics(makeFacts({ epicExtraDay: 5 }), ctx).epicExtraDay, 5);
    assert.equal(deriveMetrics(makeFacts({ epicExtraDay: null }), ctx).epicExtraDay, 0);
    assert.equal(deriveMetrics(makeFacts({ epicExtraDay: -3 }), ctx).epicExtraDay, 0);
    // Target hiển thị giữ nguyên (dời ngày kết thúc thực tế, không dời Target).
    assert.equal(deriveMetrics(makeFacts({ epicExtraDay: 5 }), ctx).cnttTargetDate, '2026-08-21');
  });

  it('asOf boundaries around Target without R4G: last day on time, next day Fail', () => {
    assert.ok(!active(makeFacts(), makeContext({ asOf: '2026-08-21' })).has('CNTT_FAIL'));
    assert.ok(active(makeFacts(), makeContext({ asOf: '2026-08-22' })).has('CNTT_FAIL'));
  });

  it('Cảnh báo muộn from T1 + late offset up to Target; no early warning badge at all', () => {
    const lateDate = addWorkingDays('2026-08-03', 13, NO_HOLIDAYS); // DEV inherits "In Progress"
    assert.ok(!active(makeFacts(), makeContext({ asOf: addWorkingDays(lateDate, -1, NO_HOLIDAYS) })).has('CNTT_LATE'));
    assert.ok(active(makeFacts(), makeContext({ asOf: lateDate })).has('CNTT_LATE'));
  });

  it('R4G on time and reached + status ≥ R4GOLIVE → Đạt; R4G after Target → Fail', () => {
    const facts = makeFacts({ r4gDate: '2026-08-21', status: 'R4GOLIVE' });
    assert.ok(active(facts, ctx).has('CNTT_PASS'));
    assert.ok(active({ ...facts, r4gDate: '2026-08-24' }, ctx).has('CNTT_FAIL'));
  });

  it('Thiếu lý do Fail TTM: emitted when CNTT_FAIL and all reason fields are empty/none; cleared once any is filled', () => {
    const failFacts = makeFacts({ r4gDate: '2026-08-24', status: 'R4GOLIVE' });
    const badgesMissing = active(failFacts, ctx);
    assert.ok(badgesMissing.has('CNTT_FAIL'));
    assert.ok(badgesMissing.has('REC_MISSING_FAIL_REASON'));

    // String "none" (case-insensitive) or whitespace is still considered empty
    const noneFacts = makeFacts({ r4gDate: '2026-08-24', status: 'R4GOLIVE', khauDev: 'None', khauBa: '   ' });
    assert.ok(active(noneFacts, ctx).has('REC_MISSING_FAIL_REASON'));

    // If any reason field is filled, badge is NOT emitted
    const filledFacts = makeFacts({ r4gDate: '2026-08-24', status: 'R4GOLIVE', khauDev: 'Chậm dev backend' });
    const badgesFilled = active(filledFacts, ctx);
    assert.ok(badgesFilled.has('CNTT_FAIL'));
    assert.ok(!badgesFilled.has('REC_MISSING_FAIL_REASON'));

    // Passing Epic does not get the recommendation even if fields are empty
    const passFacts = makeFacts({ r4gDate: '2026-08-21', status: 'R4GOLIVE' });
    assert.ok(!active(passFacts, ctx).has('REC_MISSING_FAIL_REASON'));
  });

  it('Thiếu lý do (2026-10-14): only a Fail with an R4G Date later than the Target — khâu fail and phòng chịu TN chính', () => {
    // Fail because the R4G Date is late → both warnings while every field is empty.
    const lateR4g = active(makeFacts({ r4gDate: '2026-08-24', status: 'R4GOLIVE' }), ctx);
    assert.ok(lateR4g.has('REC_MISSING_FAIL_REASON') && lateR4g.has('REC_MISSING_RESPONSIBLE_DEPARTMENT'));
    // Fail because the R4G Date is still missing past the Target → neither.
    const missingR4g = active(makeFacts(), makeContext({ asOf: '2026-08-22' }));
    assert.ok(missingR4g.has('CNTT_FAIL'));
    assert.ok(!missingR4g.has('REC_MISSING_FAIL_REASON') && !missingR4g.has('REC_MISSING_RESPONSIBLE_DEPARTMENT'));
    // Each warning clears on its own field ("none" / blanks still count as empty).
    const withDepartment = active(makeFacts({ r4gDate: '2026-08-24', status: 'R4GOLIVE', responsibleDepartment: 'Phòng PTUD' }), ctx);
    assert.ok(withDepartment.has('REC_MISSING_FAIL_REASON') && !withDepartment.has('REC_MISSING_RESPONSIBLE_DEPARTMENT'));
    assert.ok(active(makeFacts({ r4gDate: '2026-08-24', status: 'R4GOLIVE', responsibleDepartment: ' none ' }), ctx).has('REC_MISSING_RESPONSIBLE_DEPARTMENT'));
    // main_fail_dept = "None" (what Jira sends for an empty field) means missing too.
    assert.ok(active(makeFacts({ r4gDate: '2026-08-24', status: 'R4GOLIVE', responsibleDepartment: 'None' }), ctx).has('REC_MISSING_RESPONSIBLE_DEPARTMENT'));
    assert.ok(active(makeFacts({ r4gDate: '2026-08-24', status: 'R4GOLIVE', responsibleDepartment: 'NONE' }), ctx).has('REC_MISSING_RESPONSIBLE_DEPARTMENT'));
    const withStage = active(makeFacts({ r4gDate: '2026-08-24', status: 'R4GOLIVE', khauDev: 'Chậm dev' }), ctx);
    assert.ok(!withStage.has('REC_MISSING_FAIL_REASON') && withStage.has('REC_MISSING_RESPONSIBLE_DEPARTMENT'));
    // A passing Epic gets neither.
    assert.ok(!active(makeFacts({ r4gDate: '2026-08-21', status: 'R4GOLIVE' }), ctx).has('REC_MISSING_RESPONSIBLE_DEPARTMENT'));
  });

  it('Sai Status (2026-10-01): with R8 switched off, R4G reached on time but status < R4GOLIVE → still Đạt, plus the Sai Status recommendation', () => {
    const r8Off = withoutRules('dq-r8');
    const card = scoreEpic(makeFacts({ r4gDate: '2026-08-20', status: 'TEST' }), makeContext({ ...r8Off }));
    assert.ok(hasBadge(card, 'CNTT_STATUS_MISMATCH'));
    assert.ok(hasBadge(card, 'CNTT_PASS'));
    assert.deepEqual(card.indexMembership.ttm, { counted: true, eligible: true, pass: true, fail: false });
    // A future-dated R4G Date gets neither badge until asOf reaches it.
    const future = active(makeFacts({ r4gDate: '2026-08-20', status: 'TEST' }), makeContext({ asOf: '2026-08-10', ...r8Off }));
    assert.ok(!future.has('CNTT_PASS') && !future.has('CNTT_STATUS_MISMATCH'));
  });

  it('R8 (2026-10-04): the same Epic is "Sai lệch dữ liệu" by default — no Đạt / Sai Status, out of the denominator', () => {
    const card = scoreEpic(makeFacts({ r4gDate: '2026-08-20', status: 'TEST' }), ctx);
    assert.ok(hasBadge(card, 'ANOMALY_R8_R4G_DATE_BEFORE_R4GOLIVE'));
    assert.ok(!card.findings.some((item) => ['CNTT_PASS', 'CNTT_STATUS_MISMATCH', 'E2E_PASS', 'E2E_STATUS_MISMATCH'].includes(item.badge)));
    assert.deepEqual(card.indexMembership.ttm, { counted: true, eligible: false, pass: false, fail: false });
  });

  it('Sai lệch dữ liệu is checked first: no Đạt/Fail/Cảnh báo muộn/Sai Status on any TTM axis', () => {
    const late = makeContext({ asOf: '2026-12-01' });
    const failing = scoreEpic(makeFacts({ requirementLevel: '' }), late);
    assert.ok(hasBadge(failing, 'ANOMALY_R5_MISSING_REQUIREMENT_LEVEL'));
    assert.ok(!failing.findings.some((item) => ['CNTT_FAIL', 'CNTT_LATE', 'CNTT_PASS', 'CNTT_STATUS_MISMATCH', 'E2E_FAIL', 'E2E_PASS', 'E2E_STATUS_MISMATCH'].includes(item.badge)));
    assert.deepEqual(failing.indexMembership.ttm, { counted: true, eligible: false, pass: false, fail: false });
    const passing = scoreEpic(makeFacts({ requirementLevel: '', r4gDate: '2026-08-20', status: 'TEST' }), late);
    assert.ok(!passing.findings.some((item) => item.badge === 'CNTT_PASS' || item.badge === 'E2E_PASS'));
    // "Pending lâu" (R2) and Release "Sai Status" (R7) are recommendations — they don't gate.
    assert.ok(active(makeFacts({ status: 'Pending' }), late).has('CNTT_FAIL'));
    // A disabled anomaly rule doesn't gate either.
    assert.ok(active(makeFacts({ requirementLevel: '' }), makeContext({ asOf: '2026-12-01', ...withoutRules('dq-r5') })).has('CNTT_FAIL'));
  });

  it('future R4G Date at R4GOLIVE: "Sai lệch dữ liệu" (R10, 2026-10-09) — with R10 off it is "chưa kết luận" as before (Q3)', () => {
    const facts = makeFacts({ r4gDate: '2026-08-20', status: 'R4GOLIVE' });
    const card = scoreEpic(facts, makeContext({ asOf: '2026-08-10' }));
    assert.ok(hasBadge(card, 'ANOMALY_R10_R4G_DATE_IN_FUTURE') && !hasBadge(card, 'CNTT_PASS'));
    assert.deepEqual(card.indexMembership.ttm, { counted: true, eligible: false, pass: false, fail: false });
    const r10Off = scoreEpic(facts, makeContext({ asOf: '2026-08-10', ...withoutRules('dq-r10') }));
    assert.ok(!hasBadge(r10Off, 'CNTT_PASS'));
    assert.deepEqual(r10Off.indexMembership.ttm, { counted: true, eligible: true, pass: false, fail: false });
  });

  it('missing Start Date → Không tính được, hides every other CNTT badge, recommends filling T1', () => {
    const card = scoreEpic(makeFacts({ startDate: null }), makeContext({ asOf: '2026-12-01' }));
    assert.equal(primaryFinding(card, 'TTM_CNTT')?.badge, 'CNTT_CALC_BROKEN');
    assert.ok(hasBadge(card, 'REC_FILL_START_DATE'));
    assert.ok(hasBadge(card, 'PHASE_NOT_COMPUTABLE'));
  });

  it('Cancelled → Không áp dụng, never counted in the Index', () => {
    const card = scoreEpic(makeFacts({ status: 'Cancelled' }), makeContext({ asOf: '2026-12-01' }));
    assert.equal(primaryFinding(card, 'TTM_CNTT')?.badge, 'CNTT_NOT_APPLICABLE');
    assert.ok(card.findings.some((item) => item.badge === 'CNTT_FAIL' && item.suppressedBy?.includes('CNTT_NOT_APPLICABLE')));
    assert.equal(card.indexMembership.ttm.counted, false);
  });

  it('out of "Phạm vi" → verdicts hidden (not dropped) and excluded from the Index', () => {
    const scoped = makeContext({ asOf: '2026-12-01', scope: { cnttFrom: '2027-01-01', cnttTo: null, qaFrom: null, qaTo: null } });
    const card = scoreEpic(makeFacts(), scoped);
    assert.ok(hasBadge(card, 'SCOPE_CNTT_OUT'));
    assert.ok(card.findings.some((item) => item.badge === 'CNTT_FAIL' && item.suppressedBy?.includes('SCOPE_CNTT_OUT')));
    assert.equal(card.indexMembership.ttm.counted, false);
  });

  it('epic_extra_day (REQ-20261130-06): cộng extra ngày làm việc vào R4G Date rồi so với Target cũ — chỉ còn FAIL khi (r4gDate + extra) > target', () => {
    // Target_CNTT = 2026-08-21 (CT-Lv12, start 2026-08-03 + 14 wd). asOf = 2026-09-01 nên R4G đã qua, không bị R8.
    // extra = 0: r4gDate sớm hơn target vẫn Đạt (không đổi so với trước).
    assert.ok(active(makeFacts({ r4gDate: '2026-08-20', status: 'R4GOLIVE' }), makeContext()).has('CNTT_PASS'));
    assert.ok(!active(makeFacts({ r4gDate: '2026-08-20', status: 'R4GOLIVE' }), makeContext()).has('CNTT_FAIL'));
    // extra = 2, r4gDate = 2026-08-18: (18 + 2 wd) = 2026-08-20 ≤ target → vẫn Đạt.
    assert.ok(active(makeFacts({ r4gDate: '2026-08-18', epicExtraDay: 2, status: 'R4GOLIVE' }), makeContext()).has('CNTT_PASS'));
    // extra = 2, r4gDate = 2026-08-19: (19 + 2 wd) = 2026-08-21 = target → vẫn Đạt.
    assert.ok(active(makeFacts({ r4gDate: '2026-08-19', epicExtraDay: 2, status: 'R4GOLIVE' }), makeContext()).has('CNTT_PASS'));
    // extra = 2, r4gDate = 2026-08-20: (20 + 2 wd) = 2026-08-24 > target → Fail.
    assert.ok(active(makeFacts({ r4gDate: '2026-08-20', epicExtraDay: 2, status: 'R4GOLIVE' }), makeContext()).has('CNTT_FAIL'));
  });
});

describe('TTM-E2E', () => {
  it('Target_E2E = T0 +wd (N − 1); without an end date the Epic fails once asOf passes Target', () => {
    const facts = makeFacts();
    const target = deriveMetrics(facts, makeContext()).e2eTargetDate!;
    assert.equal(target, addWorkingDays('2026-07-27', 19, NO_HOLIDAYS));
    assert.ok(!active(facts, makeContext({ asOf: target })).has('E2E_FAIL'));
    assert.ok(active(facts, makeContext({ asOf: addWorkingDays(target, 1, NO_HOLIDAYS) })).has('E2E_FAIL'));
  });

  it('Đạt: end date reached and ≤ Target — no Released requirement; status < R4GOLIVE adds Sai Status', () => {
    const target = deriveMetrics(makeFacts(), makeContext()).e2eTargetDate!;
    const late = makeContext({ asOf: '2026-12-01' });
    const atR4g = active(makeFacts({ r4gDate: target, status: 'R4GOLIVE' }), late);
    assert.ok(atR4g.has('E2E_PASS') && !atR4g.has('E2E_STATUS_MISMATCH'));
    // Status < R4GOLIVE with an R4G Date is a data anomaly (R8) since 2026-10-04 — "Sai Status" only shows with R8 off.
    const lowStatus = active(makeFacts({ r4gDate: target, status: 'TEST' }), makeContext({ asOf: '2026-12-01', ...withoutRules('dq-r8') }));
    assert.ok(lowStatus.has('E2E_PASS') && lowStatus.has('E2E_STATUS_MISMATCH'));
    assert.ok(active(makeFacts({ r4gDate: addWorkingDays(target, 1, NO_HOLIDAYS), status: 'Released' }), late).has('E2E_FAIL'));
    // Future-dated end is "Sai lệch dữ liệu" (R10) since 2026-10-09 — no TTM-E2E verdict either way.
    const lateFuture = makeFacts({ r4gDate: addWorkingDays(target, 1, NO_HOLIDAYS), status: 'R4GOLIVE' });
    for (const facts of [makeFacts({ r4gDate: target, status: 'R4GOLIVE' }), lateFuture]) {
      const badges = active(facts, makeContext({ asOf: '2026-08-03' }));
      assert.ok(badges.has('ANOMALY_R10_R4G_DATE_IN_FUTURE') && !badges.has('E2E_PASS') && !badges.has('E2E_FAIL'));
    }
    // With R10 off: not judged yet when on time, already Fail when past Target.
    const before = makeContext({ asOf: '2026-08-03', ...withoutRules('dq-r10') });
    const onTimeFuture = active(makeFacts({ r4gDate: target, status: 'R4GOLIVE' }), before);
    assert.ok(!onTimeFuture.has('E2E_PASS') && !onTimeFuture.has('E2E_FAIL'));
    assert.ok(active(lateFuture, before).has('E2E_FAIL'));
  });

  it('missing T0 → baseline from Jira creation date + recommendation', () => {
    const codes = active(makeFacts({ ideaApprovedDate: null }), makeContext());
    assert.ok(codes.has('E2E_BASELINE_FROM_JIRA_CREATED'));
    assert.ok(codes.has('REC_FILL_IDEA_APPROVED_DATE'));
  });

  it('epic_extra_day (REQ-20261130-06): cộng extra ngày làm việc vào ngày kết thúc rồi so với Target cũ — chỉ còn FAIL khi (end + extra) > target', () => {
    // Target_E2E = 2026-08-21 (T0 2026-07-27 + 19 wd). end = r4gDate; asOf = 2026-09-01 nên end quá khứ, không bị R8/R10.
    // extra = 2, end = 2026-08-19: (19 + 2 wd) = 2026-08-21 = target → Đạt.
    assert.ok(active(makeFacts({ r4gDate: '2026-08-19', epicExtraDay: 2, status: 'R4GOLIVE' }), makeContext()).has('E2E_PASS'));
    // extra = 2, end = 2026-08-20: (20 + 2 wd) = 2026-08-24 > target → Fail.
    assert.ok(active(makeFacts({ r4gDate: '2026-08-20', epicExtraDay: 2, status: 'R4GOLIVE' }), makeContext()).has('E2E_FAIL'));
  });
});

describe('Release', () => {
  // Change ID present: these cases are about the golive badges, not "Thiếu Change ID" (2026-11-09).
  const base = makeFacts({ status: 'R4GOLIVE', r4gDate: '2026-08-20', changeIdAmt: 'AMT-1' });
  it('Chờ golive inside grace; nothing once status is past R4GOLIVE (early warning removed); Giải trình after grace', () => {
    assert.ok(active(base, makeContext({ asOf: '2026-08-24' })).has('RELEASE_WAITING_GOLIVE'));
    const past = active({ ...base, status: 'MVPDONE' }, makeContext({ asOf: '2026-08-24' }));
    assert.ok(![...past].some((badge) => badge.startsWith('RELEASE_')));
    assert.ok(active(base, makeContext({ asOf: '2026-08-28' })).has('RELEASE_JUSTIFY_GOLIVE'));
  });

  it('former R7: Due on time but not Released → Sai Status (Release), not a data anomaly', () => {
    const card = scoreEpic({ ...base, dueDate: '2026-08-25' }, makeContext({ asOf: '2026-08-26' }));
    assert.ok(hasBadge(card, 'RELEASE_STATUS_MISMATCH'));
    assert.equal(card.indexMembership.ttm.eligible, true);
  });

  it('Release đúng hạn: the rule always runs but its badge is not in use yet (owner decision 2026-10-25)', () => {
    const released = { ...base, status: 'Released', dueDate: '2026-08-25' };
    assert.ok(!active(released, makeContext({ asOf: '2026-09-01' })).has('RELEASE_ON_TIME'));
  });

  describe('Chờ golive (rule đổi 2026-10-01: status-based, không phụ thuộc R4G Date/grace)', () => {
    it('status R4GOLIVE fires even with no R4G Date at all ("Thiếu R4G Date")', () => {
      const noR4g = { ...base, r4gDate: null };
      assert.ok(active(noR4g, makeContext({ asOf: '2026-08-24' })).has('RELEASE_WAITING_GOLIVE'));
    });

    it('status RELEASED with no Due Date fires regardless of grace timing; Due Date present does not', () => {
      const releasedNoDue = { ...base, status: 'Released', dueDate: null };
      assert.ok(active(releasedNoDue, makeContext({ asOf: '2026-08-24' })).has('RELEASE_WAITING_GOLIVE'));
      // Long overdue (asOf far past R4G + grace) still counts — timing moved to a Dashboard sub-filter, not the badge itself.
      assert.ok(active(releasedNoDue, makeContext({ asOf: '2026-12-01' })).has('RELEASE_WAITING_GOLIVE'));
      const releasedWithDue = { ...base, status: 'Released', dueDate: '2026-08-25' };
      assert.ok(!active(releasedWithDue, makeContext({ asOf: '2026-08-24' })).has('RELEASE_WAITING_GOLIVE'));
    });

    it('can coexist with Giải trình Golive (2 nhóm finding khác nhau, không loại trừ nhau nữa)', () => {
      const releasedNoDue = { ...base, status: 'Released', dueDate: null };
      const activeBadges = active(releasedNoDue, makeContext({ asOf: '2026-08-28' })); // past grace (R4G 08-20 + 5wd = 08-27)
      assert.ok(activeBadges.has('RELEASE_WAITING_GOLIVE'));
      assert.ok(activeBadges.has('RELEASE_JUSTIFY_GOLIVE'));
    });

    it('ngoài "Phạm vi dữ liệu cho TTM" (SCOPE_CNTT_OUT) thì bị che', () => {
      const outOfScopeCtx = makeContext({ asOf: '2026-08-24', scope: { cnttFrom: '2026-09-01', cnttTo: null, qaFrom: null, qaTo: null } });
      assert.ok(!active(base, outOfScopeCtx).has('RELEASE_WAITING_GOLIVE'));
    });
  });
});

describe('Data quality', () => {
  it('R1: missing Start Date counts from DESIGN on (2026-10-04), Pending / Reopened included (2026-10-05)', () => {
    assert.ok(active(makeFacts({ status: 'Design', startDate: null }), makeContext()).has('ANOMALY_R1_MISSING_START_DATE'));
    for (const status of ['In Progress', 'R4GOLIVE', 'MVP Done', 'Pilot', 'Done', 'Released', 'Pending', 'Reopened']) {
      assert.ok(active(makeFacts({ status, startDate: null }), makeContext()).has('ANOMALY_R1_MISSING_START_DATE'), status);
    }
    // A Pending Epic with no Start Date: Sai lệch dữ liệu + its own "Pending lâu" check still runs.
    const pending = scoreEpic(makeFacts({ status: 'Pending', startDate: null }), makeContext());
    assert.ok(hasBadge(pending, 'REC_FILL_START_DATE') && !hasBadge(pending, 'CNTT_FAIL'));
    for (const status of ['To Do', 'In PO', 'Cancelled']) {
      assert.ok(!active(makeFacts({ status, startDate: null }), makeContext()).has('ANOMALY_R1_MISSING_START_DATE'), status);
    }
  });

  it('R1 (2026-10-12): (status ≥ DESIGN and not Pending) OR (Pending and previous status not To Do / In PO)', () => {
    const r1 = (overrides: Parameters<typeof makeFacts>[0]) => active(makeFacts({ startDate: null, ...overrides }), makeContext()).has('ANOMALY_R1_MISSING_START_DATE');
    // Not Pending: the previous status plays no part — from DESIGN on, as before.
    for (const status of ['Design', 'In Progress', 'TEST', 'R4GOLIVE', 'Released', 'Reopened']) {
      assert.equal(r1({ status, previousStatus: 'To Do' }), true, status);
    }
    // Pending straight from planning (To Do / In PO, compared trimmed and case-insensitively): exempt.
    assert.equal(r1({ status: 'Pending', previousStatus: 'To Do' }), false);
    assert.equal(r1({ status: 'Pending', previousStatus: ' in po ' }), false);
    assert.equal(r1({ status: 'Pending', previousStatus: 'IN PO' }), false);
    // Pending from anywhere else, or with no previous status recorded: still R1.
    assert.equal(r1({ status: 'Pending', previousStatus: 'In Progress' }), true);
    assert.equal(r1({ status: 'Pending', previousStatus: 'Design' }), true);
    assert.equal(r1({ status: 'Pending', previousStatus: null }), true);
    assert.equal(r1({ status: 'Pending', previousStatus: '   ' }), true);
    // A Start Date makes the rule moot either way.
    assert.equal(active(makeFacts({ status: 'Pending', previousStatus: 'In Progress' }), makeContext()).has('ANOMALY_R1_MISSING_START_DATE'), false);

    // The exempt Epic is no longer "Sai lệch dữ liệu": without a Start Date there is no Target, so
    // TTM-CNTT can't be computed — never a Fail — and the Epic stays out of the Index denominator.
    // Filling in the Start Date is still recommended, now off "không tính được" instead of R1.
    const exempt = scoreEpic(makeFacts({ status: 'Pending', previousStatus: 'To Do', startDate: null, r4gDate: null, dueDate: null }), makeContext());
    const badges = new Set(exempt.findings.filter((item) => !item.suppressedBy).map((item) => item.badge));
    assert.equal(hasDataAnomalyBadge(badges), false);
    assert.ok(badges.has('CNTT_CALC_BROKEN') && !badges.has('CNTT_FAIL') && badges.has('REC_FILL_START_DATE'));
    assert.deepEqual([exempt.indexMembership.ttm.counted, exempt.indexMembership.ttm.eligible, exempt.indexMembership.ttm.fail], [true, false, false]);
  });

  it('R5 (2026-10-04): missing Requirement Level only counts past DESIGN', () => {
    const atDesign = scoreEpic(makeFacts({ status: 'Design', requirementLevel: '' }), makeContext({ asOf: '2026-12-01' }));
    assert.ok(!hasBadge(atDesign, 'ANOMALY_R5_MISSING_REQUIREMENT_LEVEL') && !hasBadge(atDesign, 'REC_FILL_REQUIREMENT_LEVEL'));
    assert.ok(hasBadge(atDesign, 'CNTT_FAIL')); // no anomaly → judged normally
    assert.ok(active(makeFacts({ status: 'In Progress', requirementLevel: 'none' }), makeContext()).has('ANOMALY_R5_MISSING_REQUIREMENT_LEVEL'));
  });

  it('R5 (2026-10-11, Design exempt 2026-10-14): (status > DESIGN and not Pending) OR (Pending and previous status empty / not To Do, In PO, Design)', () => {
    const r5 = (overrides: Parameters<typeof makeFacts>[0]) => active(makeFacts({ requirementLevel: '', ...overrides }), makeContext()).has('ANOMALY_R5_MISSING_REQUIREMENT_LEVEL');
    // Past DESIGN and not Pending → flagged whatever the previous status says.
    for (const status of ['Design', 'In Progress', 'TEST', 'Reopened']) {
      assert.equal(r5({ status, previousStatus: 'To Do' }), status !== 'Design', status);
    }
    assert.equal(r5({ status: 'TEST', previousStatus: null }), true);
    // Pending → exempt ONLY when the previous status was To Do / In PO / Design (trimmed, any case)...
    assert.equal(r5({ status: 'Pending', previousStatus: 'To Do' }), false);
    assert.equal(r5({ status: 'Pending', previousStatus: ' in po ' }), false);
    assert.equal(r5({ status: 'Pending', previousStatus: 'IN PO' }), false);
    assert.equal(r5({ status: 'Pending', previousStatus: 'Design' }), false);
    assert.equal(r5({ status: 'Pending', previousStatus: ' DESIGN ' }), false);
    // ...flagged when it is empty or any other status.
    assert.equal(r5({ status: 'Pending', previousStatus: 'In Progress' }), true);
    assert.equal(r5({ status: 'Pending', previousStatus: 'TEST' }), true);
    assert.equal(r5({ status: 'Pending', previousStatus: null }), true);
    assert.equal(r5({ status: 'Pending', previousStatus: '   ' }), true);
    assert.equal(r5({ status: 'Pending' }), true);
    // A filled-in level is never flagged.
    assert.equal(active(makeFacts({ status: 'Pending', previousStatus: 'In Progress', requirementLevel: '3' }), makeContext()).has('ANOMALY_R5_MISSING_REQUIREMENT_LEVEL'), false);
  });

  it('R8 (2026-10-04): R4G Date recorded but status < R4GOLIVE', () => {
    for (const status of ['Design', 'In Progress', 'TEST', 'PENTEST']) {
      const card = scoreEpic(makeFacts({ status, r4gDate: '2026-08-20' }), makeContext());
      assert.ok(hasBadge(card, 'ANOMALY_R8_R4G_DATE_BEFORE_R4GOLIVE') && hasBadge(card, 'REC_FIX_R4G_STATUS'), status);
      assert.ok(!hasBadge(card, 'ANOMALY_R9_MISSING_R4G_DATE'), status);
    }
    // Pending ranks level with In Progress (2026-10-05) — same rule applies.
    assert.ok(active(makeFacts({ status: 'Pending', r4gDate: '2026-08-20' }), makeContext()).has('ANOMALY_R8_R4G_DATE_BEFORE_R4GOLIVE'));
    // Exempt statuses are exempt from every other rule, not from R8 (2026-10-05).
    for (const status of ['To Do', 'In PO', 'Backlog']) {
      const card = scoreEpic(makeFacts({ status, r4gDate: '2026-08-20', startDate: null, requirementLevel: '' }), makeContext());
      assert.deepEqual(activeFindings(card).map((item) => item.badge).filter((badge) => badge.startsWith('ANOMALY_')), ['ANOMALY_R8_R4G_DATE_BEFORE_R4GOLIVE'], status);
      assert.ok(!hasBadge(card, 'E2E_PASS') && card.indexMembership.ttm.eligible === false, status);
    }
    for (const status of ['R4GOLIVE', 'MVP Done', 'Pilot', 'Done', 'Released', 'Cancelled']) {
      assert.ok(!active(makeFacts({ status, r4gDate: '2026-08-20' }), makeContext()).has('ANOMALY_R8_R4G_DATE_BEFORE_R4GOLIVE'), status);
    }
  });

  it('R8 (2026-10-05): a Reopened Epic that already went live keeps its R4G Date — no R8, judged normally, no "Sai Status"', () => {
    for (const status of ['Reopened', 'Reopen']) {
      const card = scoreEpic(makeFacts({ status, r4gDate: '2026-08-20' }), makeContext());
      assert.ok(!hasBadge(card, 'ANOMALY_R8_R4G_DATE_BEFORE_R4GOLIVE') && !hasBadge(card, 'REC_FIX_R4G_STATUS'), status);
      assert.ok(hasBadge(card, 'CNTT_PASS') && !hasBadge(card, 'CNTT_STATUS_MISMATCH'), status);
      assert.ok(!hasBadge(card, 'E2E_STATUS_MISMATCH'), status);
      assert.equal(card.indexMembership.ttm.pass, true, status);
    }
  });

  it('R8 (2026-10-08): a future R4G Date with the status still below R4GOLIVE is "Sai lệch dữ liệu" too', () => {
    const ctx = makeContext();
    const future = addWorkingDays(ctx.asOf, 1, ctx.holidays);
    // PAMS-98275 / PAMS-98347: In Progress, R4G Date a few days ahead — was "chưa kết luận" 05/10–08/10.
    const facts = makeFacts({ status: 'In Progress', startDate: ctx.asOf, r4gDate: future });
    const card = scoreEpic(facts, ctx);
    assert.ok(hasBadge(card, 'ANOMALY_R8_R4G_DATE_BEFORE_R4GOLIVE') && hasBadge(card, 'REC_FIX_R4G_STATUS'));
    assert.match(activeFindings(card).find((item) => item.badge === 'ANOMALY_R8_R4G_DATE_BEFORE_R4GOLIVE')!.message, /chưa tới ngày/);
    assert.ok(!hasBadge(card, 'CNTT_PASS') && !hasBadge(card, 'CNTT_FAIL') && !hasBadge(card, 'CNTT_STATUS_MISMATCH'));
    assert.deepEqual(card.indexMembership.ttm, { counted: true, eligible: false, pass: false, fail: false });
    for (const status of ['Design', 'Pending', 'To Do']) {
      assert.ok(active(makeFacts({ status, startDate: ctx.asOf, r4gDate: future }), ctx).has('ANOMALY_R8_R4G_DATE_BEFORE_R4GOLIVE'), status);
    }
    // Status already at R4GOLIVE or later, and Reopened: never R8 — a future date there is R10 (next test).
    for (const status of ['R4GOLIVE', 'Reopened']) {
      assert.ok(!active(makeFacts({ status, startDate: ctx.asOf, r4gDate: future }), ctx).has('ANOMALY_R8_R4G_DATE_BEFORE_R4GOLIVE'), status);
    }
  });

  it('R10 (2026-10-09): a future R4G Date at R4GOLIVE or later (and Reopened) is "Sai lệch dữ liệu" — every future R4G Date is', () => {
    const ctx = makeContext();
    const future = addWorkingDays(ctx.asOf, 1, ctx.holidays);
    for (const status of ['R4GOLIVE', 'MVP Done', 'Pilot', 'Done', 'Released', 'Reopened']) {
      const card = scoreEpic(makeFacts({ status, startDate: ctx.asOf, r4gDate: future }), ctx);
      assert.deepEqual(activeFindings(card).map((item) => item.badge).filter((badge) => badge.startsWith('ANOMALY_')), ['ANOMALY_R10_R4G_DATE_IN_FUTURE'], status);
      assert.ok(hasBadge(card, 'REC_CLEAR_FUTURE_R4G_DATE') && !hasBadge(card, 'REC_FIX_R4G_STATUS'), status);
      assert.ok(!hasBadge(card, 'CNTT_PASS') && !hasBadge(card, 'CNTT_FAIL') && !hasBadge(card, 'E2E_PASS') && !hasBadge(card, 'E2E_FAIL'), status);
      assert.deepEqual(card.indexMembership.ttm, { counted: true, eligible: false, pass: false, fail: false }, status);
    }
    // Below R4GOLIVE the same date is R8 — never both; Cancelled is exempt from both.
    for (const status of ['To Do', 'In PO', 'Design', 'In Progress', 'Pending']) {
      const badges = active(makeFacts({ status, startDate: ctx.asOf, r4gDate: future }), ctx);
      assert.ok(badges.has('ANOMALY_R8_R4G_DATE_BEFORE_R4GOLIVE') && !badges.has('ANOMALY_R10_R4G_DATE_IN_FUTURE'), status);
    }
    const cancelled = active(makeFacts({ status: 'Cancelled', startDate: ctx.asOf, r4gDate: future }), ctx);
    assert.ok(!cancelled.has('ANOMALY_R8_R4G_DATE_BEFORE_R4GOLIVE') && !cancelled.has('ANOMALY_R10_R4G_DATE_IN_FUTURE'));
    // A date already reached (asOf itself counts) is not "declared ahead": judged normally, Reopened keeps its result.
    const reached = scoreEpic(makeFacts({ status: 'R4GOLIVE', startDate: '2026-08-25', r4gDate: ctx.asOf }), ctx);
    assert.ok(!hasBadge(reached, 'ANOMALY_R10_R4G_DATE_IN_FUTURE') && hasBadge(reached, 'CNTT_PASS'));
    // A future date later than Target would be Fail (L05ab) on its own — R10 outranks it, like R8.
    const lateFuture = makeFacts({ status: 'R4GOLIVE', r4gDate: future });
    assert.ok(!active(lateFuture, ctx).has('CNTT_FAIL'));
    assert.ok(active(lateFuture, makeContext({ ...withoutRules('dq-r10') })).has('CNTT_FAIL'));
  });

  it('R8 (2026-10-09): "Sai lệch dữ liệu" outranks Fail — an R4G Date declared ahead takes the Epic out of the denominator', () => {
    // Target 2026-08-21 is already past at asOf 2026-09-01: without an R4G Date the Epic is Fail (L05ba).
    const ctx = makeContext();
    const overdue = makeFacts({ status: 'In Progress' });
    const failed = scoreEpic(overdue, ctx);
    assert.ok(hasBadge(failed, 'CNTT_FAIL') && !hasBadge(failed, 'ANOMALY_R8_R4G_DATE_BEFORE_R4GOLIVE'));
    assert.equal(failed.indexMembership.ttm.fail, true);
    // Company rule: R4G Date must not be declared ahead. Doing so — here later than Target, which on
    // its own would be Fail (L05ab) — is R8: no Đạt / Fail verdict and out of the denominator until
    // the owner clears the field (a planned date belongs in another field).
    const declaredAhead = { ...overdue, r4gDate: addWorkingDays(ctx.asOf, 5, ctx.holidays) };
    const card = scoreEpic(declaredAhead, ctx);
    assert.ok(hasBadge(card, 'ANOMALY_R8_R4G_DATE_BEFORE_R4GOLIVE') && hasBadge(card, 'REC_FIX_R4G_STATUS'));
    assert.ok(!hasBadge(card, 'CNTT_FAIL') && !hasBadge(card, 'CNTT_PASS'));
    assert.deepEqual(card.indexMembership.ttm, { counted: true, eligible: false, pass: false, fail: false });
    // R8 switched off shows the verdict it is covering.
    const r8Off = scoreEpic(declaredAhead, makeContext({ ...withoutRules('dq-r8') }));
    assert.ok(hasBadge(r8Off, 'CNTT_FAIL'));
    assert.equal(r8Off.indexMembership.ttm.fail, true);
  });

  it('workflow (2026-10-05): MVP Done / Pilot / Done are known steps, Pending / Reopened sit with In Progress', () => {
    const order = ['To Do', 'In PO', 'Design', 'In Progress', 'TEST', 'PENTEST', 'R4GOLIVE', 'MVP Done', 'Pilot', 'Done', 'Released'];
    assert.deepEqual(order.map(workflowStatusIndex), order.map((_, index) => index));
    assert.equal(workflowStatusIndex('MVPDONE'), workflowStatusIndex('MVP Done'));
    for (const status of ['Pending', 'Reopened', 'Reopen']) assert.equal(workflowStatusIndex(status), STATUS_INDEX.DEV, status);
    assert.ok(workflowStatusIndex('Cancelled') > STATUS_INDEX.RELEASED && workflowStatusIndex('Something else') > STATUS_INDEX.RELEASED);
    assert.deepEqual(['Released', 'Cancelled', 'Pending', 'Done', 'In Progress', 'To Do', 'Pilot', 'MVP DONE'].sort(compareWorkflowStatus),
      ['To Do', 'In Progress', 'Pending', 'MVP DONE', 'Pilot', 'Done', 'Released', 'Cancelled']);
  });

  it('R9 (2026-10-04): status ≥ R4GOLIVE without an R4G Date', () => {
    for (const status of ['R4GOLIVE', 'MVP Done', 'Pilot', 'Done', 'Released']) {
      const card = scoreEpic(makeFacts({ status }), makeContext({ asOf: '2026-12-01' }));
      assert.ok(hasBadge(card, 'ANOMALY_R9_MISSING_R4G_DATE') && hasBadge(card, 'REC_FILL_R4G_DATE'), status);
      assert.ok(!hasBadge(card, 'CNTT_FAIL'), status); // Sai lệch dữ liệu is checked first
      assert.equal(card.indexMembership.ttm.eligible, false);
    }
    // Reopened / unrecognized statuses are not "≥ R4GOLIVE" (2026-10-05).
    for (const status of ['Design', 'In Progress', 'TEST', 'Pending', 'Reopened', 'Something else', 'Cancelled']) {
      assert.ok(!active(makeFacts({ status }), makeContext()).has('ANOMALY_R9_MISSING_R4G_DATE'), status);
    }
    assert.ok(!active(makeFacts({ status: 'Released', r4gDate: '2026-08-20' }), makeContext()).has('ANOMALY_R9_MISSING_R4G_DATE'));
  });

  it('R1/R3–R6 are "Sai lệch dữ liệu" and remove the Epic from the Index denominator', () => {
    const card = scoreEpic(makeFacts({ requirementLevel: '', r4gDate: '2026-08-20', status: 'R4GOLIVE' }), makeContext());
    assert.ok(hasBadge(card, 'ANOMALY_R5_MISSING_REQUIREMENT_LEVEL'));
    assert.ok(hasBadge(card, 'REC_FILL_REQUIREMENT_LEVEL'));
    assert.equal(card.indexMembership.ttm.eligible, false);
  });

  it('R2 "Pending lâu" is a recommendation only (threshold 20% of 15 = 3 working days)', () => {
    const facts = makeFacts({ status: 'Pending' });
    assert.ok(!active(facts, makeContext({ asOf: '2026-08-05' })).has('ANOMALY_R2_PENDING_TOO_LONG'));
    // R2 on its own is not "Sai lệch dữ liệu": it is the only data-quality badge and gates nothing.
    const card = scoreEpic(facts, makeContext({ asOf: '2026-08-06' }));
    assert.ok(hasBadge(card, 'ANOMALY_R2_PENDING_TOO_LONG'));
    assert.deepEqual(activeFindings(card).map((item) => item.badge).filter((badge) => badge.startsWith('ANOMALY_')), ['ANOMALY_R2_PENDING_TOO_LONG']);
    // With an R4G Date a Pending Epic also breaks R8 (any date, since 2026-10-08); R8 switched off shows
    // R2 itself still leaves the Epic in the denominator.
    const withR4g = { ...facts, r4gDate: '2026-08-20' };
    assert.ok(hasBadge(scoreEpic(withR4g, makeContext({ asOf: '2026-08-06' })), 'ANOMALY_R8_R4G_DATE_BEFORE_R4GOLIVE'));
    const r8Off = scoreEpic(withR4g, makeContext({ asOf: '2026-08-06', ...withoutRules('dq-r8') }));
    assert.ok(hasBadge(r8Off, 'ANOMALY_R2_PENDING_TOO_LONG'));
    assert.equal(r8Off.indexMembership.ttm.eligible, true);
  });

  it('exempt statuses skip every data-quality rule but R8', () => {
    const codes = active(makeFacts({ status: 'In PO', requirementLevel: '', startDate: null }), makeContext());
    assert.ok(![...codes].some((badge) => badge.startsWith('ANOMALY_')));
  });

  it('Rule Groups replace "Phạm vi rule Sai lệch dữ liệu": R1 only for Epics created from 01/08/2026 (spec 2026-10-25)', () => {
    const recent: ScoringRuleGroup = { ...DEFAULT_RULE_GROUP, id: 1, name: 'Từ 08/2026', isDefault: false, priority: 1, conditions: { jiraCreatedAt: { from: '2026-08-01', to: null } } };
    const fallback: ScoringRuleGroup = { ...DEFAULT_RULE_GROUP, id: 2, ruleIds: DEFAULT_RULE_GROUP.ruleIds.filter((id) => id !== 'dq-r1') };
    const ctx = makeContext({ ruleGroups: [recent, fallback] });

    // Created before 01/08/2026 → Default (no R1) → not flagged, not "Sai lệch dữ liệu".
    const oldCard = scoreEpic(makeFacts({ jiraCreatedAt: '2026-07-20', status: 'In Progress', startDate: null }), ctx);
    assert.ok(!hasBadge(oldCard, 'ANOMALY_R1_MISSING_START_DATE'));
    assert.equal(hasDataAnomalyBadge(new Set(activeFindings(oldCard).map((f) => f.badge))), false);
    assert.equal(oldCard.ruleGroup?.id, 2);

    // Created on/after 01/08/2026 → the group with R1 → flagged.
    const newCard = scoreEpic(makeFacts({ jiraCreatedAt: '2026-08-05T10:00:00+07:00', status: 'In Progress', startDate: null }), ctx);
    assert.ok(hasBadge(newCard, 'ANOMALY_R1_MISSING_START_DATE'));
    assert.equal(newCard.ruleGroup?.id, 1);
  });
});

describe('Phases', () => {
  it('late only when not done at asOf and past baseline; current phase recommended to accelerate', () => {
    const facts = makeFacts();
    const phases = deriveMetrics(facts, makeContext()).phases!;
    assert.equal(phases.R4GOLIVE.baselineDate, '2026-08-21');
    const card = scoreEpic(facts, makeContext({ asOf: '2026-08-31' }));
    assert.ok(hasBadge(card, 'PHASE_LATE', 'DEV'));
    assert.ok(!hasBadge(card, 'PHASE_LATE', 'DESIGN'));
    assert.ok(hasBadge(card, 'PHASE_DONE', 'DESIGN'));
    assert.ok(hasBadge(card, 'PHASE_CURRENT', 'DEV'));
    assert.ok(hasBadge(card, 'REC_ACCELERATE_PHASE', 'DEV'));
    assert.ok(badgeCodesOf(card).includes('PHASE_LATE:DEV'));
  });

  it('no completion data at asOf → unavailable note, no late/done guess', () => {
    const card = scoreEpic(makeFacts({ phaseCompletion: null }), makeContext({ asOf: '2026-08-31' }));
    assert.ok(hasBadge(card, 'PHASE_COMPLETION_UNAVAILABLE'));
    assert.ok(!hasBadge(card, 'PHASE_LATE'));
  });
});

describe('determinism & parameters', () => {
  it('same input → same scorecard; invalid overrides fall back to defaults', () => {
    const ctx = makeContext({ asOf: '2026-08-31' });
    assert.deepEqual(scoreEpic(makeFacts(), ctx), scoreEpic(makeFacts(), ctx));
    const params = resolveScoringParameters({ 'release.graceWorkingDays': -3, 'anomaly.pendingStaleRatio': 0.5, unknown: 1 });
    assert.equal(params['release.graceWorkingDays'], 5);
    assert.equal(params['anomaly.pendingStaleRatio'], 0.5);
  });

  it('index flags serialize for the cache', () => {
    const card = scoreEpic(makeFacts({ r4gDate: '2026-08-20', status: 'R4GOLIVE' }), makeContext());
    assert.deepEqual(indexFlagsOf(card), ['TTM_COUNTED', 'TTM_ELIGIBLE', 'TTM_PASS']);
  });
});

describe('dates parity with legacy working-days.ts', () => {
  it('addWorkingDays / diffWorkingDays agree with the legacy helpers over a year of dates', async () => {
    const legacy = await import('@/lib/working-days');
    const holidays = { holidays: new Set(['2026-09-02', '2026-04-30', '2026-05-01']), workdays: new Set(['2026-05-09']) };
    for (let day = 0; day < 365; day += 3) {
      const start = new Date(Date.UTC(2026, 0, 1 + day)).toISOString().slice(0, 10);
      for (const offset of [0, 1, 4, 14, 29]) {
        const expected = legacy.toDateKey(legacy.addWorkingDays(new Date(`${start}T00:00:00`), offset, holidays));
        assert.equal(addWorkingDays(start, offset, holidays), expected, `${start} + ${offset}`);
        assert.equal(diffWorkingDays(start, expected, holidays), legacy.diffWorkingDays(new Date(`${start}T00:00:00`), new Date(`${expected}T00:00:00`), holidays));
      }
    }
  });
});

describe('Start sớm (REC_EARLY_START, owner 2026-11-04)', () => {
  const ctx = makeContext();
  // Start Mon 2026-08-03 → Target 2026-08-21; real start Mon 2026-07-27 → Target 2026-08-14.
  const facts = makeFacts({ r4gDate: '2026-08-18', status: 'R4GOLIVE', epicRealStartDate: '2026-07-27' });

  it('recommends "Start sớm" only when Epic_Real_Start_Date is earlier than the Start Date', () => {
    const card = scoreEpic(facts, ctx);
    const recommendation = activeFindings(card).find((item) => item.badge === 'REC_EARLY_START');
    assert.ok(recommendation);
    assert.equal(recommendation.evidence.daysEarly, 7);
    assert.ok(!active(makeFacts({ epicRealStartDate: '2026-08-03' }), ctx).has('REC_EARLY_START'));
    assert.ok(!active(makeFacts({ epicRealStartDate: '2026-08-05' }), ctx).has('REC_EARLY_START'));
    assert.ok(!active(makeFacts({ epicRealStartDate: null }), ctx).has('REC_EARLY_START'));
    // "Thiếu Start Date" → never.
    assert.ok(!active(makeFacts({ startDate: null, epicRealStartDate: '2026-07-27' }), ctx).has('REC_EARLY_START'));
    assert.ok(!active(makeFacts({ status: 'Cancelled', epicRealStartDate: '2026-07-27' }), ctx).has('REC_EARLY_START'));
    assert.ok(!active(facts, makeContext(withoutRules('early-start'))).has('REC_EARLY_START'));
  });

  it('judges TTM-CNTT (QLDA) again from the real start date, without touching the Epic\'s own verdict', () => {
    const card = scoreEpic(facts, ctx);
    assert.ok(hasBadge(card, 'CNTT_PASS'));
    assert.deepEqual(card.indexMembership.ttm, { counted: true, eligible: true, pass: true, fail: false });
    assert.ok(card.earlyStart);
    assert.equal(card.earlyStart.cnttTargetDate, '2026-08-14');
    assert.equal(card.earlyStart.daysEarly, 7);
    assert.deepEqual(card.earlyStart.ttm, { counted: true, eligible: true, pass: false, fail: true });
    // No recommendation → no second verdict.
    assert.equal(scoreEpic(makeFacts({ r4gDate: '2026-08-18', status: 'R4GOLIVE' }), ctx).earlyStart, undefined);
  });

  it('an Epic with "Sai lệch dữ liệu" still gets the recommendation, and stays out of the ratio', () => {
    const card = scoreEpic({ ...facts, requestType: null }, ctx);
    assert.ok(hasBadge(card, 'ANOMALY_R4_MISSING_REQUEST_TYPE'));
    assert.ok(hasBadge(card, 'REC_EARLY_START'));
    assert.deepEqual(card.earlyStart?.ttm, { counted: true, eligible: false, pass: false, fail: false });
  });
});
