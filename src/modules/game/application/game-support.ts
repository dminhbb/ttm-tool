/**
 * What every use case of the game shares: its dependencies, the error type shown to the player, the config and
 * engine context, and publishing of feed rows. Kept apart from `game-service.ts` so `pair-service.ts` can use it
 * without importing the service back.
 */
import type { WorkCalendar } from '../domain/calendar';
import { DEFAULT_CONFIG, type GameConfig, type OwnerGift } from '../domain/config';
import type { IsoDate } from '../domain/dates';
import type { EngineContext } from '../domain/engine';
import { eventToFeedDraft } from '../domain/feed';
import type { ForcedNoelDraw } from '../domain/noel';
import { displayName } from '../domain/species';
import type { GameEvent } from '../domain/types';
import type { FeedDraft, GameStore, RngLogDraft } from './game-store';

export interface GameDeps {
  store: GameStore;
  config?: GameConfig;
  today: () => IsoDate;
  nowMs: () => number;
  calendar: () => Promise<WorkCalendar>;
  /** Display names of users (from `users.full_name`). */
  userNames: (ids: number[]) => Promise<Map<number, string>>;
  /** users.id of each login (e-mail part before "@", lower case). Optional: without it no fixed Noel draw applies. */
  userIdsByLogin?: (logins: string[]) => Promise<Map<string, number>>;
  devTools: boolean;
}

export class GameError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GameError';
  }
}

export function cfg(deps: GameDeps): GameConfig {
  return deps.config ?? DEFAULT_CONFIG;
}

export async function context(deps: GameDeps): Promise<EngineContext> {
  return { config: cfg(deps), calendar: await deps.calendar() };
}

/** Owner gifts addressed to `userId` (config `ownerGifts`, REQ-20261210-02). Empty when none or unknown. */
export async function ownerGiftsFor(deps: GameDeps, userId: string): Promise<OwnerGift[]> {
  const gifts = cfg(deps).ownerGifts;
  if (gifts.length === 0 || !deps.userIdsByLogin) return [];
  const ids = await deps.userIdsByLogin([...new Set(gifts.map((g) => g.username.toLowerCase()))]);
  return gifts.filter((g) => String(ids.get(g.username.toLowerCase()) ?? '') === userId);
}

/** Fixed Noel results that apply to `userId` (config `noel.forcedDraws`, owner 2026-12-09). Empty when none or unknown. */
export async function forcedNoelDrawsFor(deps: GameDeps, userId: string): Promise<ForcedNoelDraw[]> {
  const rules = cfg(deps).noel.forcedDraws;
  if (rules.length === 0 || !deps.userIdsByLogin) return [];
  const ids = await deps.userIdsByLogin([...new Set(rules.map((r) => r.username.toLowerCase()))]);
  return rules
    .filter((r) => String(ids.get(r.username.toLowerCase()) ?? '') === userId)
    .map((r) => ({ drawNumber: r.drawNumber, item: r.item }));
}

/** Feed rows and RNG log rows produced by a player's events. */
export async function publish(deps: GameDeps, userId: string, events: GameEvent[]): Promise<void> {
  const drafts: FeedDraft[] = [];
  const rng: RngLogDraft[] = [];
  for (const e of events) {
    const d = eventToFeedDraft(e);
    if (d) drafts.push({ ...d, actorId: userId });
    if (e.type === 'hatch') {
      rng.push({
        userId, date: e.date, odds: e.odds, roll: e.roll, variantRoll: e.variantRoll,
        result: `${e.pet.species}:${e.pet.variant} (${displayName(e.pet.species, e.pet.variant)})`, clover: e.clover, forced: e.forced,
      });
    }
  }
  if (drafts.length) await deps.store.appendFeed(drafts);
  if (rng.length) await deps.store.appendRngLog(rng);
}
