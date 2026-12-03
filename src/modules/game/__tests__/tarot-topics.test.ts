import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DEFAULT_CONFIG } from '../domain/config';
import { drawTarot } from '../domain/engine';
import { eventToFeedDraft } from '../domain/feed';
import { TAROT_CARDS } from '../domain/tarot';
import { TAROT_READINGS, TAROT_TOPICS, TAROT_WISHES, tarotReading } from '../domain/tarot-readings';
import type { PlayerState } from '../domain/types';
import { ctx, day, loginOnly, newPlayer, unwrap } from './helpers';

/** A player holding a ticket; `seed` changes the user id so the 50/50 roll differs between players. */
function withTicket(seed: number): PlayerState {
  let s = newPlayer();
  s.userId = `u${seed}`;
  for (let i = 0; i < 3; i += 1) s = loginOnly(s, day(i)).state;
  assert.ok(s.ticket);
  return s;
}

describe('Tarot by topic (owner 2026-12-02)', () => {
  it('every card has a non-empty reading for each of the 4 topics', () => {
    assert.deepEqual(TAROT_TOPICS.map((t) => t.id), ['love', 'career', 'money', 'health']);
    for (const card of TAROT_CARDS) {
      for (const t of TAROT_TOPICS) assert.ok(tarotReading(card.id, t.id).length > 10, `${card.id}/${t.id}`);
    }
    assert.equal(Object.keys(TAROT_READINGS).length, 22);
  });

  it('readings are all different (no copy-paste between cards)', () => {
    const all = TAROT_CARDS.flatMap((c) => TAROT_TOPICS.map((t) => tarotReading(c.id, t.id)));
    assert.equal(new Set(all).size, all.length);
  });

  it('refuses an unknown topic and keeps the ticket', () => {
    const s = withTicket(1);
    const r = drawTarot(s, 0, 'lottery' as never, day(3), ctx);
    assert.equal(r.ok, false);
    assert.ok(s.ticket);
  });

  it('a draw gives either the card buff or a wish, never both', () => {
    for (let seed = 0; seed < 40; seed += 1) {
      const r = unwrap(drawTarot(withTicket(seed), 3, 'money', day(3), ctx));
      const d = r.state.draws[0];
      const card = TAROT_CARDS[d.cardId];
      if (d.reward) {
        assert.equal(d.reward, card.reward);
        assert.equal(d.wishId, null);
        assert.equal(r.state.buffs.length, 1);
      } else {
        assert.ok(d.wishId !== null && d.wishId >= 0 && d.wishId < TAROT_WISHES.length);
        assert.equal(r.state.buffs.length, 0);
      }
    }
  });

  it('about half the draws give a buff (tarotRewardPct = 50)', () => {
    assert.equal(DEFAULT_CONFIG.tarotRewardPct, 50);
    let rewards = 0;
    const n = 400;
    for (let seed = 0; seed < n; seed += 1) {
      if (unwrap(drawTarot(withTicket(seed), 0, 'love', day(3), ctx)).state.draws[0].reward) rewards += 1;
    }
    assert.ok(rewards > n * 0.4 && rewards < n * 0.6, `rewards ${rewards}/${n}`);
  });

  it('0% and 100% config give only wishes or only buffs', () => {
    const never = unwrap(drawTarot(withTicket(7), 0, 'love', day(3), { ...ctx, config: { ...DEFAULT_CONFIG, tarotRewardPct: 0 } }));
    assert.equal(never.state.draws[0].reward, null);
    const always = unwrap(drawTarot(withTicket(7), 0, 'love', day(3), { ...ctx, config: { ...DEFAULT_CONFIG, tarotRewardPct: 100 } }));
    assert.ok(always.state.draws[0].reward);
  });

  it('the outcome is fixed by the ticket: the same ticket and position always give the same result', () => {
    const a = unwrap(drawTarot(withTicket(5), 2, 'health', day(3), ctx)).state.draws[0];
    const b = unwrap(drawTarot(withTicket(5), 2, 'health', day(3), ctx)).state.draws[0];
    assert.deepEqual(a, b);
  });

  it('a tarot draw stays private in the feed', () => {
    const r = unwrap(drawTarot(withTicket(2), 1, 'career', day(3), ctx));
    const e = r.events.find((x) => x.type === 'tarot_drawn');
    assert.ok(e && e.type === 'tarot_drawn' && e.topic === 'career');
    const draft = eventToFeedDraft(e, 5);
    assert.equal(draft?.visibility, 'private');
    assert.equal(draft?.payload.topic, 'career');
  });
});
