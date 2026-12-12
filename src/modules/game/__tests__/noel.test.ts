import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DEFAULT_CONFIG, type GameConfig } from '../domain/config';
import { closeDay, type EngineContext } from '../domain/engine';
import {
  NOEL_ITEMS, attachNoelItem, drawNoel, emptyNoel, isNoelOpen, noelOf, petsLackingItem, pickNoelItem,
} from '../domain/noel';
import { createRng } from '../domain/rng';
import type { NoelItem, PlayerState } from '../domain/types';
import { MON, ctx, loginOnly, makePet, newPlayer, skipDay, unwrap, withPets } from './helpers';

function withNoel(over: Partial<GameConfig['noel']>): EngineContext {
  return { ...ctx, config: { ...DEFAULT_CONFIG, noel: { ...DEFAULT_CONFIG.noel, ...over } } };
}

/** Every draw gives `item` (null = "Chúc bạn may mắn lần sau"). */
const only = (item: NoelItem | null) => {
  const odds: Record<NoelItem, number> = { scarf: 0, hat: 0, sleigh: 0 };
  if (item) odds[item] = 100;
  return withNoel({ odds, missPct: item ? 0 : 100 });
};

/** The streak alone, without the first-login gift ticket. */
const noGift = withNoel({ welcomeTicket: false });

function withTicket(state: PlayerState, grantedOn = '2026-12-14'): PlayerState {
  const s = structuredClone(state);
  s.noel = { ...emptyNoel(), ticket: { grantedOn }, ticketsGranted: 1, welcomeGiven: true };
  return s;
}

describe('Noel: event window (owner 2026-12-09, 10/12 to 25/12/2026)', () => {
  it('is open from 10/12 to 25/12 inclusive and closed around it', () => {
    for (const d of ['2026-12-10', '2026-12-18', '2026-12-25']) assert.equal(isNoelOpen(d, DEFAULT_CONFIG), true, d);
    for (const d of ['2026-12-09', '2026-12-26']) assert.equal(isNoelOpen(d, DEFAULT_CONFIG), false, d);
  });
});

describe('Noel: draw odds 32% better luck next time, 32% hat, 32% scarf, 4% sleigh (owner 2026-12-09)', () => {
  it('odds sum to 100 and the edges of the table are exact', () => {
    assert.equal(DEFAULT_CONFIG.noel.missPct + NOEL_ITEMS.reduce((sum, i) => sum + DEFAULT_CONFIG.noel.odds[i], 0), 100);
    assert.deepEqual([DEFAULT_CONFIG.noel.missPct, DEFAULT_CONFIG.noel.odds.hat, DEFAULT_CONFIG.noel.odds.scarf, DEFAULT_CONFIG.noel.odds.sleigh], [32, 32, 32, 4]);
    const at = (roll: number) => pickNoelItem(roll, DEFAULT_CONFIG);
    assert.equal(at(0), null);
    assert.equal(at(0.3199), null);
    assert.equal(at(0.32), 'scarf');
    assert.equal(at(0.6399), 'scarf');
    assert.equal(at(0.64), 'hat');
    assert.equal(at(0.9599), 'hat');
    assert.equal(at(0.96), 'sleigh');
    assert.equal(at(0.99999), 'sleigh');
  });

  it('10,000 seeded rolls land within 1.5 points of 32 / 32 / 32 / 4', () => {
    const counts = { miss: 0, scarf: 0, hat: 0, sleigh: 0 };
    const n = 10_000;
    for (let i = 0; i < n; i += 1) counts[pickNoelItem(createRng(`noel-odds|${i}`)(), DEFAULT_CONFIG) ?? 'miss'] += 1;
    for (const [key, pct] of [['miss', 32], ['scarf', 32], ['hat', 32], ['sleigh', 4]] as const) {
      assert.ok(Math.abs((counts[key] / n) * 100 - pct) < 1.5, `${key} ${counts[key]}`);
    }
  });
});

