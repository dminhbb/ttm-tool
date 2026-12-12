import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resolveAvatar } from '../domain/avatar';
import { grantBuff } from '../domain/buffs';
import { isWorkday } from '../domain/calendar';
import { DEFAULT_CONFIG } from '../domain/config';
import {
  addActivity, catchUp, equipPet, feedPet, freezePet, renamePet, setUseOriginalAvatar, startEgg, unfreezePet, useMeat,
} from '../domain/engine';
import type { PlayerState } from '../domain/types';
import { CAL, MON, ctx, day, makePet as pet, playDay, skipDay, unwrap, withPets } from './helpers';

const petOf = (s: PlayerState, id: string) => s.pets.find((p) => p.id === id) ?? s.memorial.find((p) => p.id === id);

/** The next `n` working days starting at `from` (inclusive). */
function workdays(from: number, n: number): string[] {
  const out: string[] = [];
  for (let i = from; out.length < n; i += 1) if (isWorkday(day(i), CAL)) out.push(day(i));
  return out;
}

describe('levels by consecutive fed days (PT-03..PT-09)', () => {
  it('uses 3/5/7/9 days for Lv2/3/4/5', () => {
    assert.deepEqual(DEFAULT_CONFIG.levelUpDays, [3, 5, 7, 9]);
  });

  it('AC-09: the 3rd fed day in a row levels Lv1 up to Lv2 and restarts the count', () => {
    let s = withPets(pet('a', 1, { streakDays: 2 }));
    s = unwrap(addActivity(s, MON, 10 * 60, ctx)).state;
    const r = unwrap(feedPet(s, 'a', MON, ctx));
    assert.ok(r.events.some((e) => e.type === 'level_up' && e.level === 2));
    assert.equal(petOf(r.state, 'a')?.level, 2);
    assert.equal(petOf(r.state, 'a')?.streakDays, 0);
  });

  it('AC-24: reaches Lv2/3/4/5 after 3, 8, 15 and 24 fed working days in a row (weekends and holidays do not break it)', () => {
    let s = withPets(pet('a', 1));
    const levelAfter: number[] = [];
    for (const d of workdays(0, 24)) {
      s = playDay(s, d, 10).state;
      levelAfter.push(petOf(s, 'a')?.level ?? 0);
    }
    assert.equal(levelAfter[2], 2);
    assert.equal(levelAfter[7], 3);
    assert.equal(levelAfter[14], 4);
    assert.equal(levelAfter[22], 4);
    assert.equal(levelAfter[23], 5);
  });

  it('no food before validMinutes, one meal per pet per valid day', () => {
    let s = withPets(pet('a', 1));
    assert.equal(feedPet(s, 'a', MON, ctx).ok, false);
    s = unwrap(addActivity(s, MON, 10 * 60, ctx)).state;
    s = unwrap(feedPet(s, 'a', MON, ctx)).state;
    assert.equal(petOf(s, 'a')?.streakDays, 1);
    assert.equal(feedPet(s, 'a', MON, ctx).ok, false);
  });

  it('feeds automatically at day close when the user forgot (PT-07)', () => {
    const s = playDay(withPets(pet('a', 1)), MON, 10).state;
    assert.equal(petOf(s, 'a')?.streakDays, 1);
    assert.equal(petOf(s, 'a')?.lastFedDate, MON);
  });

  it('AC-25: a missed working day resets the streak to 0 but keeps the level', () => {
    let s = withPets(pet('a', 1, { level: 3, streakDays: 6 }));
    s = skipDay(s, day(0)).state;
    assert.equal(petOf(s, 'a')?.status, 'hungry');
    assert.equal(petOf(s, 'a')?.streakDays, 0);
    assert.equal(petOf(s, 'a')?.level, 3);
    s = playDay(s, day(1), 10).state;
    assert.equal(petOf(s, 'a')?.status, 'healthy');
    assert.equal(petOf(s, 'a')?.streakDays, 1);
  });

  it('AC-20: 🍖 cures hunger and adds 1 day to the streak, but does not restore the broken streak', () => {
    let s = skipDay(withPets(pet('a', 1, { streakDays: 2 })), day(0)).state;
    s = catchUp(s, day(1), ctx).state;
    s.buffs = grantBuff([], 'meat', day(1), DEFAULT_CONFIG).buffs;
    const r = unwrap(useMeat(s, 'a', day(1), ctx));
    assert.equal(petOf(r.state, 'a')?.status, 'healthy');
    assert.equal(petOf(r.state, 'a')?.streakDays, 1);
    assert.equal(r.state.buffs.length, 0);
  });

  it('🍖 can complete a level', () => {
    const s = withPets(pet('a', 1, { level: 2, streakDays: 4 }));
    s.buffs = grantBuff([], 'meat', MON, DEFAULT_CONFIG).buffs;
    const r = unwrap(useMeat(s, 'a', MON, ctx));
    assert.equal(petOf(r.state, 'a')?.level, 3);
    assert.ok(r.events.some((e) => e.type === 'level_up' && e.level === 3));
  });

  it('AC-29: a Lv5 pet never eats or gets hungry (PT-24)', () => {
    let s = withPets(pet('a', 1, { level: 5 }));
    s.buffs = grantBuff([], 'meat', MON, DEFAULT_CONFIG).buffs;
    s = unwrap(addActivity(s, MON, 10 * 60, ctx)).state;
    assert.equal(feedPet(s, 'a', MON, ctx).ok, false);
    assert.equal(useMeat(s, 'a', MON, ctx).ok, false);
    s = skipDay(s, day(1)).state;
    s = skipDay(s, day(2)).state;
    assert.equal(petOf(s, 'a')?.status, 'healthy');
  });
});

