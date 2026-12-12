import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getGameState, runGameAction, type GameDeps } from '../application/game-service';
import { DEFAULT_CONFIG } from '../domain/config';
import { createPlayer } from '../domain/engine';
import { displayName } from '../domain/species';
import type { PlayerState } from '../domain/types';
import { MemoryGameStore } from '../infrastructure/memory-game-store';
import { CAL, makePet } from './helpers';

/** REQ-20261210-02: owner gifts for maiptp and linhtm10. */
const D = '2026-12-10'; // Thursday, first day of the Noel event
const BEFORE_1030 = Date.UTC(2026, 11, 10, 3, 29, 0); // 10:29 Vietnam time
const AFTER_1030 = Date.UTC(2026, 11, 10, 3, 30, 0); // 10:30 Vietnam time
const LOGINS = new Map([['maiptp', 11], ['linhtm10', 12], ['dunglq1', 13]]);

function harness(): { deps: GameDeps; store: MemoryGameStore; clock: { now: number } } {
  const store = new MemoryGameStore();
  const clock = { now: BEFORE_1030 };
  const deps: GameDeps = {
    store,
    today: () => D,
    nowMs: () => clock.now,
    calendar: async () => CAL,
    userNames: async (ids) => new Map(ids.map((id) => [id, `User ${id}`])),
    userIdsByLogin: async (logins) => new Map(logins.filter((l) => LOGINS.has(l)).map((l) => [l, LOGINS.get(l)!])),
    devTools: false,
  };
  return { deps, store, clock };
}

/** A player with no pet, an egg on its 1st day and the welcome ticket already used (draw refused without a pet). */
async function seed(store: MemoryGameStore, userId: string, tweak?: (s: PlayerState) => void): Promise<void> {
  const state = createPlayer(userId, D);
  state.eggsStarted = 1;
  state.egg = { id: `${userId}-egg1`, status: 'incubating', startedOn: '2026-12-09', validDays: 1, lastCreditedDate: '2026-12-09' };
  state.noel = { streak: 1, lastLoginWorkday: D, ticketsGranted: 1, ticket: null, prize: null, draws: [], welcomeGiven: true };
  tweak?.(state);
  await store.mutatePlayer(userId, () => ({ record: { state, lastHeartbeatAt: null }, result: null }));
}

describe('owner gifts (REQ-20261210-02)', () => {
  it('ships the gifts for maiptp (Trâu điên) and linhtm10 (Khỉ đột), Noel ticket from 10:30 10/12', () => {
    const byId = new Map(DEFAULT_CONFIG.ownerGifts.map((g) => [g.id, g]));
    assert.deepEqual(byId.get('20261210-maiptp-hatch')?.hatch, { species: 'ox', variant: 'den', name: 'Trâu điên' });
    assert.deepEqual(byId.get('20261210-linhtm10-hatch')?.hatch, { species: 'monkey', variant: 'dot' });
    assert.equal(displayName('monkey', 'dot'), 'Khỉ đột');
    for (const u of ['maiptp', 'linhtm10']) {
      const ticket = DEFAULT_CONFIG.ownerGifts.find((g) => g.username === u && g.noelTicket);
      assert.equal(ticket?.fromMs, AFTER_1030, `${u} ticket at 10:30 VN`);
    }
  });

  it('next login: the egg in progress is replaced and hatches at once into the gifted pet, only once', async () => {
    const h = harness();
    await seed(h.store, '11');
    await seed(h.store, '12');
    const mai = await getGameState(h.deps, '11');
    assert.equal(mai.egg, null);
    assert.equal(mai.pets.length, 1);
    assert.deepEqual([mai.pets[0].species, mai.pets[0].variant, mai.pets[0].name], ['ox', 'den', 'Trâu điên']);
    assert.equal(mai.equippedPetId, mai.pets[0].id);
    assert.ok(mai.events.some((e) => e.type === 'hatch'), 'the hatch show plays');
    const linh = await getGameState(h.deps, '12');
    assert.deepEqual([linh.pets[0].species, linh.pets[0].variant, linh.pets[0].name], ['monkey', 'dot', 'Khỉ đột']);
    const again = await getGameState(h.deps, '11');
    assert.equal(again.pets.length, 1, 'given once');
    assert.equal(again.events.some((e) => e.type === 'hatch'), false);
    assert.equal(JSON.stringify(mai).includes('maiptp'), false, 'nothing in the response reveals the gift');
  });

  it('Noel ticket: not before 10:30, then 1 ticket that can be drawn at random, given once', async () => {
    const h = harness();
    await seed(h.store, '11');
    const early = await getGameState(h.deps, '11');
    assert.equal(early.noel.ticket, null);
    h.clock.now = AFTER_1030;
    const late = await getGameState(h.deps, '11');
    assert.deepEqual(late.noel.ticket, { grantedOn: D });
    const drawn = await runGameAction(h.deps, '11', { action: 'drawNoel' });
    assert.equal(drawn.noel.ticket, null);
    assert.equal(drawn.noel.draws.length + (drawn.noel.prize ? 1 : 0), 1, 'the draw went through (has a pet now)');
    assert.equal((await getGameState(h.deps, '11')).noel.ticket, null, 'given once');
  });

  it('a player still holding the welcome ticket keeps exactly 1 ticket', async () => {
    const h = harness();
    h.clock.now = AFTER_1030;
    await seed(h.store, '12', (s) => { s.noel = { ...s.noel!, ticket: { grantedOn: D } }; });
    const r = await getGameState(h.deps, '12');
    assert.deepEqual(r.noel.ticket, { grantedOn: D });
    assert.equal(r.pets.length, 1);
  });

  it('other accounts get nothing', async () => {
    const h = harness();
    h.clock.now = AFTER_1030;
    await seed(h.store, '13');
    await seed(h.store, '99');
    for (const id of ['13', '99']) {
      const r = await getGameState(h.deps, id);
      assert.equal(r.pets.length, 0, id);
      assert.equal(r.egg?.status, 'incubating', id);
      assert.equal(r.noel.ticket, null, id);
    }
  });

  it('the hatch waits while a pet is being raised (one pet at a time), the ticket is still given', async () => {
    const h = harness();
    h.clock.now = AFTER_1030;
    await seed(h.store, '11', (s) => { s.egg = null; s.pets = [makePet('11-pet1', 1, { level: 1 })]; s.hatchedCount = 1; });
    const r = await getGameState(h.deps, '11');
    assert.equal(r.pets.length, 1);
    assert.deepEqual(r.noel.ticket, { grantedOn: D });
  });
});