describe('Noel: gift ticket at the first login inside the event (owner 2026-12-09)', () => {
  it('the first login from 10/12 gives 1 ticket, once', () => {
    const first = loginOnly(newPlayer(), '2026-12-10');
    assert.deepEqual(noelOf(first.state).ticket, { grantedOn: '2026-12-10' });
    assert.equal(noelOf(first.state).welcomeGiven, true);
    assert.ok(first.events.some((e) => e.type === 'noel_ticket' && !e.wasted));
    const drawn = unwrap(drawNoel({ ...first.state, pets: [makePet('p1', 1)] }, '2026-12-10', ctx));
    const again = loginOnly(drawn.state, '2026-12-10');
    assert.equal(noelOf(again.state).ticket, null, 'logging in again does not give a second gift');
    const weekend = loginOnly(again.state, '2026-12-12');
    assert.equal(noelOf(weekend.state).ticket, null, 'nor does a later day');
  });

  it('is not given before 10/12 or after 25/12, and also works when the first login is on a weekend', () => {
    assert.equal(noelOf(loginOnly(newPlayer(), '2026-12-09').state).ticket, null);
    assert.equal(noelOf(loginOnly(newPlayer('2026-12-26'), '2026-12-28').state).ticket, null);
    const saturday = loginOnly(newPlayer('2026-12-12'), '2026-12-12');
    assert.deepEqual(noelOf(saturday.state).ticket, { grantedOn: '2026-12-12' });
  });
});

describe('Noel: login streak gives a ticket every 2 working days (same rules as Tarot)', () => {
  it('2 working-day logins from 10/12 give 1 ticket; logins before 10/12 do not count', () => {
    let s = newPlayer();
    for (const d of ['2026-12-08', '2026-12-09']) s = loginOnly(s, d, noGift).state;
    assert.equal(s.noel, undefined);
    s = loginOnly(s, '2026-12-10', noGift).state;
    assert.equal(noelOf(s).streak, 1);
    assert.equal(noelOf(s).ticket, null);
    const second = loginOnly(s, '2026-12-11', noGift);
    assert.deepEqual(noelOf(second.state).ticket, { grantedOn: '2026-12-11' });
    assert.equal(noelOf(second.state).streak, 0);
  });

  it('the weekend does not break the streak, a missed working day does; holidays pause it, a make-up Saturday counts', () => {
    let s = newPlayer();
    s = loginOnly(s, '2026-12-11', noGift).state; // Friday: 1
    const monday = loginOnly(s, '2026-12-14', noGift); // Monday after the weekend: 2
    assert.deepEqual(noelOf(monday.state).ticket, { grantedOn: '2026-12-14' });
    s = { ...monday.state, noel: { ...noelOf(monday.state), ticket: null } };
    s = skipDay(s, '2026-12-15', noGift).state; // working day without login
    assert.equal(noelOf(s).streak, 0);
    s = loginOnly(s, '2026-12-18', noGift).state; // 16 and 17 are holidays: 1
    assert.equal(noelOf(s).streak, 1);
    s = loginOnly(s, '2026-12-19', noGift).state; // make-up Saturday: 2
    assert.deepEqual(noelOf(s).ticket, { grantedOn: '2026-12-19' });
  });

  it('holds at most 1 ticket: the gift plus a completed streak gives just 1, the new one is wasted', () => {
    const gift = loginOnly(newPlayer(), '2026-12-10').state;
    const second = loginOnly(gift, '2026-12-11');
    assert.ok(second.events.some((e) => e.type === 'noel_ticket' && e.wasted));
    assert.equal(noelOf(second.state).ticketsGranted, 1);
    assert.equal(noelOf(second.state).streak, 0);
  });

  it('does not count after the event ends', () => {
    let s = newPlayer();
    for (const d of ['2026-12-28', '2026-12-29', '2026-12-30']) s = loginOnly(s, d).state;
    assert.equal(noelOf(s).ticket, null);
    assert.equal(noelOf(s).streak, 0);
  });
});

