import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ActionBody, HeartbeatBody, PairBody } from '../game-schemas';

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
  it('REQ-20261203-10: freeze / unfreeze take only a pet id', () => {
    assert.equal(ActionBody.safeParse({ action: 'freeze', petId: 'p1' }).success, true);
    assert.equal(ActionBody.safeParse({ action: 'unfreeze', petId: 'p1' }).success, true);
    assert.equal(ActionBody.safeParse({ action: 'freeze' }).success, false);
    assert.equal(ActionBody.safeParse({ action: 'freeze', petId: 'p1', level: 5 }).success, false);
  });
  it('REQ-20261209-01: Noel draw takes nothing, wearing takes only a pet id (no item, odds or date from the browser)', () => {
    assert.equal(ActionBody.safeParse({ action: 'drawNoel' }).success, true);
    for (const extra of [{ item: 'sleigh' }, { odds: { sleigh: 100 } }, { date: '2026-12-25' }, { petId: 'p1' }]) {
      assert.equal(ActionBody.safeParse({ action: 'drawNoel', ...extra }).success, false, JSON.stringify(extra));
    }
    assert.equal(ActionBody.safeParse({ action: 'attachNoel', petId: 'p1' }).success, true);
    assert.equal(ActionBody.safeParse({ action: 'attachNoel' }).success, false);
    assert.equal(ActionBody.safeParse({ action: 'attachNoel', petId: 'p1', item: 'sleigh' }).success, false);
    assert.equal(ActionBody.safeParse({ action: 'dismissNoelPopup' }).success, true);
    assert.equal(ActionBody.safeParse({ action: 'dismissNoelPopup', seenOn: '2026-12-10' }).success, false);
  });
  it('REQ-20261209-01: pairing commands carry only pet ids, a numeric partner id and a numeric pair id', () => {
    assert.equal(PairBody.safeParse({ op: 'request', petId: '1-pet1', targetUserId: 2, targetPetId: '2-pet1' }).success, true);
    assert.equal(PairBody.safeParse({ op: 'accept', pairId: '12' }).success, true);
    assert.equal(PairBody.safeParse({ op: 'end', pairId: '12' }).success, true);
    const bad: unknown[] = [
      { op: 'request', petId: '1-pet1', targetUserId: 0, targetPetId: '2-pet1' },
      { op: 'request', petId: '1-pet1', targetUserId: '2', targetPetId: '2-pet1' },
      { op: 'request', petId: '1-pet1', targetUserId: 2, targetPetId: '2-pet1', requesterId: 9 },
      { op: 'request', petId: '1-pet1', targetUserId: 2, targetPetId: '2-pet1', date: '2026-12-25' },
      { op: 'accept', pairId: "1; DROP TABLE game_pet_pairs" },
      { op: 'accept', pairId: '12', startedOn: '2026-12-01' },
      { op: 'end' },
      { op: 'birth', pairId: '12' },
    ];
    for (const body of bad) assert.equal(PairBody.safeParse(body).success, false, JSON.stringify(body));
  });
});