describe('freezing (PT-20..PT-24)', () => {
  it('needs Lv3, a healthy pet and a pet below Lv5', () => {
    assert.equal(freezePet(withPets(pet('a', 1, { level: 2 })), 'a', MON, ctx).ok, false);
    assert.equal(freezePet(withPets(pet('a', 1, { level: 3, status: 'hungry' })), 'a', MON, ctx).ok, false);
    assert.equal(freezePet(withPets(pet('a', 1, { level: 5 })), 'a', MON, ctx).ok, false);
    assert.equal(freezePet(withPets(pet('a', 1, { level: 3, status: 'away' })), 'a', MON, ctx).ok, false);
  });

  it('AC-27: a frozen pet skips every daily rule, keeps its progress and frees the hands for a new egg', () => {
    let s = withPets(pet('a', 1, { level: 3, streakDays: 2 }));
    s = unwrap(freezePet(s, 'a', MON, ctx)).state;
    assert.equal(petOf(s, 'a')?.status, 'frozen');
    for (let i = 0; i < 5; i += 1) s = skipDay(s, day(i)).state; // a whole week without the tool
    assert.equal(petOf(s, 'a')?.status, 'frozen');
    assert.equal(petOf(s, 'a')?.streakDays, 2);
    assert.equal(petOf(s, 'a')?.level, 3);
    assert.equal(s.pets.length, 1, 'never dies or leaves');
    assert.equal(feedPet(s, 'a', day(7), ctx).ok, false);
    assert.equal(unwrap(startEgg(s, day(7), ctx)).state.egg?.status, 'incubating');
  });

  it('a frozen pet stays a valid avatar (AV-04, PT-22)', () => {
    let s = withPets(pet('a', 1, { level: 3 }));
    s = unwrap(freezePet(s, 'a', MON, ctx)).state;
    assert.equal(s.equippedPetId, 'a');
    const view = resolveAvatar(s, DEFAULT_CONFIG);
    assert.equal(view.kind === 'pet' && view.pet.id, 'a');
    assert.equal(unwrap(equipPet(s, 'a')).state.equippedPetId, 'a');
  });

  it('AC-28: unfreeze only when no pet is being raised and no egg is incubating; progress is kept', () => {
    let s = withPets(pet('a', 1, { level: 3, streakDays: 2, status: 'frozen' }), pet('b', 2, { level: 1 }));
    assert.equal(unfreezePet(s, 'a', MON, ctx).ok, false, 'b is being raised');
    s = withPets(pet('a', 1, { level: 3, streakDays: 2, status: 'frozen' }));
    s = unwrap(startEgg(s, MON, ctx)).state;
    assert.equal(unfreezePet(s, 'a', MON, ctx).ok, false, 'egg incubating');
    s = withPets(pet('a', 1, { level: 3, streakDays: 2, status: 'frozen' }), pet('b', 2, { level: 5 }));
    s = unwrap(unfreezePet(s, 'a', MON, ctx)).state;
    assert.equal(petOf(s, 'a')?.status, 'healthy');
    assert.equal(petOf(s, 'a')?.streakDays, 2);
    s = playDay(s, MON, 10).state;
    assert.equal(petOf(s, 'a')?.streakDays, 3);
  });
});

