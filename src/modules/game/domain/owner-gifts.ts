/**
 * One-off gifts from the product owner to named accounts (REQ-20261210-02, `config.ownerGifts`). A gift is given once,
 * at the first login from its `fromMs`, and its id is then kept in `PlayerState.ownerGiftsClaimed`. A gift that
 * cannot be given yet (a pet is being raised, the Noel event is closed) stays pending for a later login.
 */
import type { OwnerGift } from './config';
import type { IsoDate } from './dates';
import { giftHatch, type EngineContext } from './engine';
import { giveNoelTicket } from './noel';
import type { ActionResult, GameEvent, PlayerState } from './types';

export function claimOwnerGifts(
  state: PlayerState, gifts: readonly OwnerGift[], date: IsoDate, nowMs: number, ctx: EngineContext,
): ActionResult {
  let s = state;
  const events: GameEvent[] = [];
  for (const gift of gifts) {
    if (nowMs < gift.fromMs || (s.ownerGiftsClaimed ?? []).includes(gift.id)) continue;
    let next = structuredClone(s);
    const gained: GameEvent[] = [];
    if (gift.hatch) {
      const hatched = giftHatch(next, date, ctx, gift.hatch);
      if (!hatched.ok) continue;
      next = hatched.state;
      gained.push(...hatched.events);
    }
    if (gift.noelTicket && !giveNoelTicket(next, date, ctx, gained)) continue;
    next.ownerGiftsClaimed = [...(next.ownerGiftsClaimed ?? []), gift.id];
    s = next;
    events.push(...gained);
  }
  return { ok: true, state: s, events };
}
