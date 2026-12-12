import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  GameError, getFeed, getGameState, getZoo, runDevCommand, runGameAction, type DevClock, type GameDeps,
} from '../application/game-service';
import { listPairs, runPairCommand } from '../application/pair-service';
import { DEFAULT_CONFIG } from '../domain/config';
import { addDays, daysBetween, type IsoDate } from '../domain/dates';
import { createPlayer } from '../domain/engine';
import { emptyNoel } from '../domain/noel';
import type { PairRecord } from '../domain/pairing';
import type { Pet, PlayerState } from '../domain/types';
import { MemoryGameStore } from '../infrastructure/memory-game-store';
import { CAL, MON, makePet } from './helpers';

interface Harness { deps: GameDeps; store: MemoryGameStore; clock: DevClock }

/** `noel`: overrides of the Noel config. Passing only `odds` makes "better luck next time" impossible (missPct 0). */
function harness(noel?: Partial<typeof DEFAULT_CONFIG.noel>): Harness {
  const store = new MemoryGameStore();
  const clock: DevClock = { offsetDays: 0 };
  const config = noel ? { ...DEFAULT_CONFIG, noel: { ...DEFAULT_CONFIG.noel, missPct: 0, ...noel } } : undefined;
  const deps: GameDeps = {
    store,
    config,
    today: () => addDays(MON, clock.offsetDays),
    nowMs: () => Date.UTC(2026, 11, 7, 2, 0, 0),
    calendar: async () => CAL,
    userNames: async (ids) => new Map(ids.map((id) => [id, `User ${id}`])),
    devTools: true,
  };
  return { deps, store, clock };
}

const goTo = (h: Harness, date: IsoDate) => { h.clock.offsetDays = daysBetween(MON, date); };

/** Stores a player whose last closed day is the day before `date`, so no day is lost when the test starts. */
async function seed(h: Harness, userId: string, date: IsoDate, pets: Pet[], tweak?: (s: PlayerState) => void): Promise<void> {
  const state = createPlayer(userId, date);
  state.pets = pets;
  state.hatchedCount = pets.length;
  state.equippedPetId = pets[0]?.id ?? null;
  tweak?.(state);
  await h.store.mutatePlayer(userId, () => ({ record: { state, lastHeartbeatAt: null }, result: null }));
}

const pet = (userId: string, n: number, species: Pet['species'], variant: string, over: Partial<Pet> = {}) =>
  makePet(`${userId}-pet${n}`, n, { species, variant, ...over });

const request = (petId: string, targetUserId: number, targetPetId: string) => ({ op: 'request' as const, petId, targetUserId, targetPetId });

async function openPairs(h: Harness): Promise<PairRecord[]> {
  return h.store.listOpenPairs();
}

const D = '2026-12-14'; // Monday inside the event

