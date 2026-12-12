import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { grantBuff } from '../domain/buffs';
import { DEFAULT_CONFIG } from '../domain/config';
import { addActivity, catchUp, closeDay, startEgg, type EngineContext } from '../domain/engine';
import type { PlayerState } from '../domain/types';
import { MON, ctx, day, makePet, newPlayer, playDay, skipDay, unwrap, withPets } from './helpers';

const forcedPig: EngineContext = { ...ctx, forcedHatch: { species: 'pig', variant: 'hong' } };

function withEgg(date = MON): PlayerState {
  return unwrap(startEgg(newPlayer(date), date, ctx)).state;
}

describe('incubation (EG-01..EG-06)', () => {
  it('AC-04: hatches during the session that completes the 3rd valid day, and the pet becomes the avatar', () => {
    assert.equal(DEFAULT_CONFIG.hatchDays, 3);
    let s = withEgg();
    for (let i = 0; i < 2; i += 1) s = playDay(s, day(i), 15).state;
    assert.equal(s.egg?.validDays, 2);
    const live = unwrap(addActivity(catchUp(s, day(2), ctx).state, day(2), 10 * 60, ctx));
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
    for (let i = 0; i < 2; i += 1) s = playDay(s, day(i), 10).state;
    const r = skipDay(s, day(2));
    assert.equal(r.state.egg?.status, 'spoiled');
    assert.equal(r.state.rottenEggs, 1);
    assert.ok(r.events.some((e) => e.type === 'egg_spoiled'));
    const fresh = unwrap(startEgg(r.state, day(3), ctx)).state;
    assert.equal(fresh.egg?.status, 'incubating');
    assert.equal(fresh.egg?.validDays, 0);
  });

  it('AC-12: weekends do not spoil the egg', () => {
    let s = withEgg(day(4));
    s = playDay(s, day(4), 10).state; // Fri
    s = catchUp(s, day(7), ctx).state; // Sat, Sun untouched
    s = playDay(s, day(7), 10).state; // Mon
    assert.equal(s.egg?.status, 'incubating');
    assert.equal(s.egg?.validDays, 2);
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
    const r = skipDay(s, day(1));
    assert.equal(r.state.egg?.status, 'incubating');
    assert.equal(r.state.egg?.validDays, 1);
    assert.equal(r.state.buffs.length, 0);
    const second = skipDay(r.state, day(2));
    assert.equal(second.state.egg?.status, 'spoiled');
  });

  it('AC-06: cannot start an egg when the collection holds 5 pets, frozen and Lv5 pets included', () => {
    const s = withPets(
      makePet('a', 1, { status: 'frozen', level: 3 }), makePet('b', 2, { status: 'frozen', level: 4 }),
      makePet('c', 3, { level: 5 }), makePet('d', 4, { level: 5 }), makePet('e', 5, { status: 'frozen', level: 3 }),
    );
    const r = startEgg(s, MON, ctx);
    assert.equal(r.ok, false);
    if (!r.ok) assert.match(r.error, /đủ 5 pet/);
  });

  it('AC-26: cannot start an egg while raising a pet below Lv3', () => {
    const r = startEgg(withPets(makePet('a', 1, { level: 2 })), MON, ctx);
    assert.equal(r.ok, false);
    if (!r.ok) assert.match(r.error, /Lv3 rồi đóng băng/);
  });

  it('AC-06c: a Lv3+ pet must be frozen first; an away pet blocks too', () => {
    const r = startEgg(withPets(makePet('a', 1, { level: 3 })), MON, ctx);
    assert.equal(r.ok, false);
    if (!r.ok) assert.match(r.error, /Đóng băng bé/);
    const away = startEgg(withPets(makePet('a', 1, { level: 4, status: 'away' })), MON, ctx);
    assert.equal(away.ok, false);
  });

  it('AC-06d: an egg can start once every pet is frozen or at Lv5', () => {
    const s = withPets(makePet('a', 1, { status: 'frozen', level: 3 }), makePet('b', 2, { level: 5 }));
    assert.equal(unwrap(startEgg(s, MON, ctx)).state.egg?.status, 'incubating');
  });

  it('cannot incubate two eggs at once', () => {
    assert.equal(startEgg(withEgg(), MON, ctx).ok, false);
  });

  it('applies a forced result (demo) and logs the odds used', () => {
    let s = withEgg();
    let events: ReturnType<typeof playDay>['events'] = [];
    for (let i = 0; i < 3; i += 1) {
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