describe('Noel: drawing and wearing the prize', () => {
  it('the roll is fixed by the ticket (a retry cannot reroll), the ticket is used up and the draw is counted', () => {
    const base = withTicket(withPets(makePet('p1', 1)));
    const a = unwrap(drawNoel(base, '2026-12-14', ctx));
    const b = unwrap(drawNoel(base, '2026-12-14', ctx));
    assert.deepEqual(noelOf(a.state).prize, noelOf(b.state).prize);
    assert.deepEqual(noelOf(a.state).draws, noelOf(b.state).draws);
    assert.equal(noelOf(a.state).ticket, null);
    assert.equal(noelOf(a.state).drawsMade, 1);
    assert.equal(drawNoel(a.state, '2026-12-14', ctx).ok, false);
  });

  it('"Chúc bạn may mắn lần sau" uses the ticket and gives nothing to wear', () => {
    const c = only(null);
    const r = unwrap(drawNoel(withTicket(withPets(makePet('p1', 1))), '2026-12-14', c));
    assert.equal(noelOf(r.state).ticket, null);
    assert.equal(noelOf(r.state).prize, null);
    assert.deepEqual(noelOf(r.state).draws[0], { drawnOn: '2026-12-14', item: null, outcome: 'missed', petId: null });
    assert.deepEqual(r.events, [{ type: 'noel_drawn', date: '2026-12-14', item: null, outcome: 'missed' }]);
    assert.equal(r.state.pets[0].noelItems, undefined);
  });

  it('refuses a draw without a ticket, without any pet (ticket kept) and outside the event', () => {
    assert.equal(drawNoel(withPets(makePet('p1', 1)), '2026-12-14', ctx).ok, false);
    assert.equal(drawNoel(withTicket(newPlayer()), '2026-12-14', ctx).ok, false);
    assert.equal(drawNoel(withTicket(withPets(makePet('p1', 1))), '2026-12-26', ctx).ok, false);
  });

  it('a prize pet already wears is skipped when every pet has it', () => {
    const c = only('scarf');
    const base = withTicket(withPets(makePet('p1', 1, { noelItems: ['scarf'] }), makePet('p2', 2, { noelItems: ['scarf', 'hat'] })));
    const r = unwrap(drawNoel(base, '2026-12-14', c));
    assert.equal(noelOf(r.state).prize, null);
    assert.equal(noelOf(r.state).ticket, null);
    assert.equal(noelOf(r.state).draws[0].outcome, 'skipped');
    assert.deepEqual(r.events, [{ type: 'noel_drawn', date: '2026-12-14', item: 'scarf', outcome: 'skipped' }]);
  });

  it('with several pets the owner picks one that lacks the item; a pet that has it is refused', () => {
    const c = only('hat');
    const base = withTicket(withPets(makePet('p1', 1, { noelItems: ['hat'] }), makePet('p2', 2)));
    const drawn = unwrap(drawNoel(base, '2026-12-14', c));
    assert.equal(noelOf(drawn.state).prize?.item, 'hat');
    assert.deepEqual(petsLackingItem(drawn.state, 'hat').map((p) => p.id), ['p2']);
    assert.equal(attachNoelItem(drawn.state, 'p1', '2026-12-14', c).ok, false);
    assert.equal(attachNoelItem(drawn.state, 'nope', '2026-12-14', c).ok, false);
    const worn = unwrap(attachNoelItem(drawn.state, 'p2', '2026-12-14', c));
    assert.deepEqual(worn.state.pets.find((p) => p.id === 'p2')?.noelItems, ['hat']);
    assert.equal(noelOf(worn.state).prize, null);
    assert.deepEqual(noelOf(worn.state).draws[0], { drawnOn: '2026-12-14', item: 'hat', outcome: 'attached', petId: 'p2' });
  });

  it('a second prize cannot be drawn while one is waiting for a pet', () => {
    const c = only('sleigh');
    const drawn = unwrap(drawNoel(withTicket(withPets(makePet('p1', 1))), '2026-12-14', c));
    const again = structuredClone(drawn.state);
    again.noel = { ...noelOf(again), ticket: { grantedOn: '2026-12-15' }, ticketsGranted: 2 };
    assert.ok(noelOf(again).prize, 'the first prize is still waiting');
    assert.equal(drawNoel(again, '2026-12-15', c).ok, false);
  });

  it('frozen and away pets can wear items too', () => {
    const c = only('scarf');
    const drawn = unwrap(drawNoel(withTicket(withPets(makePet('p1', 1, { status: 'frozen' }))), '2026-12-14', c));
    const worn = unwrap(attachNoelItem(drawn.state, 'p1', '2026-12-14', c));
    assert.deepEqual(worn.state.pets[0].noelItems, ['scarf']);
  });
});