describe('Noel service: tickets, draw and wearing', () => {
  it('opens on 10/12 with a gift ticket at the first login, then 1 more ticket per 2 working-day logins', async () => {
    const h = harness();
    goTo(h, '2026-12-09');
    await seed(h, '1', '2026-12-09', [pet('1', 1, 'tiger', 'vang')]);
    const before = await getGameState(h.deps, '1');
    assert.equal(before.noel.open, false);
    assert.equal(before.noel.ticket, null);
    goTo(h, '2026-12-10');
    const gift = await getGameState(h.deps, '1');
    assert.equal(gift.noel.open, true);
    assert.deepEqual(gift.noel.ticket, { grantedOn: '2026-12-10' });
    assert.ok(gift.events.some((e) => e.type === 'noel_ticket'));
    assert.ok((await getFeed(h.deps, '1')).items.some((i) => i.type === 'noel_ticket' && i.visibility === 'private'));
    await runGameAction(h.deps, '1', { action: 'drawNoel' });
    goTo(h, '2026-12-11');
    const second = await getGameState(h.deps, '1');
    assert.deepEqual(second.noel.ticket, { grantedOn: '2026-12-11' }, '10/12 + 11/12 = 2 working days in a row');
  });

  it('login "dunglq1" gets the sleigh on the 2nd draw; nobody else does, and nothing in the state reveals it', async () => {
    const h = harness({ odds: { hat: 0, scarf: 0, sleigh: 0 }, missPct: 100 });
    h.deps.userIdsByLogin = async (logins) => new Map(logins.filter((l) => l === 'dunglq1').map((l) => [l, 7]));
    goTo(h, D);
    for (const id of ['7', '8']) {
      await seed(h, id, D, [pet(id, 1, 'tiger', 'vang')], (s) => { s.noel = { ...emptyNoel(), ticket: { grantedOn: D }, ticketsGranted: 1, welcomeGiven: true }; });
    }
    for (const id of ['7', '8']) assert.equal((await runGameAction(h.deps, id, { action: 'drawNoel' })).noel.draws[0].outcome, 'missed', `${id} 1st draw`);
    for (const id of ['7', '8']) {
      await h.store.mutatePlayer(id, (cur) => {
        const state = structuredClone(cur!.state);
        state.noel = { ...state.noel!, ticket: { grantedOn: D }, ticketsGranted: 2 };
        return { record: { ...cur!, state }, result: null };
      });
    }
    const mine = await runGameAction(h.deps, '7', { action: 'drawNoel' });
    assert.deepEqual(mine.noel.prize, { item: 'sleigh', wonOn: D });
    const other = await runGameAction(h.deps, '8', { action: 'drawNoel' });
    assert.equal(other.noel.prize, null);
    assert.equal(other.noel.draws[0].outcome, 'missed');
    assert.equal(JSON.stringify(mine).includes('forced'), false);
    assert.equal(JSON.stringify(mine).includes('dunglq1'), false);
  });

  it('draw then wear: the prize waits for a pet, a pet that has it is refused, another pet can take it', async () => {
    const h = harness({ odds: { scarf: 100, hat: 0, sleigh: 0 } });
    goTo(h, D);
    await seed(h, '1', D, [pet('1', 1, 'tiger', 'vang', { noelItems: ['scarf'] }), pet('1', 2, 'cat', 'cam')], (s) => {
      s.noel = { ...emptyNoel(), ticket: { grantedOn: D }, ticketsGranted: 1 };
    });
    const drawn = await runGameAction(h.deps, '1', { action: 'drawNoel' });
    assert.equal(drawn.noel.ticket, null);
    assert.equal(drawn.noel.prize?.item, 'scarf');
    assert.ok(drawn.events.some((e) => e.type === 'noel_drawn' && e.outcome === 'pending'));
    await assert.rejects(runGameAction(h.deps, '1', { action: 'drawNoel' }), GameError);
    await assert.rejects(runGameAction(h.deps, '1', { action: 'attachNoel', petId: '1-pet1' }), (e: unknown) => e instanceof GameError && /đã có/.test(e.message));
    const worn = await runGameAction(h.deps, '1', { action: 'attachNoel', petId: '1-pet2' });
    assert.deepEqual(worn.pets.find((p) => p.id === '1-pet2')?.noelItems, ['scarf']);
    assert.equal(worn.noel.prize, null);
    assert.equal(worn.noel.draws[0].outcome, 'attached');
  });

  it('skips the prize (no reroll) when every pet already has it', async () => {
    const h = harness({ odds: { scarf: 0, hat: 100, sleigh: 0 } });
    goTo(h, D);
    await seed(h, '1', D, [pet('1', 1, 'tiger', 'vang', { noelItems: ['hat'] })], (s) => {
      s.noel = { ...emptyNoel(), ticket: { grantedOn: D }, ticketsGranted: 1 };
    });
    const drawn = await runGameAction(h.deps, '1', { action: 'drawNoel' });
    assert.equal(drawn.noel.prize, null);
    assert.equal(drawn.noel.ticket, null);
    assert.equal(drawn.noel.draws[0].outcome, 'skipped');
    assert.ok(drawn.events.some((e) => e.type === 'noel_drawn' && e.outcome === 'skipped'));
  });

  it('the dev ticket button gives a ticket once', async () => {
    const h = harness();
    goTo(h, D);
    await seed(h, '1', D, [pet('1', 1, 'tiger', 'vang')]);
    const s = await runDevCommand(h.deps, h.clock, MON, '1', { op: 'noelTicket' });
    assert.ok(s.noel.ticket);
    await assert.rejects(runDevCommand(h.deps, h.clock, MON, '1', { op: 'noelTicket' }), GameError);
  });

  it('items, ticket and pending prize vanish once 25/12 has closed, and the player is told', async () => {
    const h = harness();
    goTo(h, '2026-12-24');
    await seed(h, '1', '2026-12-24', [pet('1', 1, 'tiger', 'vang', { noelItems: ['hat', 'sleigh'] })]);
    assert.deepEqual((await getGameState(h.deps, '1')).pets[0].noelItems, ['hat', 'sleigh']);
    goTo(h, '2026-12-28');
    const s = await getGameState(h.deps, '1');
    assert.equal(s.pets[0].noelItems, undefined);
    assert.ok(s.events.some((e) => e.type === 'noel_expired'));
    assert.equal(s.noel.open, false);
  });
});

