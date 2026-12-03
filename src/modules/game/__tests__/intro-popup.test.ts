import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getGameState, runGameAction, type GameDeps } from '../application/game-service';
import { DEFAULT_CONFIG } from '../domain/config';
import { vnDateOf } from '../domain/dates';
import { MemoryGameStore } from '../infrastructure/memory-game-store';
import { CAL } from './helpers';

/** REQ-20261202-12: launch popup from 10:43 02/12/2026 (Vietnam, server clock), shown once only. */
describe('Góc Pet launch popup', () => {
  const LAUNCH = Date.UTC(2026, 11, 2, 3, 43, 0);

  function harness(startMs: number, store = new MemoryGameStore()) {
    let now = startMs;
    const deps: GameDeps = {
      store, today: () => vnDateOf(now), nowMs: () => now, calendar: async () => CAL,
      userNames: async () => new Map(), devTools: false,
    };
    return { deps, store, set: (ms: number) => { now = ms; } };
  }

  it('the launch time is 10:43 on 02/12/2026 in Vietnam', () => {
    assert.equal(DEFAULT_CONFIG.introPopupFromMs, LAUNCH);
    assert.equal(vnDateOf(LAUNCH), '2026-12-02');
    assert.equal(new Date(LAUNCH).toISOString(), '2026-12-02T03:43:00.000Z');
  });

  it('is hidden before 10:43 and shown from 10:43 (server clock)', async () => {
    const h = harness(LAUNCH - 60_000); // 10:42 VN
    assert.equal((await getGameState(h.deps, '1')).showIntro, false);
    h.set(LAUNCH - 1);
    assert.equal((await getGameState(h.deps, '1')).showIntro, false);
    h.set(LAUNCH);
    assert.equal((await getGameState(h.deps, '1')).showIntro, true);
  });

  it('closing it once hides it for good, also on later days and after a new login', async () => {
    const h = harness(LAUNCH + 3600_000);
    assert.equal((await getGameState(h.deps, '1')).showIntro, true);
    const after = await runGameAction(h.deps, '1', { action: 'dismissIntro' });
    assert.equal(after.showIntro, false);
    h.set(LAUNCH + 5 * 86_400_000);
    assert.equal((await getGameState(h.deps, '1')).showIntro, false);
    assert.equal((await runGameAction(h.deps, '1', { action: 'dismissIntro' })).showIntro, false, 'dismissing twice is harmless');
  });

  it('is per player: one closing it does not hide it for another', async () => {
    const h = harness(LAUNCH + 60_000);
    await getGameState(h.deps, '1');
    await runGameAction(h.deps, '1', { action: 'dismissIntro' });
    assert.equal((await getGameState(h.deps, '2')).showIntro, true);
  });

  it('players saved before this feature (no introSeenOn) still get it once', async () => {
    const h = harness(LAUNCH + 60_000);
    await getGameState(h.deps, '1');
    await h.store.mutatePlayer('1', (cur) => {
      const state = { ...cur!.state };
      delete state.introSeenOn;
      return { record: { ...cur!, state }, result: null };
    });
    assert.equal((await getGameState(h.deps, '1')).showIntro, true);
  });
});