describe('hungry → away → back or dead (PT-10..PT-19)', () => {
  it('AC-13: the second missed day in a row makes a first-timer run away; it still takes a place', () => {
    let s = skipDay(withPets(pet('a', 1, { level: 2 })), day(0)).state;
    const r = skipDay(s, day(1));
    s = r.state;
    assert.equal(petOf(s, 'a')?.status, 'away');
    assert.equal(petOf(s, 'a')?.hasRunAway, true);
    assert.equal(s.pets.length, 1);
    assert.ok(r.events.some((e) => e.type === 'pet_away'));
  });

  it('AC-14: two valid days out of the next three (not consecutive) bring it back with its level', () => {
    let s = skipDay(skipDay(withPets(pet('a', 1, { level: 2 })), day(0)).state, day(1)).state;
    s = playDay(s, day(2), 10).state;
    assert.equal(petOf(s, 'a')?.status, 'away');
    s = skipDay(s, day(3)).state;
    const live = unwrap(addActivity(catchUp(s, day(4), ctx).state, day(4), 10 * 60, ctx));
    assert.ok(live.events.some((e) => e.type === 'pet_returned'), 'comes back in-session');
    assert.equal(petOf(live.state, 'a')?.status, 'healthy');
    assert.equal(petOf(live.state, 'a')?.level, 2);
  });

  it('AC-15: only one valid day in the window → the pet dies and frees the place', () => {
    let s = skipDay(skipDay(withPets(pet('a', 1, { level: 2 })), day(0)).state, day(1)).state;
    s = playDay(s, day(2), 10).state;
    s = skipDay(s, day(3)).state;
    const r = skipDay(s, day(4));
    assert.equal(r.state.pets.length, 0);
    assert.equal(r.state.memorial[0].id, 'a');
    assert.equal(r.state.memorial[0].diedOn, day(4));
    assert.ok(r.events.some((e) => e.type === 'pet_dead' && e.reason === 'not_recalled'));
  });

  it('AC-07: a pet that already ran away dies on the next 2-day starvation instead of leaving again', () => {
    let s = skipDay(withPets(pet('a', 1, { level: 3, hasRunAway: true })), day(0)).state;
    assert.equal(petOf(s, 'a')?.status, 'hungry');
    const r = skipDay(s, day(1));
    s = r.state;
    assert.equal(s.pets.length, 0);
    assert.equal(s.memorial[0].status, 'dead');
    assert.ok(r.events.some((e) => e.type === 'pet_dead' && e.reason === 'second_starvation'));
  });

  it('AC-16: holidays and weekends do not count in the 3-day window', () => {
    // Away after Mon 14 + Tue 15 are missed; Wed-Thu holiday; Fri 18, Sat 19 (make-up), Mon 21 form the window.
    let s = withPets(pet('a', 1));
    s.lastClosedDate = '2026-12-13';
    s = skipDay(s, '2026-12-14').state;
    s = skipDay(s, '2026-12-15').state;
    assert.equal(petOf(s, 'a')?.status, 'away');
    s = catchUp(s, '2026-12-18', ctx).state; // holiday days pass
    assert.equal(petOf(s, 'a')?.away?.workdaysElapsed, 0);
    s = playDay(s, '2026-12-18', 10).state;
    s = skipDay(s, '2026-12-19').state;
    s = catchUp(s, '2026-12-21', ctx).state;
    assert.equal(petOf(s, 'a')?.status, 'away', 'still within the window');
    s = playDay(s, '2026-12-21', 10).state;
    assert.equal(petOf(s, 'a')?.status, 'healthy');
  });

  it('weekends never make pets hungry (AC-12)', () => {
    let s = withPets(pet('a', 1));
    s.lastClosedDate = day(4);
    s = catchUp(s, day(7), ctx).state;
    assert.equal(petOf(s, 'a')?.status, 'healthy');
  });
});

describe('avatar (AV-01..AV-06)', () => {
  it('AC-08: falls back to the newest pet at home when the equipped pet runs away', () => {
    let s = withPets(pet('a', 1, { level: 5 }), pet('b', 2, { level: 5 }), pet('c', 3, { status: 'hungry' }));
    s = unwrap(equipPet(s, 'c')).state;
    s = skipDay(s, day(0)).state; // c runs away
    const view = resolveAvatar(s, DEFAULT_CONFIG);
    assert.equal(view.kind, 'pet');
    if (view.kind === 'pet') assert.equal(view.pet.id, 'b');
    assert.equal(s.equippedPetId, 'b');
  });

  it('shows the original photo with "đi vắng" when no pet is home', () => {
    const view = resolveAvatar(withPets(pet('a', 1, { status: 'away' })), DEFAULT_CONFIG);
    assert.deepEqual(view, { kind: 'original', away: true });
  });

  it('"Dùng ảnh gốc" wins everywhere', () => {
    const s = unwrap(setUseOriginalAvatar(withPets(pet('a', 1)), true)).state;
    assert.equal(resolveAvatar(s, DEFAULT_CONFIG).kind, 'original');
  });

  it('marks level 5 as legendary', () => {
    const lv4 = resolveAvatar(withPets(pet('a', 1, { level: 4 })), DEFAULT_CONFIG);
    assert.equal(lv4.kind === 'pet' && lv4.legendary, false);
    const view = resolveAvatar(withPets(pet('a', 1, { level: 5 })), DEFAULT_CONFIG);
    assert.equal(view.kind === 'pet' && view.legendary, true);
  });
});

describe('pet names (PT-02)', () => {
  it('trims, limits to 20 characters and filters bad words', () => {
    const s = withPets(pet('a', 1));
    assert.equal(unwrap(renamePet(s, 'a', '  Bánh   Bao ', ctx)).state.pets[0].name, 'Bánh Bao');
    assert.equal(renamePet(s, 'a', 'x'.repeat(21), ctx).ok, false);
    assert.equal(renamePet(s, 'a', '   ', ctx).ok, false);
    assert.equal(renamePet(s, 'a', 'con vcl', ctx).ok, false);
  });
});