describe('Noel service: pairing', () => {
  async function twoPlayers(h: Harness): Promise<void> {
    goTo(h, D);
    await seed(h, '1', D, [pet('1', 1, 'tiger', 'vang')]);
    await seed(h, '2', D, [pet('2', 1, 'dragon', 'do')]);
  }

  it('needs both owners: request, then accept; the other owner sees and counts the request', async () => {
    const h = harness();
    await twoPlayers(h);
    const sent = await runPairCommand(h.deps, '1', request('1-pet1', 2, '2-pet1'));
    assert.equal(sent.pairs[0].role, 'outgoing');
    assert.equal(sent.pairs[0].partner.ownerName, 'User 2');
    const inbox = await listPairs(h.deps, '2');
    assert.equal(inbox.pairs[0].role, 'incoming');
    assert.equal((await getGameState(h.deps, '2')).incomingPairRequests, 1);
    assert.equal((await getGameState(h.deps, '1')).incomingPairRequests, 0);
    await assert.rejects(runPairCommand(h.deps, '1', { op: 'accept', pairId: sent.pairs[0].id }), GameError, 'the requester cannot accept');
    const accepted = await runPairCommand(h.deps, '2', { op: 'accept', pairId: sent.pairs[0].id });
    assert.equal(accepted.pairs[0].role, 'active');
    assert.equal(accepted.pairs[0].startedOn, D);
    assert.equal(accepted.pairs[0].nextBirthOn, '2027-01-13', '30 days after the day they paired');
  });

  it('refuses clashing animals, a second pairing of the same pet, other owners\' pets and requests outside the event', async () => {
    const h = harness();
    goTo(h, D);
    await seed(h, '1', D, [pet('1', 1, 'tiger', 'vang'), pet('1', 2, 'rat', 'xam')]);
    await seed(h, '2', D, [pet('2', 1, 'monkey', 'vang')]);
    await seed(h, '3', D, [pet('3', 1, 'dragon', 'do')]);
    await assert.rejects(runPairCommand(h.deps, '1', request('1-pet1', 2, '2-pet1')), (e: unknown) => e instanceof GameError && /tứ hành xung/.test(e.message));
    await assert.rejects(runPairCommand(h.deps, '1', request('2-pet1', 3, '3-pet1')), (e: unknown) => e instanceof GameError && /không tìm thấy/i.test(e.message), 'not my pet');
    await assert.rejects(runPairCommand(h.deps, '1', request('1-pet1', 1, '1-pet2')), GameError, 'same owner');
    await runPairCommand(h.deps, '1', request('1-pet1', 3, '3-pet1'));
    await assert.rejects(runPairCommand(h.deps, '2', request('2-pet1', 3, '3-pet1')), (e: unknown) => e instanceof GameError && /lời mời hoặc đang ghép/.test(e.message));
    goTo(h, '2026-12-28');
    await seed(h, '4', '2026-12-28', [pet('4', 1, 'cat', 'cam')]);
    await seed(h, '5', '2026-12-28', [pet('5', 1, 'pig', 'nha')]);
    await assert.rejects(runPairCommand(h.deps, '4', request('4-pet1', 5, '5-pet1')), (e: unknown) => e instanceof GameError && /Noel/.test(e.message));
  });

  it('either owner can decline, cancel or end; ending frees both pets for a new pairing', async () => {
    const h = harness();
    await twoPlayers(h);
    const sent = await runPairCommand(h.deps, '1', request('1-pet1', 2, '2-pet1'));
    const declined = await runPairCommand(h.deps, '2', { op: 'end', pairId: sent.pairs[0].id });
    assert.deepEqual(declined.pairs, []);
    const again = await runPairCommand(h.deps, '1', request('1-pet1', 2, '2-pet1'));
    await runPairCommand(h.deps, '2', { op: 'accept', pairId: again.pairs[0].id });
    const ended = await runPairCommand(h.deps, '1', { op: 'end', pairId: again.pairs[0].id });
    assert.deepEqual(ended.pairs, []);
    assert.equal((await openPairs(h)).length, 0);
    await runPairCommand(h.deps, '2', request('2-pet1', 1, '1-pet1'));
    await assert.rejects(runPairCommand(h.deps, '2', { op: 'end', pairId: '999' }), GameError);
  });

  it('paired pets walk together in the Zoo and share the sleigh with their partner', async () => {
    const h = harness();
    goTo(h, D);
    await seed(h, '1', D, [pet('1', 1, 'tiger', 'vang', { noelItems: ['sleigh', 'hat'] })]);
    await seed(h, '2', D, [pet('2', 1, 'dragon', 'do'), pet('2', 2, 'cat', 'cam')]);
    const sent = await runPairCommand(h.deps, '1', request('1-pet1', 2, '2-pet1'));
    let zoo = await getZoo(h.deps, '1');
    assert.equal(zoo.residents.find((r) => r.petId === '2-pet1')?.pairBusy, true);
    assert.equal(zoo.residents.find((r) => r.petId === '2-pet1')?.pairId, null, 'a pending request does not walk together');
    await runPairCommand(h.deps, '2', { op: 'accept', pairId: sent.pairs[0].id });
    zoo = await getZoo(h.deps, '2');
    const a = zoo.residents.find((r) => r.petId === '1-pet1');
    const b = zoo.residents.find((r) => r.petId === '2-pet1');
    const c = zoo.residents.find((r) => r.petId === '2-pet2');
    assert.ok(a && b && c);
    assert.equal(a.pairId, b.pairId);
    assert.notEqual(a.pairId, null);
    assert.equal(a.partnerPetId, '2-pet1');
    assert.equal(b.partnerPetId, '1-pet1');
    assert.equal(a.rideSleigh, true);
    assert.equal(b.rideSleigh, true, 'the partner rides along');
    assert.deepEqual(b.noelItems, [], 'riding does not give the partner the item');
    assert.equal(c.rideSleigh, false);
    assert.equal(c.pairId, null);
  });

  it('pending requests lapse for good after the event', async () => {
    const h = harness();
    await twoPlayers(h);
    await runPairCommand(h.deps, '1', request('1-pet1', 2, '2-pet1'));
    goTo(h, '2026-12-28');
    await getGameState(h.deps, '2');
    assert.equal((await openPairs(h)).length, 0);
  });
});

