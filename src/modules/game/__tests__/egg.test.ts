import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { grantBuff } from '../domain/buffs';
import { DEFAULT_CONFIG } from '../domain/config';
import { addActivity, catchUp, closeDay, startEgg, type EngineContext } from '../domain/engine';
import type { PlayerState } from '../domain/types';
import { MON, ctx, day, newPlayer, playDay, skipDay, unwrap } from './helpers';

const forcedPig: EngineContext = { ...ctx, forcedHatch: { species: 'pig', variant: 'hong' } };

function withEgg(date = MON): PlayerState {
  return unwrap(startEgg(newPlayer(date), date, ctx)).state;
}

describe('incubation (EG-01..EG-06)', () => {
  it('AC-04: hatches during the session that completes the 5th valid day, and the pet becomes the avatar', () => {
    let s = withEgg();
    for (let i = 0; i < 4; i += 1) s = playDay(s, day(i), 15).state;
    assert.equal(s.egg?.validDays, 4);
    const live = unwrap(addActivity(catchUp(s, day(4), ctx).state, day(4), 10 * 60, ctx));
    const hatch = live.events.find((e) => e.type === 'hatch');
    assert.ok(hatch, 'hatches immediately, not at midnight');
    assert.equal(live.state.egg, null);
    assert.equal(live.state.pets.length, 1);
    assert.equal(live.state.equippedPetId, live.state.pets[0].id);
  });

  it('counts minutes used before pressing "Bắt đầu ấp" (EG-03)', () => {
    let s = newPlayer();
    s = unwrap(addActivity(s, MON, 12 * 60, ctx)).state;
    s = unwrap(startEgg(s, MON, ctx)).state;
    assert.equal(s.egg?.validDays, 1);
  });

  it('AC-03: a missed working day spoils the egg and adds a rotten egg; a new egg can start at once', () => {
    let s = withEgg();
    for (let i = 0; i < 3; i += 1) s = playDay(s, day(i), 10).state;
    const r = skipDay(s, day(3));
    assert.equal(r.state.egg?.status, 'spoiled');
    assert.equal(r.state.rottenEggs, 1);
    assert.ok(r.events.some((e) => e.type === 'egg_spoiled'));
    const fresh = unwrap(startEgg(r.state, day(4), ctx)).state;
    assert.equal(fresh.egg?.status, 'incubating');
    assert.equal(fresh.egg?.validDays, 0);
  });

  it('AC-12: weekends do not spoil the egg', () => {
    let s = withEgg(day(3));
    s = playDay(s, day(3), 10).state; // Thu
    s = playDay(s, day(4), 10).state; // Fri
    s = catchUp(s, day(7), ctx).state; // Sat, Sun untouched
    s = playDay(s, day(7), 10).state; // Mon
    assert.equal(s.egg?.status, 'incubating');
    assert.equal(s.egg?.validDays, 3);
  });

  it('holidays do not spoil the egg', () => {
    let s = withEgg('2026-12-15');
    s = playDay(s, '2026-12-15', 10).state; // Tue; Wed-Thu holiday
    s = catchUp(s, '2026-12-18', ctx).state;
    assert.equal(s.egg?.status, 'incubating');
  });

  it('AC-10: a shield saves the egg once and is consumed', () => {
    let s = withEgg();
    s.buffs = grantBuff([], 'shield', MON, DEFAULT_CONFIG).buffs;
    s = playDay(s, day(0), 10).state;
    s = playDay(s, day(1), 10).state;
    const r = skipDay(s, day(2));
    assert.equal(r.state.egg?.status, 'incubating');
    assert.equal(r.state.egg?.validDays, 2);
    assert.equal(r.state.buffs.length, 0);
    const second = skipDay(r.state, day(3));
    assert.equal(second.state.egg?.status, 'spoiled');
  });

  it('AC-06: cannot start an egg with 3 slots used, away pets included', () => {
    const s = newPlayer();
    const pet = (id: string, status: 'healthy' | 'away') => ({
      id, seq: 1, species: 'pig' as const, variant: 'hong', name: 'x', meals: 0, maxLevel: 1, status,
      hasRunAway: status === 'away', away: null, foodDate: null, lastFedDate: null, hatchedOn: MON, diedOn: null, workdaysOwned: 0,
    });
    s.pets = [pet('a', 'healthy'), pet('b', 'healthy'), pet('c', 'away')];
    const r = startEgg(s, MON, ctx);
    assert.equal(r.ok, false);
    if (!r.ok) assert.match(r.error, /3 slot/);
  });

  it('cannot incubate two eggs at once', () => {
    assert.equal(startEgg(withEgg(), MON, ctx).ok, false);
  });

  it('applies a forced result (demo) and logs the odds used', () => {
    let s = withEgg();
    let events: ReturnType<typeof playDay>['events'] = [];
    for (let i = 0; i < 5; i += 1) {
      const r = playDay(s, day(i), 10, forcedPig);
      s = r.state;
      events = events.concat(r.events);
    }
    const hatch = events.find((e) => e.type === 'hatch');
    assert.ok(hatch && hatch.type === 'hatch');
    assert.equal(hatch.pet.species, 'pig');
    assert.equal(hatch.forced, true);
    assert.equal(hatch.odds.length, 12);
  });
});

describe('day close and catch-up (BR-10)', () => {
  function busyState(): PlayerState {
    let s = withEgg();
    s = playDay(s, day(0), 10).state;
    s = playDay(s, day(1), 10).state;
    return s;
  }

  it('AC-22: catching up 10 days at once equals closing them one by one', () => {
    const s = busyState();
    const target = day(14);
    const atOnce = catchUp(s, target, ctx).state;
    let stepwise = s;
    for (let i = 2; i < 14; i += 1) stepwise = unwrap(closeDay(stepwise, day(i), ctx)).state;
    assert.deepEqual(atOnce, stepwise);
  });

  it('is idempotent: running the same close twice changes nothing', () => {
    const s = busyState();
    const once = catchUp(s, day(10), ctx).state;
    const twice = catchUp(once, day(10), ctx);
    assert.deepEqual(twice.state, once);
    assert.equal(twice.events.length, 0);
    const reclose = unwrap(closeDay(once, day(3), ctx));
    assert.deepEqual(reclose.state, once);
  });
});