describe('Noel: fixed result for a given draw number (owner 2026-12-09)', () => {
  const forced = [{ drawNumber: 2, item: 'sleigh' as const }];

  it('the 2nd draw gives the fixed item even when the roll would give something else; the 1st and 3rd roll normally', () => {
    const c = only(null); // every normal roll is "better luck next time"
    const first = unwrap(drawNoel(withTicket(withPets(makePet('p1', 1))), '2026-12-10', c, forced));
    assert.equal(noelOf(first.state).draws[0].outcome, 'missed');
    const ticket2 = { ...first.state, noel: { ...noelOf(first.state), ticket: { grantedOn: '2026-12-11' }, ticketsGranted: 2 } };
    const second = unwrap(drawNoel(ticket2, '2026-12-11', c, forced));
    assert.deepEqual(noelOf(second.state).prize, { item: 'sleigh', wonOn: '2026-12-11' });
    assert.deepEqual(second.events, [{ type: 'noel_drawn', date: '2026-12-11', item: 'sleigh', outcome: 'pending' }]);
    const worn = unwrap(attachNoelItem(second.state, 'p1', '2026-12-11', c));
    const ticket3 = { ...worn.state, noel: { ...noelOf(worn.state), ticket: { grantedOn: '2026-12-14' }, ticketsGranted: 3 } };
    const third = unwrap(drawNoel(ticket3, '2026-12-14', c, forced));
    assert.equal(noelOf(third.state).draws[0].outcome, 'missed');
    assert.equal(noelOf(third.state).drawsMade, 3);
  });

  it('a fixed item a pet already wears still follows the normal "skip" rule', () => {
    const base = withTicket(withPets(makePet('p1', 1, { noelItems: ['sleigh'] })));
    base.noel = { ...noelOf(base), drawsMade: 1 };
    const r = unwrap(drawNoel(base, '2026-12-11', ctx, forced));
    assert.equal(noelOf(r.state).draws[0].outcome, 'skipped');
    assert.equal(noelOf(r.state).draws[0].item, 'sleigh');
  });

  it('the shipped config gives login "dunglq1" the sleigh on the 2nd draw', () => {
    assert.deepEqual(DEFAULT_CONFIG.noel.forcedDraws, [{ username: 'dunglq1', drawNumber: 2, item: 'sleigh' }]);
  });
});

describe('Noel: everything vanishes when 25/12 closes', () => {
  it('keeps items on 24/12 and removes items, ticket and undecided prize at the end of 25/12', () => {
    const s = withTicket(withPets(makePet('p1', 1, { noelItems: ['hat', 'sleigh'] }), makePet('p2', 2, { noelItems: ['scarf'] })));
    s.noel = { ...(s.noel ?? emptyNoel()), prize: { item: 'scarf', wonOn: '2026-12-24' } };
    const before = unwrap(closeDay(s, '2026-12-24', ctx));
    assert.deepEqual(before.state.pets[0].noelItems, ['hat', 'sleigh']);
    assert.equal(before.events.some((e) => e.type === 'noel_expired'), false);
    const after = unwrap(closeDay(before.state, '2026-12-25', ctx));
    for (const pet of after.state.pets) assert.equal(pet.noelItems, undefined);
    assert.equal(noelOf(after.state).ticket, null);
    assert.equal(noelOf(after.state).prize, null);
    assert.ok(after.events.some((e) => e.type === 'noel_expired'));
  });

  it('an old state is cleaned on any later day too, and nothing is reported when there is nothing to remove', () => {
    const cleaned = unwrap(closeDay(withPets(makePet('p1', 1, { noelItems: ['scarf'] })), '2026-12-30', ctx));
    assert.equal(cleaned.state.pets[0].noelItems, undefined);
    const clean = unwrap(closeDay(withPets(makePet('p1', 1)), MON, ctx));
    assert.equal(clean.events.some((e) => e.type === 'noel_expired'), false);
  });
});
