import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resolveAvatar } from '../domain/avatar';
import { grantBuff } from '../domain/buffs';
import { DEFAULT_CONFIG } from '../domain/config';
import { addActivity, catchUp, equipPet, feedPet, levelFor, renamePet, setUseOriginalAvatar, useMeat } from '../domain/engine';
import type { Pet, PlayerState } from '../domain/types';
import { MON, ctx, day, newPlayer, playDay, skipDay, unwrap } from './helpers';

function pet(id: string, seq: number, meals = 0): Pet {
  return {
    id, seq, species: 'pig', variant: 'hong', name: `Bé ${id}`, meals, maxLevel: levelFor(meals, DEFAULT_CONFIG), status: 'healthy',
    hasRunAway: false, away: null, foodDate: null, lastFedDate: null, hatchedOn: MON, diedOn: null, workdaysOwned: 0,
  };
}

function withPets(...pets: Pet[]): PlayerState {
  const s = newPlayer();
  s.pets = pets;
  s.hatchedCount = pets.length;
  s.equippedPetId = pets[pets.length - 1]?.id ?? null;
  return s;
}

const petOf = (s: PlayerState, id: string) => s.pets.find((p) => p.id === id) ?? s.memorial.find((p) => p.id === id);

describe('feeding and levels (PT-03..PT-09)', () => {
  it('AC-09: 5 levels at 0 / 3 / 10 / 21 / 40 meals', () => {
    const expected: Array<[number, number]> = [[0, 1], [2, 1], [3, 2], [9, 2], [10, 3], [20, 3], [21, 4], [39, 4], [40, 5], [99, 5]];
    for (const [meals, level] of expected) assert.equal(levelFor(meals, DEFAULT_CONFIG), level, String(meals));
    let s = withPets(pet('a', 1, 2));
    s = unwrap(addActivity(s, MON, 10 * 60, ctx)).state;
    const r = unwrap(feedPet(s, 'a', MON, ctx));
    assert.ok(r.events.some((e) => e.type === 'level_up' && e.level === 2));
    assert.equal(petOf(r.state, 'a')?.maxLevel, 2);
  });

  it('no food before 10 minutes, one meal per pet per valid day', () => {
    let s = withPets(pet('a', 1));
    assert.equal(feedPet(s, 'a', MON, ctx).ok, false);
    s = unwrap(addActivity(s, MON, 10 * 60, ctx)).state;
    s = unwrap(feedPet(s, 'a', MON, ctx)).state;
    assert.equal(petOf(s, 'a')?.meals, 1);
    assert.equal(feedPet(s, 'a', MON, ctx).ok, false);
  });

  it('feeds automatically at day close when the user forgot (PT-07)', () => {
    const s = playDay(withPets(pet('a', 1), pet('b', 2)), MON, 10).state;
    assert.equal(petOf(s, 'a')?.meals, 1);
    assert.equal(petOf(s, 'b')?.meals, 1);
  });

  it('a hungry pet that eats is healthy again and keeps its meals (PT-11, PT-05)', () => {
    let s = skipDay(withPets(pet('a', 1, 5)), day(0)).state;
    assert.equal(petOf(s, 'a')?.status, 'hungry');
    s = playDay(s, day(1), 10).state;
    assert.equal(petOf(s, 'a')?.status, 'healthy');
    assert.equal(petOf(s, 'a')?.meals, 6);
  });

  it('AC-20: 🍖 cures hunger immediately', () => {
    let s = skipDay(withPets(pet('a', 1, 3)), day(0)).state;
    s = catchUp(s, day(1), ctx).state;
    s.buffs = grantBuff([], 'meat', day(1), DEFAULT_CONFIG).buffs;
    const r = unwrap(useMeat(s, 'a', day(1), ctx));
    assert.equal(petOf(r.state, 'a')?.status, 'healthy');
    assert.equal(petOf(r.state, 'a')?.meals, 4);
    assert.equal(r.state.buffs.length, 0);
  });
});

