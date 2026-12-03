import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ActionBody, HeartbeatBody } from '../game-schemas';

/** Owner 2026-12-02: the browser cannot send a date, a time or minutes; the server clock decides. */
describe('game API bodies reject client time (anti-cheat)', () => {
  it('heartbeat accepts only {visible, active}', () => {
    assert.equal(HeartbeatBody.safeParse({ visible: true, active: true }).success, true);
    for (const extra of [{ date: '2026-12-31' }, { now: Date.now() }, { minutes: 10 }, { activeSeconds: 600 }, { timezone: 'Pacific/Kiritimati' }]) {
      assert.equal(HeartbeatBody.safeParse({ visible: true, active: true, ...extra }).success, false, JSON.stringify(extra));
    }
  });

  it('actions refuse an extra date / time field', () => {
    assert.equal(ActionBody.safeParse({ action: 'drawTarot', position: 3, topic: 'love' }).success, true);
    assert.equal(ActionBody.safeParse({ action: 'drawTarot', position: 3, topic: 'love', date: '2026-12-31' }).success, false);
    assert.equal(ActionBody.safeParse({ action: 'feed', petId: 'p1', today: '2026-12-31' }).success, false);
    assert.equal(ActionBody.safeParse({ action: 'startEgg', startedOn: '2026-11-01' }).success, false);
  });
});
