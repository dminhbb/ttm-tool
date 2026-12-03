import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  GameError, getGameState, getZoo, runDevCommand, runGameAction, type DevClock, type GameDeps,
} from '../application/game-service';
import { addDays } from '../domain/dates';
import { MemoryGameStore } from '../infrastructure/memory-game-store';
import { CAL, MON } from './helpers';

function harness() {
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

describe('Tarot through the service (đợt 2)', () => {
  it('three working-day logins give a ticket, the state never leaks the deck order, drawing uses it up', async () => {
    const h = harness();
    let s = await getGameState(h.deps, '1');
    assert.equal(s.tarot.streak, 1);
    assert.equal(s.tarot.ticket, null);
    await runDevCommand(h.deps, h.clock, MON, '1', { op: 'endDay' });
    s = await runDevCommand(h.deps, h.clock, MON, '1', { op: 'endDay' });
    assert.ok(s.events.some((e) => e.type === 'tarot_ticket'), 'the owner gets a ticket toast');
    assert.ok(s.tarot.ticket);
    assert.equal(s.tarot.ticket?.cards, 22);
    assert.equal(JSON.stringify(s).includes('deckOrder'), false, 'deck order stays on the server');
    s = await runGameAction(h.deps, '1', { action: 'drawTarot', position: 4, topic: 'love' });
    assert.equal(s.tarot.ticket, null);
    assert.equal(s.tarot.draws[0].topic, 'love');
    assert.equal(Object.keys(s.tarot.collection).length, 1);
    await assert.rejects(runGameAction(h.deps, '1', { action: 'drawTarot', position: 1, topic: 'love' }), GameError);
  });

  it('the tarot draw is private: colleagues never see it in their feed', async () => {
    const h = harness();
    await runDevCommand(h.deps, h.clock, MON, '1', { op: 'tarotTicket' });
    await runGameAction(h.deps, '1', { action: 'drawTarot', position: 0, topic: 'career' });
    const other = await h.store.listFeedFor('2', '0000-01-01', 50);
    assert.equal(other.some((f) => f.type === 'tarot_drawn'), false);
    const mine = await h.store.listFeedFor('1', '0000-01-01', 50);
    assert.equal(mine.some((f) => f.type === 'tarot_drawn'), true);
  });

  it('useMeat refuses without a 🍖 buff', async () => {
    const h = harness();
    await getGameState(h.deps, '1');
    await assert.rejects(runGameAction(h.deps, '1', { action: 'useMeat', petId: 'x' }), /Lộc ăn/);
  });
});

describe('Sở thú (đợt 2)', () => {
  it('lists pets at home of every player with owner names; "Bạn" for the viewer; no away pets', async () => {
    const h = harness();
    for (const id of ['1', '2']) {
      await runDevCommand(h.deps, h.clock, MON, id, { op: 'almostHatch' });
      await runDevCommand(h.deps, h.clock, MON, id, { op: 'minutes', minutes: 10 });
    }
    const zoo = await getZoo(h.deps, '1');
    assert.equal(zoo.residents.length, 2);
    const mine = zoo.residents.find((r) => r.mine);
    assert.equal(mine?.ownerName, 'Bạn');
    assert.equal(zoo.residents.find((r) => !r.mine)?.ownerName, 'User 2');
    assert.ok(zoo.residents.every((r) => r.level >= 1));
  });

  it('is empty when nobody has a pet yet', async () => {
    const h = harness();
    await getGameState(h.deps, '1');
    assert.deepEqual((await getZoo(h.deps, '1')).residents, []);
  });
});