describe('hungry → away → back or dead (PT-10..PT-19)', () => {
  it('AC-13: the second missed day in a row makes a first-timer run away; it still takes a slot', () => {
    let s = skipDay(withPets(pet('a', 1, 4)), day(0)).state;
    const r = skipDay(s, day(1));
    s = r.state;
    assert.equal(petOf(s, 'a')?.status, 'away');
    assert.equal(petOf(s, 'a')?.hasRunAway, true);
    assert.equal(s.pets.length, 1);
    assert.ok(r.events.some((e) => e.type === 'pet_away'));
  });

  it('AC-14: two valid days out of the next three (not consecutive) bring it back with its meals', () => {
    let s = skipDay(skipDay(withPets(pet('a', 1, 4)), day(0)).state, day(1)).state;
    s = playDay(s, day(2), 10).state;
    assert.equal(petOf(s, 'a')?.status, 'away');
    s = skipDay(s, day(3)).state;
    const live = unwrap(addActivity(catchUp(s, day(4), ctx).state, day(4), 10 * 60, ctx));
    assert.ok(live.events.some((e) => e.type === 'pet_returned'), 'comes back in-session');
    assert.equal(petOf(live.state, 'a')?.status, 'healthy');
    assert.equal(petOf(live.state, 'a')?.meals, 4);
  });

  it('AC-15: only one valid day in the window → the pet dies and frees the slot', () => {
    let s = skipDay(skipDay(withPets(pet('a', 1, 4)), day(0)).state, day(1)).state;
    s = playDay(s, day(2), 10).state;
    s = skipDay(s, day(3)).state;
    const r = skipDay(s, day(4));
    assert.equal(r.state.pets.length, 0);
    assert.equal(r.state.memorial[0].id, 'a');
    assert.equal(r.state.memorial[0].diedOn, day(4));
    assert.ok(r.events.some((e) => e.type === 'pet_dead' && e.reason === 'not_recalled'));
  });

  it('AC-07: a pet that already ran away dies on the next 2-day starvation instead of leaving again', () => {
    const p = pet('a', 1, 9);
    p.hasRunAway = true;
    let s = skipDay(withPets(p), day(0)).state;
    assert.equal(petOf(s, 'a')?.status, 'hungry');
    const r = skipDay(s, day(1));
    s = r.state;
    assert.equal(s.pets.length, 0);
    assert.equal(s.memorial[0].status, 'dead');
    assert.ok(r.events.some((e) => e.type === 'pet_dead' && e.reason === 'second_starvation'));
  });

  it('AC-16: holidays and weekends do not count in the 3-day window', () => {
    // Away after Mon 14 + Tue 15 are missed; Wed-Thu holiday; Fri 18, Sat 19 (make-up), Mon 21 form the window.
    let s = withPets(pet('a', 1, 2));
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

describe('avatar (AV-01..AV-05)', () => {
  it('AC-08: falls back to the newest pet at home when the equipped pet runs away', () => {
    let s = withPets(pet('a', 1), pet('b', 2), pet('c', 3));
    s = unwrap(equipPet(s, 'c')).state;
    s.pets[0].status = 'healthy';
    s.pets[2].status = 'hungry';
    s = skipDay(s, day(0)).state; // a, b hungry; c away
    const view = resolveAvatar(s, DEFAULT_CONFIG);
    assert.equal(view.kind, 'pet');
    if (view.kind === 'pet') {
      assert.equal(view.pet.id, 'b');
      assert.equal(view.mood, 'hungry');
    }
    assert.equal(s.equippedPetId, 'b');
  });

  it('shows the original photo with "đi vắng" when no pet is home', () => {
    const p = pet('a', 1);
    p.status = 'away';
    const view = resolveAvatar(withPets(p), DEFAULT_CONFIG);
    assert.deepEqual(view, { kind: 'original', away: true });
  });

  it('"Dùng ảnh gốc" wins everywhere', () => {
    const s = unwrap(setUseOriginalAvatar(withPets(pet('a', 1)), true)).state;
    assert.equal(resolveAvatar(s, DEFAULT_CONFIG).kind, 'original');
  });

  it('marks level 5 as legendary, level 4 not', () => {
    const l4 = resolveAvatar(withPets(pet('b', 1, 39)), DEFAULT_CONFIG);
    assert.equal(l4.kind === 'pet' && l4.legendary, false);
    const view = resolveAvatar(withPets(pet('a', 1, 40)), DEFAULT_CONFIG);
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