describe('Noel service: the monthly baby', () => {
  async function pairedPlayers(h: Harness, a: Pet[], b: Pet[], nextBirthOn: IsoDate, over: Partial<PairRecord> = {}): Promise<void> {
    goTo(h, D);
    await seed(h, '1', D, a);
    await seed(h, '2', D, b);
    await h.store.transact(async (tx) => {
      await tx.savePair({
        id: '', status: 'active', requesterId: '1', requesterPetId: a[0].id, targetId: '2', targetPetId: b[0].id,
        requestedOn: '2026-12-10', startedOn: '2026-12-11', nextBirthOn, birthsCount: 0, endedOn: null, endedBy: null, ...over,
      });
    });
  }
  const players = async (h: Harness) => {
    const both = await h.store.getPlayers(['1', '2']);
    return { one: both.get('1') as PlayerState, two: both.get('2') as PlayerState };
  };

  it('a due pair gives one sleeping Lv1 baby with a parent\'s species, to one owner, once', async () => {
    const h = harness();
    await pairedPlayers(h, [pet('1', 1, 'tiger', 'siberia')], [pet('2', 1, 'dragon', 'bang')], D);
    await getGameState(h.deps, '1');
    let { one, two } = await players(h);
    assert.equal(one.pets.length + two.pets.length, 3);
    const baby = [...one.pets, ...two.pets].find((p) => p.id !== '1-pet1' && p.id !== '2-pet1');
    assert.ok(baby);
    assert.equal(baby.status, 'frozen');
    assert.equal(baby.level, 1);
    assert.ok((baby.species === 'tiger' && baby.variant === 'siberia') || (baby.species === 'dragon' && baby.variant === 'bang'));
    const [pair] = await openPairs(h);
    assert.equal(pair.birthsCount, 1);
    assert.equal(pair.nextBirthOn, addDays(D, 30));
    await getGameState(h.deps, '2');
    await getGameState(h.deps, '1');
    ({ one, two } = await players(h));
    assert.equal(one.pets.length + two.pets.length, 3, 'running again adds nothing');
    for (const id of ['1', '2']) {
      assert.ok((await getFeed(h.deps, id)).items.some((i) => i.type === 'pet_born' && i.visibility === 'private'), `owner ${id} is told`);
    }
  });

  it('goes to the only owner with room, and nobody gets it when both collections are full', async () => {
    const h = harness();
    const full = (u: string) => [1, 2, 3, 4, 5].map((n) => pet(u, n, n === 1 ? (u === '1' ? 'tiger' : 'dragon') : 'rat', 'xam'));
    await pairedPlayers(h, full('1'), [pet('2', 1, 'dragon', 'do')], D);
    await getGameState(h.deps, '1');
    let { one, two } = await players(h);
    assert.equal(one.pets.length, 5);
    assert.equal(two.pets.length, 2, 'the owner with room gets the baby');
    const full2 = harness();
    await pairedPlayers(full2, full('1'), full('2'), D);
    await getGameState(full2.deps, '1');
    ({ one, two } = await players(full2));
    assert.equal(one.pets.length + two.pets.length, 10, 'no baby when both are full');
    const [pair] = await openPairs(full2);
    assert.equal(pair.nextBirthOn, addDays(D, 30), 'the skipped birth still moves the date');
    assert.ok((await getFeed(full2.deps, '1')).items.some((i) => i.type === 'pair_birth_skipped'));
  });

  it('catches up every missed month, one baby each', async () => {
    const h = harness();
    await pairedPlayers(h, [pet('1', 1, 'tiger', 'vang')], [pet('2', 1, 'dragon', 'do')], addDays(D, -60));
    await getGameState(h.deps, '1');
    const { one, two } = await players(h);
    assert.equal(one.pets.length + two.pets.length, 2 + 3, 'due 60 and 30 days ago and today');
    const [pair] = await openPairs(h);
    assert.equal(pair.birthsCount, 3);
    assert.equal(pair.nextBirthOn, addDays(D, 30));
  });

  it('ends the pair instead of giving a baby when one of the two pets is gone', async () => {
    const h = harness();
    await pairedPlayers(h, [pet('1', 1, 'tiger', 'vang')], [pet('2', 1, 'dragon', 'do')], D);
    await seed(h, '2', D, [pet('2', 2, 'cat', 'cam')]); // pet 2-pet1 died: it is not in the collection any more
    await getGameState(h.deps, '1');
    assert.equal((await openPairs(h)).length, 0);
    const { one, two } = await players(h);
    assert.equal(one.pets.length + two.pets.length, 2);
  });

  it('a pair not due yet gives nothing', async () => {
    const h = harness();
    await pairedPlayers(h, [pet('1', 1, 'tiger', 'vang')], [pet('2', 1, 'dragon', 'do')], addDays(D, 1));
    await getGameState(h.deps, '1');
    const { one, two } = await players(h);
    assert.equal(one.pets.length + two.pets.length, 2);
  });
});

describe('Noel service: the game keeps working when the pairing table is missing', () => {
  it('state and Zoo still answer when listing pairs fails (migration not applied yet)', async () => {
    const h = harness();
    goTo(h, D);
    await seed(h, '1', D, [pet('1', 1, 'tiger', 'vang')]);
    h.store.listOpenPairs = async () => { throw new Error('relation "game_pet_pairs" does not exist'); };
    const silence = console.error;
    console.error = () => undefined;
    try {
      const s = await getGameState(h.deps, '1');
      assert.equal(s.incomingPairRequests, 0);
      const zoo = await getZoo(h.deps, '1');
      assert.equal(zoo.residents.length, 1);
    } finally {
      console.error = silence;
    }
  });
});
