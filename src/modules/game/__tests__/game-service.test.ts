import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  GameError, getAvatars, getFeed, getGameState, recordHeartbeat, runDevCommand, runGameAction, updateFeed,
  type DevClock, type GameDeps,
} from '../application/game-service';
import { addDays } from '../domain/dates';
import { MemoryGameStore } from '../infrastructure/memory-game-store';
import { CAL, MON } from './helpers';

interface Harness { deps: GameDeps; store: MemoryGameStore; clock: DevClock; advance: (ms: number) => void }

function harness(opts: { devTools?: boolean; forced?: boolean } = {}): Harness {
  const store = new MemoryGameStore();
  const clock: DevClock = { offsetDays: 0 };
  let now = Date.UTC(2026, 11, 7, 2, 0, 0);
  const deps: GameDeps = {
    store,
    today: () => addDays(MON, clock.offsetDays),
    nowMs: () => now,
    calendar: async () => CAL,
    userNames: async (ids) => new Map(ids.map((id) => [id, `User ${id}`])),
    devTools: opts.devTools ?? true,
  };
  return { deps, store, clock, advance: (ms) => { now += ms; } };
}

const beat = { visible: true, active: true };

describe('heartbeat (BR-04..BR-07)', () => {
  it('credits real elapsed time once, capped at one period, and makes the day valid once validMinutes is reached', async () => {
    const h = harness();
    let s = await recordHeartbeat(h.deps, '1', beat);
    assert.equal(s.minutesToday, 0, 'first beat earns 30 s');
    for (let i = 0; i < 19; i += 1) { h.advance(30_000); s = await recordHeartbeat(h.deps, '1', beat); }
    assert.equal(s.minutesToday, 10);
    assert.equal(s.validToday, true);
    const before = s.minutesToday;
    s = await recordHeartbeat(h.deps, '1', beat); // second tab, same instant
    assert.equal(s.minutesToday, before, 'two tabs do not double count');
  });

  it('ignores hidden or idle tabs and a sleeping laptop earns at most one period', async () => {
    const h = harness();
    await recordHeartbeat(h.deps, '1', beat);
    h.advance(30_000);
    let s = await recordHeartbeat(h.deps, '1', { visible: false, active: true });
    s = await recordHeartbeat(h.deps, '1', { visible: true, active: false });
    h.advance(8 * 3600_000);
    s = await recordHeartbeat(h.deps, '1', beat);
    assert.equal(s.minutesToday, 1, '30 s + 30 s');
  });
});

describe('egg → hatch → feed → avatar', () => {
  it('hatches in-session, posts exactly one public entry, logs the roll and becomes the avatar', async () => {
    const h = harness();
    await runDevCommand(h.deps, h.clock, MON, '1', { op: 'almostHatch' });
    const s = await runDevCommand(h.deps, h.clock, MON, '1', { op: 'minutes', minutes: 10 });
    const hatch = s.events.find((e) => e.type === 'hatch');
    assert.ok(hatch && hatch.type === 'hatch');
    assert.equal(s.pets.length, 1);
    assert.equal(s.equippedPetId, s.pets[0].id);
    assert.equal(h.store.rngLog.length, 1);

    const other = await getFeed(h.deps, '2');
    assert.equal(other.items.length, 1);
    assert.equal(other.items[0].type, 'hatch');
    assert.equal(other.items[0].actorName, 'User 1');

    const [mine, theirs] = await getAvatars(h.deps, [1, 2]);
    assert.equal(mine.kind, 'pet');
    assert.equal(theirs.kind, 'original');
  });

  it('keeps spoiled eggs private and refuses actions with a Vietnamese message', async () => {
    const h = harness();
    await runGameAction(h.deps, '1', { action: 'startEgg' });
    await assert.rejects(runGameAction(h.deps, '1', { action: 'startEgg' }), (e: unknown) => e instanceof GameError && /đang ấp/.test(e.message));
    await runDevCommand(h.deps, h.clock, MON, '1', { op: 'endDay' }); // Monday closed without the valid minutes
    const mine = await getFeed(h.deps, '1');
    assert.ok(mine.items.some((i) => i.type === 'egg_spoiled' && i.visibility === 'private'));
    const theirs = await getFeed(h.deps, '2');
    assert.equal(theirs.items.length, 0);
    const s = await getGameState(h.deps, '1');
    assert.equal(s.rottenEggs, 1);
    assert.equal(s.egg?.status, 'spoiled');
    const restarted = await runGameAction(h.deps, '1', { action: 'restartEgg' });
    assert.equal(restarted.egg?.status, 'incubating');
  });

  it('feed settings: hide a person, mute a type, unread count', async () => {
    const h = harness();
    await runDevCommand(h.deps, h.clock, MON, '1', { op: 'almostHatch' });
    await runDevCommand(h.deps, h.clock, MON, '1', { op: 'minutes', minutes: 10 });
    assert.equal((await getGameState(h.deps, '2')).unreadFeed, 1);
    await updateFeed(h.deps, '2', { op: 'markSeen' });
    assert.equal((await getGameState(h.deps, '2')).unreadFeed, 0);
    await updateFeed(h.deps, '2', { op: 'toggleUser', userId: 1 });
    assert.equal((await getFeed(h.deps, '2')).items.length, 0);
    assert.deepEqual((await getFeed(h.deps, '2')).hiddenUsers, [{ id: 1, name: 'User 1' }]);
    await updateFeed(h.deps, '2', { op: 'toggleUser', userId: 1 });
    await updateFeed(h.deps, '2', { op: 'toggleType', type: 'hatch' });
    assert.equal((await getFeed(h.deps, '2')).items.length, 0);
    await assert.rejects(updateFeed(h.deps, '2', { op: 'toggleUser', userId: 2 }), GameError);
  });

  it('markSeen only queries the feed with a date Postgres accepts (year 0000 is out of range)', async () => {
    const h = harness();
    const since: string[] = [];
    const original = h.store.listFeedFor.bind(h.store);
    h.store.listFeedFor = (viewerId, sinceDate, limit) => { since.push(sinceDate); return original(viewerId, sinceDate, limit); };
    await updateFeed(h.deps, '1', { op: 'markSeen' });
    assert.ok(since.length > 0);
    for (const d of since) assert.ok(Number(d.slice(0, 4)) >= 1, `invalid Postgres date: ${d}`);
  });
});

describe('dev simulator', () => {
  it('end of day jumps to the next working day (skipping the weekend) and is off outside dev', async () => {
    const h = harness();
    h.clock.offsetDays = 4; // Friday
    const s = await runDevCommand(h.deps, h.clock, MON, '1', { op: 'endDay' });
    assert.equal(s.today, addDays(MON, 7));
    const off = harness({ devTools: false });
    await assert.rejects(runDevCommand(off.deps, off.clock, MON, '1', { op: 'endDay' }), GameError);
  });
});
