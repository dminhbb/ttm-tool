/**
 * Christmas programme rules of one player (REQ-20261209-01, owner decisions 2026-12-09). Pure like engine.ts: it only
 * reads the state, the calendar and the date it is given. The engine calls `applyNoelLogin`, `breakNoelStreak` and
 * `expireNoel` from its login and day-close steps; the two actions below are player commands.
 *
 *  - The first login inside the event window gives 1 gift ticket; then 2 working-day logins in a row = 1 more ticket
 *    (at most 1 held, like Tarot).
 *  - A draw rolls once: 32% "Chúc bạn may mắn lần sau", 32% hat, 32% scarf, 4% sleigh. A prize is then put on a pet
 *    that does not wear it yet; when every living pet already wears it the prize is dropped (never rerolled).
 *  - Everything vanishes when the last event day closes.
 */
import { isWorkday, previousWorkday, type WorkCalendar } from './calendar';
import type { EngineContext } from './engine';
import type { GameConfig } from './config';
import type { IsoDate } from './dates';
import { createRng } from './rng';
import type { ActionResult, GameEvent, NoelItem, NoelState, Pet, PlayerState } from './types';

export const NOEL_ITEMS: readonly NoelItem[] = ['scarf', 'hat', 'sleigh'];

export const NOEL_ITEM_INFO: Record<NoelItem, { emoji: string; name: string; note: string }> = {
  scarf: { emoji: '🧣', name: 'Khăn quàng cổ Noel', note: 'Ấm cổ cho bé trong mùa đông.' },
  hat: { emoji: '🎅', name: 'Mũ Noel', note: 'Bé đội mũ ông già Noel đi dạo.' },
  sleigh: { emoji: '🛷', name: 'Xe tuần lộc', note: 'Bé ngồi xe tuần lộc. Bạn đời của bé cũng được đi ké.' },
};

const HISTORY_KEPT = 10;

export function emptyNoel(): NoelState {
  return { streak: 0, lastLoginWorkday: null, ticketsGranted: 0, ticket: null, prize: null, draws: [] };
}

/** The Christmas state of a player, an empty one for states saved before the programme. Does not change `state`. */
export function noelOf(state: Pick<PlayerState, 'noel'>): NoelState {
  return state.noel ?? emptyNoel();
}

/** True from `startOn` to `endOn`, both inclusive. */
export function isNoelOpen(date: IsoDate, config: GameConfig): boolean {
  return date >= config.noel.startOn && date <= config.noel.endOn;
}

export function wearsItem(pet: Pick<Pet, 'noelItems'>, item: NoelItem): boolean {
  return (pet.noelItems ?? []).includes(item);
}

/** Living pets (including frozen and away ones) that can still receive `item`. */
export function petsLackingItem(state: Pick<PlayerState, 'pets'>, item: NoelItem): Pet[] {
  return state.pets.filter((p) => !wearsItem(p, item));
}

/**
 * One roll of the odds table: `roll` is in [0, 1). The table is walked "miss" first, then in NOEL_ITEMS order.
 * Returns null for "Chúc bạn may mắn lần sau".
 */
export function pickNoelItem(roll: number, config: GameConfig): NoelItem | null {
  const total = config.noel.missPct + NOEL_ITEMS.reduce((sum, item) => sum + config.noel.odds[item], 0);
  let edge = config.noel.missPct;
  if (roll * total < edge) return null;
  for (const item of NOEL_ITEMS) {
    edge += config.noel.odds[item];
    if (roll * total < edge) return item;
  }
  return NOEL_ITEMS[NOEL_ITEMS.length - 1];
}

/** Streak to show today: a streak whose last login is older than the previous working day is broken. */
export function currentNoelStreak(state: Pick<PlayerState, 'noel'>, today: IsoDate, calendar: WorkCalendar): number {
  const noel = state.noel;
  if (!noel || !noel.lastLoginWorkday) return 0;
  if (noel.lastLoginWorkday === today) return noel.streak;
  return noel.lastLoginWorkday === previousWorkday(today, calendar) ? noel.streak : 0;
}

function ensureNoel(state: PlayerState): NoelState {
  state.noel ??= emptyNoel();
  return state.noel;
}

