import type { WorkCalendar } from '../domain/calendar';
import { DEFAULT_CONFIG } from '../domain/config';
import { addDays, type IsoDate } from '../domain/dates';
import { addActivity, catchUp, closeDay, createPlayer, recordLogin, type EngineContext } from '../domain/engine';
import type { ActionResult, GameEvent, Pet, PlayerState } from '../domain/types';

/** 2026-12-07 is a Monday. */
export const MON: IsoDate = '2026-12-07';

export const CAL: WorkCalendar = {
  holidays: new Set(['2026-12-16', '2026-12-17']), // Wed-Thu of week 2
  workdays: new Set(['2026-12-19']), // make-up Saturday of week 2
};

export const ctx: EngineContext = { config: DEFAULT_CONFIG, calendar: CAL };

export function unwrap(result: ActionResult): { state: PlayerState; events: GameEvent[] } {
  if (!result.ok) throw new Error(`Expected ok, got: ${result.error}`);
  return { state: result.state, events: result.events };
}

export function newPlayer(today: IsoDate = MON): PlayerState {
  return createPlayer('u1', today);
}

/** Uses the tool `minutes` on `date`, then closes that day. */
export function playDay(state: PlayerState, date: IsoDate, minutes: number, c: EngineContext = ctx): { state: PlayerState; events: GameEvent[] } {
  let s = catchUp(state, date, c).state;
  const events: GameEvent[] = [];
  if (minutes > 0) {
    const r = unwrap(addActivity(s, date, minutes * 60, c));
    s = r.state;
    events.push(...r.events);
  }
  const closed = unwrap(closeDay(s, date, c));
  events.push(...closed.events);
  return { state: closed.state, events };
}

export function loginOnly(state: PlayerState, date: IsoDate, c: EngineContext = ctx): { state: PlayerState; events: GameEvent[] } {
  const s = catchUp(state, date, c).state;
  const r = unwrap(recordLogin(s, date, c));
  const closed = unwrap(closeDay(r.state, date, c));
  return { state: closed.state, events: [...r.events, ...closed.events] };
}

/** Skips a day entirely (no login). */
export function skipDay(state: PlayerState, date: IsoDate, c: EngineContext = ctx): { state: PlayerState; events: GameEvent[] } {
  return playDay(state, date, 0, c);
}

export const day = (offset: number): IsoDate => addDays(MON, offset);

export function makePet(id: string, seq: number, over: Partial<Pet> = {}): Pet {
  return {
    id, seq, species: 'pig', variant: 'hong', name: `Bé ${id}`, level: 1, streakDays: 0, status: 'healthy',
    hasRunAway: false, away: null, foodDate: null, lastFedDate: null, hatchedOn: MON, diedOn: null, workdaysOwned: 0,
    ...over,
  };
}

export function withPets(...pets: Pet[]): PlayerState {
  const s = newPlayer();
  s.pets = pets;
  s.hatchedCount = pets.length;
  s.equippedPetId = pets[pets.length - 1]?.id ?? null;
  return s;
}
