import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getGameState, recordHeartbeat, type GameDeps } from '../application/game-service';
import { DEFAULT_CONFIG } from '../domain/config';
import { vnDateOf } from '../domain/dates';
import { MemoryGameStore } from '../infrastructure/memory-game-store';
import { CAL } from './helpers';

/**
 * Owner 2026-12-02: the game follows the SERVER clock. The browser only says "tab visible" and "user active";
 * the day and every credited second come from the server, so changing the PC's date / time zone cannot cheat.
 */
describe('server time only (anti-cheat)', () => {
  it('vnDateOf: Vietnam date (UTC+7) of a server timestamp, whatever the machine time zone', () => {
    assert.equal(vnDateOf(Date.UTC(2026, 11, 1, 16, 59, 59)), '2026-12-01'); // 23:59:59 VN
    assert.equal(vnDateOf(Date.UTC(2026, 11, 1, 17, 0, 0)), '2026-12-02'); // 00:00 VN next day
    assert.equal(vnDateOf(Date.UTC(2026, 11, 31, 20, 0, 0)), '2027-01-01'); // year change in VN first
  });

  function harness(startMs: number) {
    let now = startMs;
    const store = new MemoryGameStore();
    const deps: GameDeps = {
      store,
      today: () => vnDateOf(now),
      nowMs: () => now,
      calendar: async () => CAL,
      userNames: async () => new Map(),
      devTools: false,
    };
    return { deps, advance: (ms: number) => { now += ms; } };
  }

  const beat = { visible: true, active: true };

  it('spamming heartbeats without real server time passing earns nothing', async () => {
    const h = harness(Date.UTC(2026, 11, 7, 2, 0, 0)); // Mon 09:00 VN
    let s = await recordHeartbeat(h.deps, '1', beat);
    for (let i = 0; i < 500; i += 1) s = await recordHeartbeat(h.deps, '1', beat);
    assert.equal(s.minutesToday, 0, '500 beats in the same server second = 0 minutes');
    assert.equal(s.validToday, false);
  });

  it('a gap longer than one heartbeat (sleeping PC, clock jumped) earns at most 30 s', async () => {
    const h = harness(Date.UTC(2026, 11, 7, 2, 0, 0));
    await recordHeartbeat(h.deps, '1', beat);
    h.advance(6 * 3600_000);
    const s = await recordHeartbeat(h.deps, '1', beat);
    assert.equal(s.minutesToday, 1, 'first beat 30 s + 30 s for the gap = 1 minute, not 6 hours');
  });

  it('the valid minutes need the same real server time', async () => {
    const h = harness(Date.UTC(2026, 11, 7, 2, 0, 0));
    const beats = DEFAULT_CONFIG.validMinutes * 2; // 30-second beats
    let s = await recordHeartbeat(h.deps, '1', beat);
    for (let i = 0; i < beats - 2; i += 1) { h.advance(30_000); s = await recordHeartbeat(h.deps, '1', beat); }
    assert.equal(s.validToday, false, '30 seconds short is not enough');
    h.advance(30_000);
    s = await recordHeartbeat(h.deps, '1', beat);
    assert.equal(s.validToday, true);
  });

  it('the day the player sees is the server day, and it only changes when the server day changes', async () => {
    const h = harness(Date.UTC(2026, 11, 7, 16, 0, 0)); // Mon 23:00 VN
    let s = await getGameState(h.deps, '1');
    assert.equal(s.today, '2026-12-07');
    h.advance(59 * 60_000); // 23:59 VN
    s = await getGameState(h.deps, '1');
    assert.equal(s.today, '2026-12-07');
    h.advance(60_000); // 00:00 VN Tue
    s = await getGameState(h.deps, '1');
    assert.equal(s.today, '2026-12-08');
  });
});
