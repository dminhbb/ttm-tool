import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { addActiveSeconds, heartbeatCredit, isValidDay } from '../domain/activity';
import { isWorkday, nextWorkday, previousWorkday, restReason } from '../domain/calendar';
import { DEFAULT_CONFIG } from '../domain/config';
import { addDays, dayOfWeek, eachDate, isIsoDate } from '../domain/dates';
import { addActivity } from '../domain/engine';
import { CAL, MON, ctx, day, newPlayer, unwrap } from './helpers';

describe('dates', () => {
  it('does UTC arithmetic on ISO dates', () => {
    assert.equal(dayOfWeek(MON), 1);
    assert.equal(addDays('2026-12-31', 1), '2027-01-01');
    assert.equal(addDays('2027-03-01', -1), '2027-02-28');
    assert.deepEqual(eachDate('2026-12-30', '2027-01-01'), ['2026-12-30', '2026-12-31', '2027-01-01']);
    assert.equal(isIsoDate('2026-02-30'), false);
    assert.equal(isIsoDate('2026-02-28'), true);
  });
});

describe('work calendar (BR-03)', () => {
  it('excludes weekends and holidays, includes make-up days', () => {
    assert.equal(isWorkday(MON, CAL), true);
    assert.equal(isWorkday(day(5), CAL), false, 'Saturday');
    assert.equal(isWorkday(day(6), CAL), false, 'Sunday');
    assert.equal(isWorkday('2026-12-16', CAL), false, 'holiday');
    assert.equal(isWorkday('2026-12-19', CAL), true, 'make-up Saturday');
    assert.equal(restReason('2026-12-16', CAL), 'Ngày nghỉ', 'holiday names are not shown (v0.3)');
    assert.equal(restReason(MON, CAL), null);
    assert.equal(restReason(day(5), CAL), 'Cuối tuần');
  });

  it('finds previous and next working days across weekends and holidays', () => {
    assert.equal(previousWorkday('2026-12-14', CAL), '2026-12-11');
    assert.equal(previousWorkday('2026-12-18', CAL), '2026-12-15');
    assert.equal(nextWorkday('2026-12-15', CAL), '2026-12-18');
    assert.equal(nextWorkday('2026-12-18', CAL), '2026-12-19');
  });
});

describe('active time and valid day', () => {
  it('a valid day needs 5 minutes of real use (REQ-20261210-03)', () => {
    assert.equal(DEFAULT_CONFIG.validMinutes, 5);
  });

  it('AC-02: 2 minutes in the morning plus 3 in the afternoon makes a valid day, one second short does not', () => {
    let s = newPlayer();
    s = unwrap(addActivity(s, MON, 2 * 60, ctx)).state;
    assert.equal(isValidDay(s.activity[MON], MON, CAL, DEFAULT_CONFIG), false);
    s = unwrap(addActivity(s, MON, 3 * 60 - 1, ctx)).state;
    assert.equal(isValidDay(s.activity[MON], MON, CAL, DEFAULT_CONFIG), false);
    const r = unwrap(addActivity(s, MON, 1, ctx));
    assert.equal(isValidDay(r.state.activity[MON], MON, CAL, DEFAULT_CONFIG), true);
    assert.ok(r.events.some((e) => e.type === 'day_valid'));
  });

  it('caps the day at 60 minutes (BR-07)', () => {
    const act = addActiveSeconds({ loggedIn: true, activeSeconds: 59 * 60 }, 10 * 60, DEFAULT_CONFIG);
    assert.equal(act.activeSeconds, 60 * 60);
  });

  it('never makes a weekend or holiday valid', () => {
    let s = newPlayer();
    s = unwrap(addActivity(s, day(5), 30 * 60, ctx)).state;
    assert.equal(isValidDay(s.activity[day(5)], day(5), CAL, DEFAULT_CONFIG), false);
  });

  it('credits a heartbeat only for a visible tab with a recent interaction (BR-05, BR-06)', () => {
    const base = { elapsedMs: 30_000, msSinceInteraction: 5_000, tabVisible: true };
    assert.equal(heartbeatCredit(base, DEFAULT_CONFIG), 30);
    assert.equal(heartbeatCredit({ ...base, tabVisible: false }, DEFAULT_CONFIG), 0);
    assert.equal(heartbeatCredit({ ...base, msSinceInteraction: 61_000 }, DEFAULT_CONFIG), 0);
    assert.equal(heartbeatCredit({ ...base, elapsedMs: 15_000 }, DEFAULT_CONFIG), 15, 'second tab gets only the real time since the last credit');
    assert.equal(heartbeatCredit({ ...base, elapsedMs: 8 * 3600_000 }, DEFAULT_CONFIG), 30, 'a sleeping laptop does not earn the whole night');
  });
});
