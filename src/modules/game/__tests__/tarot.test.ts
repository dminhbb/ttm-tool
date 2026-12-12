import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { activeBuff, grantBuff } from '../domain/buffs';
import { DEFAULT_CONFIG } from '../domain/config';
import { addDays } from '../domain/dates';
import { catchUp, currentLoginStreak, drawTarot } from '../domain/engine';
import { TAROT_CARDS } from '../domain/tarot';
import { CAL, MON, ctx, day, loginOnly, newPlayer, skipDay, unwrap } from './helpers';

describe('Tarot login streak (TR-01..TR-04)', () => {
  it('AC-17: three consecutive working-day logins give one ticket and reset the streak', () => {
    let s = newPlayer();
    s = loginOnly(s, day(0)).state;
    s = loginOnly(s, day(1)).state;
    assert.equal(s.ticket, null);
    const r = loginOnly(s, day(2));
    assert.ok(r.state.ticket);
    assert.equal(r.state.loginStreak, 0);
    assert.ok(r.events.some((e) => e.type === 'tarot_ticket' && !e.wasted));
    assert.equal(r.state.ticket?.deckOrder.length, 22);
  });

  it('needs only a login, not validMinutes', () => {
    let s = newPlayer();
    for (let i = 0; i < 3; i += 1) s = loginOnly(s, day(i)).state;
    assert.ok(s.ticket);
  });

  it('weekends do not break the streak (AC-12)', () => {
    let s = newPlayer(day(3));
    s = loginOnly(s, day(3)).state; // Thu
    s = loginOnly(s, day(4)).state; // Fri
    s = catchUp(s, day(7), ctx).state; // weekend closed
    s = loginOnly(s, day(7)).state; // Mon
    assert.ok(s.ticket);
  });

  it('holidays do not break the streak and make-up days count', () => {
    let s = newPlayer('2026-12-15');
    s = loginOnly(s, '2026-12-15').state; // Tue, then Wed-Thu holiday
    s = loginOnly(s, '2026-12-18').state; // Fri
    s = loginOnly(s, '2026-12-19').state; // make-up Saturday
    assert.ok(s.ticket);
  });

  it('a missed working day resets the streak', () => {
    let s = newPlayer();
    s = loginOnly(s, day(0)).state;
    s = loginOnly(s, day(1)).state;
    s = skipDay(s, day(2)).state;
    assert.equal(currentLoginStreak(s, day(3), CAL), 0);
    s = loginOnly(s, day(3)).state;
    assert.equal(s.ticket, null);
    assert.equal(s.loginStreak, 1);
  });

  it('AC-18: holding a ticket, another streak does not add a second one', () => {
    let s = newPlayer();
    for (let i = 0; i < 3; i += 1) s = loginOnly(s, day(i)).state;
    const first = s.ticket;
    let wasted = false;
    for (let i = 3; i < 8; i += 1) {
      const r = loginOnly(s, day(i));
      s = r.state;
      if (r.events.some((e) => e.type === 'tarot_ticket' && e.wasted)) wasted = true;
    }
    assert.deepEqual(s.ticket, first);
    assert.equal(wasted, true);
  });
});

describe('drawing a card (TR-05..TR-09)', () => {
  it('AC-01: the picked card is the one at that face-down position; the ticket is used up', () => {
    let s = newPlayer();
    for (let i = 0; i < 3; i += 1) s = loginOnly(s, day(i)).state;
    const order = s.ticket?.deckOrder ?? [];
    const r = unwrap(drawTarot(s, 5, 'career', day(3), ctx));
    const card = TAROT_CARDS[order[5]];
    const d = r.state.draws[0];
    assert.equal(d.cardId, card.id);
    assert.equal(d.topic, 'career');
    assert.equal(r.state.ticket, null);
    if (d.reward) assert.ok(activeBuff(r.state.buffs, card.reward, day(3)));
    else assert.equal(r.state.buffs.length, 0);
    assert.equal(r.state.collection[card.id], day(3));
    const again = drawTarot(r.state, 1, 'career', day(3), ctx);
    assert.equal(again.ok, false);
  });

  it('the deck order is fixed when the ticket is granted (reload shows the same layout)', () => {
    let a = newPlayer();
    let b = newPlayer();
    for (let i = 0; i < 3; i += 1) {
      a = loginOnly(a, day(i)).state;
      b = loginOnly(b, day(i)).state;
    }
    assert.deepEqual(a.ticket?.deckOrder, b.ticket?.deckOrder);
  });

  it('rejects an invalid position', () => {
    let s = newPlayer();
    for (let i = 0; i < 3; i += 1) s = loginOnly(s, day(i)).state;
    assert.equal(drawTarot(s, 22, 'love', day(3), ctx).ok, false);
    assert.equal(drawTarot(s, -1, 'love', day(3), ctx).ok, false);
  });

  it('has 22 cards split over the three rewards', () => {
    assert.equal(TAROT_CARDS.length, 22);
    const count = (t: string) => TAROT_CARDS.filter((c) => c.reward === t).length;
    assert.equal(count('meat') + count('shield') + count('clover'), 22);
    assert.equal(count('meat'), 8);
  });
});

describe('buffs', () => {
  it('AC-21: a buff granted on D works until D+7 and is gone on D+8', () => {
    let s = newPlayer();
    s.buffs = grantBuff([], 'shield', MON, DEFAULT_CONFIG).buffs;
    assert.ok(activeBuff(s.buffs, 'shield', addDays(MON, 7)));
    s = catchUp(s, addDays(MON, 8), ctx).state;
    assert.equal(activeBuff(s.buffs, 'shield', addDays(MON, 8)), null);
    assert.equal(s.buffs.length, 0);
  });

  it('keeps at most one of each type; a duplicate refreshes the expiry', () => {
    const first = grantBuff([], 'meat', MON, DEFAULT_CONFIG).buffs;
    const again = grantBuff(first, 'meat', addDays(MON, 3), DEFAULT_CONFIG);
    assert.equal(again.buffs.length, 1);
    assert.equal(again.refreshed, true);
    assert.equal(again.buffs[0].expiresOn, addDays(MON, 10));
  });
});