/**
 * Login step (mutates `state`, a copy owned by the caller). The first login inside the event (any day) gives the gift
 * ticket once. Then weekends and holidays pause the streak like Tarot.
 */
export function applyNoelLogin(state: PlayerState, date: IsoDate, ctx: EngineContext, events: GameEvent[]): void {
  if (!isNoelOpen(date, ctx.config)) return;
  if (ctx.config.noel.welcomeTicket && !state.noel?.welcomeGiven) {
    const gift = ensureNoel(state);
    gift.welcomeGiven = true;
    if (!gift.ticket) {
      gift.ticket = { grantedOn: date };
      gift.ticketsGranted += 1;
      events.push({ type: 'noel_ticket', date, wasted: false });
    }
  }
  if (!isWorkday(date, ctx.calendar)) return;
  const noel = ensureNoel(state);
  if (noel.lastLoginWorkday === date) return;
  const previous = previousWorkday(date, ctx.calendar);
  noel.streak = noel.lastLoginWorkday !== null && noel.lastLoginWorkday === previous ? noel.streak + 1 : 1;
  noel.lastLoginWorkday = date;
  if (noel.streak < ctx.config.noel.streakDays) return;
  noel.streak = 0;
  if (noel.ticket) {
    events.push({ type: 'noel_ticket', date, wasted: true });
    return;
  }
  noel.ticket = { grantedOn: date };
  noel.ticketsGranted += 1;
  events.push({ type: 'noel_ticket', date, wasted: false });
}

/**
 * Owner gift (REQ-20261210-02, mutates `state`): makes sure the player holds a draw ticket during the event. A player
 * who already holds one keeps it (max 1 ticket). Returns false only when the event is closed.
 */
export function giveNoelTicket(state: PlayerState, date: IsoDate, ctx: EngineContext, events: GameEvent[]): boolean {
  if (!isNoelOpen(date, ctx.config)) return false;
  const noel = ensureNoel(state);
  if (noel.ticket) return true;
  noel.ticket = { grantedOn: date };
  noel.ticketsGranted += 1;
  events.push({ type: 'noel_ticket', date, wasted: false });
  return true;
}

/** Day-close step: a working day without a login inside the window breaks the streak. */
export function breakNoelStreak(state: PlayerState, date: IsoDate, loggedIn: boolean, ctx: EngineContext): void {
  if (loggedIn || !state.noel || !isNoelOpen(date, ctx.config)) return;
  state.noel.streak = 0;
}

/**
 * Day-close step: from the day `endOn` closes (and on every later day, so an old state is cleaned too) every
 * accessory, the unused ticket and the undecided prize are removed. Returns true when something was removed.
 */
export function expireNoel(state: PlayerState, date: IsoDate, ctx: EngineContext): boolean {
  if (date < ctx.config.noel.endOn) return false;
  let removed = false;
  for (const pet of [...state.pets, ...state.memorial]) {
    if (pet.noelItems && pet.noelItems.length > 0) removed = true;
    if (pet.noelItems) delete pet.noelItems;
  }
  if (state.noel && (state.noel.ticket || state.noel.prize)) {
    removed = true;
    state.noel.ticket = null;
    state.noel.prize = null;
  }
  return removed;
}

/**
 * "What's new" popup of the Noel update (REQ-20261209-02): from `popupFromMs` of the SERVER clock until the last event
 * day, once per player. It waits while the launch popup of Góc Pet is still unread, so the two never open together.
 */
export function shouldShowNoelPopup(
  state: Pick<PlayerState, 'noelPopupSeenOn'>, nowMs: number, today: IsoDate, config: GameConfig, introShowing: boolean,
): boolean {
  return !introShowing && !state.noelPopupSeenOn && nowMs >= config.noel.popupFromMs && today <= config.noel.endOn;
}

/** Closing the popup (either button) counts: it never shows again, on any device. */
export function markNoelPopupSeen(state: PlayerState, date: IsoDate): ActionResult {
  if (state.noelPopupSeenOn) return { ok: true, state, events: [] };
  const s = structuredClone(state);
  s.noelPopupSeenOn = date;
  return { ok: true, state: s, events: [] };
}

