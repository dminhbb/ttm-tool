import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { GameError, getFeed, getZoo, runDevCommand, runGameAction, type DevClock, type GameDeps } from '../application/game-service';
import { addDays } from '../domain/dates';
import { upgradeLegacyState } from '../domain/engine';
import type { PlayerState } from '../domain/types';
import { MemoryGameStore } from '../infrastructure/memory-game-store';
import { CAL, MON, makePet, withPets } from './helpers';

/** REQ-20261203-10: 3-day eggs, 5 levels by consecutive fed days, freezing, 5-pet collection, public level-ups. */
function harness(): { deps: GameDeps; store: MemoryGameStore; clock: DevClock } {
  const store = new MemoryGameStore();
  const clock: DevClock = { offsetDays: 0 };
  const deps: GameDeps = {
    store,
    today: () => addDays(MON, clock.offsetDays),
    nowMs: () => Date.UTC(2026, 11, 7, 2, 0, 0),
    calendar: async () => CAL,
    userNames: async (ids) => new Map(ids.map((id) => [id, `User ${id}`])),
    devTools: true,
  };
  return { deps, store, clock };
}

describe('freeze flow through the service (REQ-20261203-10)', () => {
  it('hatch → Lv3 → egg refused → freeze → egg starts; every level-up is public; frozen pet stays on the lawn', async () => {
    const h = harness();
    await runDevCommand(h.deps, h.clock, MON, '1', { op: 'almostHatch' });
    let s = await runDevCommand(h.deps, h.clock, MON, '1', { op: 'minutes', minutes: 10 });
    const petId = s.pets[0].id;
    assert.equal(s.pets[0].level, 1);

    await runDevCommand(h.deps, h.clock, MON, '1', { op: 'almostLevel3' });
    await runDevCommand(h.deps, h.clock, MON, '1', { op: 'minutes', minutes: 10 });
    s = await runGameAction(h.deps, '1', { action: 'feed', petId });
    assert.equal(s.pets[0].level, 3);
    assert.ok(s.events.some((e) => e.type === 'level_up' && e.level === 3));

    await assert.rejects(runGameAction(h.deps, '1', { action: 'startEgg' }), (e: unknown) => e instanceof GameError && /Đóng băng/.test(e.message));
    s = await runGameAction(h.deps, '1', { action: 'freeze', petId });
    assert.equal(s.pets[0].status, 'frozen');
    assert.ok(s.events.some((e) => e.type === 'pet_frozen'));
    s = await runGameAction(h.deps, '1', { action: 'startEgg' });
    assert.equal(s.egg?.status, 'incubating');

    const feed = await getFeed(h.deps, '2');
    assert.ok(feed.items.some((i) => i.type === 'legend' && i.payload.pet?.level === 3), 'Lv3 is public');
    const zoo = await getZoo(h.deps, '2');
    assert.equal(zoo.residents.length, 1);
    assert.equal(zoo.residents[0].frozen, true);

    await assert.rejects(runGameAction(h.deps, '1', { action: 'unfreeze', petId }), GameError, 'egg incubating');
  });
});

describe('legacy states (owner decision 2026-12-03, option b)', () => {
  it('keeps the level a pet earned by meals and starts a fresh streak', () => {
    const legacy = withPets(makePet('a', 1)) as PlayerState;
    const old = legacy.pets[0] as unknown as Record<string, unknown>;
    delete old.level;
    delete old.streakDays;
    old.meals = 12;
    old.maxLevel = 3;
    const up = upgradeLegacyState(legacy);
    assert.equal(up.pets[0].level, 3);
    assert.equal(up.pets[0].streakDays, 0);
    assert.equal((up.pets[0] as unknown as Record<string, unknown>).meals, undefined);
  });

  it('returns new states unchanged', () => {
    const s = withPets(makePet('a', 1, { level: 2, streakDays: 1 }));
    assert.equal(upgradeLegacyState(s), s);
  });
});
