import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getGameState, runGameAction, type GameDeps } from '../application/game-service';
import { DEFAULT_CONFIG } from '../domain/config';
import { vnDateOf } from '../domain/dates';
import { MemoryGameStore } from '../infrastructure/memory-game-store';
import { CAL } from './helpers';

/** REQ-20261209-02: Noel "what's new" popup from 06:00 10/12/2026 (Vietnam, server clock), shown once only. */
describe('Góc Pet Noel update popup', () => {
  const FROM = Date.UTC(2026, 11, 9, 23, 0, 0);
  const DAY = 86_400_000;

  function harness(startMs: number) {
    const store = new MemoryGameStore();
    let now = startMs;
    const deps: GameDeps = {
      store, today: () => vnDateOf(now), nowMs: () => now, calendar: async () => CAL,
      userNames: async () => new Map(), devTools: false,
    };
    return { deps, store, set: (ms: number) => { now = ms; } };
  }

  /** A player who already closed the launch popup of Góc Pet. */
  async function veteran(h: ReturnType<typeof harness>, userId = '1'): Promise<void> {
    await getGameState(h.deps, userId);
    await runGameAction(h.deps, userId, { action: 'dismissIntro' });
  }

  it('the start time is 06:00 on 10/12/2026 in Vietnam', () => {
    assert.equal(DEFAULT_CONFIG.noel.popupFromMs, FROM);
    assert.equal(vnDateOf(FROM), '2026-12-10');
    assert.equal(new Date(FROM + 7 * 3_600_000).toISOString(), '2026-12-10T06:00:00.000Z', '06:00 wall clock in UTC+7');
  });

  it('is hidden before 06:00 and shown from 06:00 (server clock)', async () => {
    const h = harness(FROM - 3_600_000); // 05:00 VN
    await veteran(h);
    assert.equal((await getGameState(h.deps, '1')).showNoelPopup, false);
    h.set(FROM - 1);
    assert.equal((await getGameState(h.deps, '1')).showNoelPopup, false);
    h.set(FROM);
    assert.equal((await getGameState(h.deps, '1')).showNoelPopup, true);
  });

  it('closing it once hides it for good, also on later days', async () => {
    const h = harness(FROM + 3_600_000);
    await veteran(h);
    assert.equal((await getGameState(h.deps, '1')).showNoelPopup, true);
    const after = await runGameAction(h.deps, '1', { action: 'dismissNoelPopup' });
    assert.equal(after.showNoelPopup, false);
    h.set(FROM + 3 * DAY);
    assert.equal((await getGameState(h.deps, '1')).showNoelPopup, false);
    assert.equal((await runGameAction(h.deps, '1', { action: 'dismissNoelPopup' })).showNoelPopup, false, 'closing twice is harmless');
  });

  it('is per player, and never opens on top of the launch popup', async () => {
    const h = harness(FROM + 60_000);
    await veteran(h, '1');
    await runGameAction(h.deps, '1', { action: 'dismissNoelPopup' });
    const fresh = await getGameState(h.deps, '2');
    assert.equal(fresh.showIntro, true, 'a new player sees the launch popup first');
    assert.equal(fresh.showNoelPopup, false);
    const afterIntro = await runGameAction(h.deps, '2', { action: 'dismissIntro' });
    assert.equal(afterIntro.showNoelPopup, true, 'then the Noel popup');
  });

  it('is not offered any more once the event is over', async () => {
    const h = harness(Date.UTC(2026, 11, 25, 16, 59, 0)); // 23:59 25/12 VN
    await veteran(h);
    assert.equal((await getGameState(h.deps, '1')).showNoelPopup, true);
    h.set(Date.UTC(2026, 11, 25, 17, 0, 0)); // 00:00 26/12 VN
    assert.equal((await getGameState(h.deps, '1')).showNoelPopup, false);
  });
});