function fail(error: string): ActionResult {
  return { ok: false, error };
}

/** Fixed result of this player's `drawNumber`-th draw (owner 2026-12-09), resolved by the service from `forcedDraws`. */
export interface ForcedNoelDraw {
  drawNumber: number;
  item: NoelItem;
}

/**
 * Uses the ticket: rolls the outcome (seeded by the ticket, so a retried request cannot reroll it). A matching
 * `forced` entry replaces the roll for that draw number.
 */
export function drawNoel(state: PlayerState, date: IsoDate, ctx: EngineContext, forced: readonly ForcedNoelDraw[] = []): ActionResult {
  if (!isNoelOpen(date, ctx.config)) return fail('Chương trình Noel chỉ diễn ra từ 10/12 đến hết 25/12.');
  const noel = noelOf(state);
  if (!noel.ticket) return fail(`Bạn chưa có lượt quay quà Noel. Vào TTM ${ctx.config.noel.streakDays} ngày làm việc liên tiếp để nhận thêm lượt.`);
  if (noel.prize) return fail('Bạn còn một món quà chưa gắn cho pet. Hãy chọn pet nhận quà trước.');
  if (state.pets.length === 0) return fail('Bạn cần có ít nhất 1 pet để nhận quà Noel. Lượt quay vẫn được giữ lại.');
  const s = structuredClone(state);
  const n = ensureNoel(s);
  const ticket = n.ticket;
  if (!ticket) return fail('Bạn chưa có lượt quay quà Noel.');
  const drawNumber = (n.drawsMade ?? 0) + 1;
  const fixed = forced.find((f) => f.drawNumber === drawNumber);
  const item = fixed ? fixed.item : pickNoelItem(createRng(`${s.userId}|noel|${ticket.grantedOn}|${n.ticketsGranted}`)(), ctx.config);
  n.ticket = null;
  n.drawsMade = drawNumber;
  const events: GameEvent[] = [];
  if (item === null) {
    n.draws.unshift({ drawnOn: date, item: null, outcome: 'missed', petId: null });
    n.draws = n.draws.slice(0, HISTORY_KEPT);
    events.push({ type: 'noel_drawn', date, item: null, outcome: 'missed' });
  } else if (petsLackingItem(s, item).length === 0) {
    n.draws.unshift({ drawnOn: date, item, outcome: 'skipped', petId: null });
    n.draws = n.draws.slice(0, HISTORY_KEPT);
    events.push({ type: 'noel_drawn', date, item, outcome: 'skipped' });
  } else {
    n.prize = { item, wonOn: date };
    events.push({ type: 'noel_drawn', date, item, outcome: 'pending' });
  }
  return { ok: true, state: s, events };
}

/** Puts the won accessory on `petId`, which must not wear it yet. Any living pet can receive it. */
export function attachNoelItem(state: PlayerState, petId: string, date: IsoDate, ctx: EngineContext): ActionResult {
  if (!isNoelOpen(date, ctx.config)) return fail('Chương trình Noel đã kết thúc.');
  const prize = noelOf(state).prize;
  if (!prize) return fail('Bạn chưa có món quà Noel nào để gắn.');
  const pet = state.pets.find((p) => p.id === petId);
  if (!pet) return fail('Không tìm thấy pet.');
  if (wearsItem(pet, prize.item)) return fail(`Bé ${pet.name} đã có ${NOEL_ITEM_INFO[prize.item].name} rồi. Hãy chọn bé khác.`);
  const s = structuredClone(state);
  const n = ensureNoel(s);
  const target = s.pets.find((p) => p.id === petId) as Pet;
  target.noelItems = [...(target.noelItems ?? []), prize.item];
  n.prize = null;
  n.draws.unshift({ drawnOn: date, item: prize.item, outcome: 'attached', petId });
  n.draws = n.draws.slice(0, HISTORY_KEPT);
  const snap = { id: target.id, name: target.name, species: target.species, variant: target.variant, level: target.level };
  return { ok: true, state: s, events: [{ type: 'noel_attached', date, item: prize.item, pet: snap }] };
}
