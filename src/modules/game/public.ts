import 'server-only';
import { getActiveHolidaySet } from '@/lib/master-data-service';
import type { WorkCalendar } from './domain/calendar';
import { addDays, vnDateOf, type IsoDate } from './domain/dates';
import type { GameStore } from './application/game-store';
import {
  getAvatars, getFeed, getGameState, getZoo, recordHeartbeat, runDevCommand, runGameAction, updateFeed,
  type DevClock, type GameDeps, type HeartbeatInput,
} from './application/game-service';
import { MemoryGameStore } from './infrastructure/memory-game-store';
import { PgGameStore } from './infrastructure/pg-game-store';
import { loadUserIdsByLogin, loadUserNames } from './infrastructure/user-names';
import { listPairs, runPairCommand } from './application/pair-service';
import type {
  AvatarView, GameAction, GameDevCommand, GameFeedCommand, GameFeedResponse, GamePairCommand, GamePairsResponse, GameStateResponse, GameZooResponse,
} from './contract';

export { GameError } from './application/game-service';

/**
 * Feature switch (REQ-20261201-01): on in local development unless GAME_PET_ENABLED=false; in a production
 * build (OCP UAT) only when GAME_PET_ENABLED=true is set explicitly. Off means every /api/game route
 * answers 404 and the UI hides itself.
 */
export function isGameEnabled(): boolean {
  const flag = process.env.GAME_PET_ENABLED;
  if (flag === 'true') return true;
  if (flag === 'false') return false;
  return process.env.NODE_ENV !== 'production';
}

/** GAME_STORE=db uses the tables of db/migrations/20261207_game_pet.sql; anything else keeps data in memory. */
function storeKind(): 'db' | 'memory' {
  return process.env.GAME_STORE === 'db' ? 'db' : 'memory';
}

interface GameGlobals {
  store?: GameStore;
  clock?: DevClock;
  calendar?: { at: number; value: WorkCalendar };
}

// Survives Next dev hot reloads, so the in-memory game does not reset on every file save.
const globals = globalThis as typeof globalThis & { __ttmGame?: GameGlobals };
const g: GameGlobals = (globals.__ttmGame ??= {});

function store(): GameStore {
  if (!g.store || g.store.kind !== storeKind()) g.store = storeKind() === 'db' ? new PgGameStore() : new MemoryGameStore();
  return g.store;
}

function devToolsOn(): boolean {
  return process.env.NODE_ENV !== 'production' && storeKind() === 'memory';
}

function clock(): DevClock {
  g.clock ??= { offsetDays: 0 };
  return g.clock;
}

/** "Today" and "now" come ONLY from the server clock (owner 2026-12-02). No API accepts a date or time from the
 * browser, so changing the PC's date, time or time zone cannot move the game forward. */
function realVnToday(): IsoDate {
  return vnDateOf(Date.now());
}

const CALENDAR_TTL_MS = 10 * 60 * 1000;
const DAY_MS = 86_400_000;

/** Read-only: TTM's holidays + make-up workdays, cached for 10 minutes. */
async function calendar(): Promise<WorkCalendar> {
  const now = Date.now();
  if (g.calendar && now - g.calendar.at < CALENDAR_TTL_MS) return g.calendar.value;
  const set = await getActiveHolidaySet();
  const value: WorkCalendar = { holidays: set.holidays, workdays: set.workdays };
  g.calendar = { at: now, value };
  return value;
}

function deps(): GameDeps {
  const dev = devToolsOn();
  return {
    store: store(),
    today: () => (dev ? addDays(realVnToday(), clock().offsetDays) : realVnToday()),
    // Dev simulator only: the time moves with the simulated days, so time-based popups can be tried before their date.
    nowMs: () => (dev ? Date.now() + clock().offsetDays * DAY_MS : Date.now()),
    calendar,
    userNames: loadUserNames,
    userIdsByLogin: loadUserIdsByLogin,
    devTools: dev,
  };
}

export function gameState(userId: number): Promise<GameStateResponse> {
  return getGameState(deps(), String(userId));
}

export function gameHeartbeat(userId: number, input: HeartbeatInput): Promise<GameStateResponse> {
  return recordHeartbeat(deps(), String(userId), input);
}

export function gameAction(userId: number, action: GameAction): Promise<GameStateResponse> {
  return runGameAction(deps(), String(userId), action);
}

export function gameAvatars(userIds: number[]): Promise<AvatarView[]> {
  return getAvatars(deps(), userIds);
}

export function gameZoo(userId: number): Promise<GameZooResponse> {
  return getZoo(deps(), String(userId));
}

export function gamePairs(userId: number): Promise<GamePairsResponse> {
  return listPairs(deps(), String(userId));
}

export function gamePairCommand(userId: number, cmd: GamePairCommand): Promise<GamePairsResponse> {
  return runPairCommand(deps(), String(userId), cmd);
}

export function gameFeed(userId: number): Promise<GameFeedResponse> {
  return getFeed(deps(), String(userId));
}

export async function gameUpdateFeed(userId: number, cmd: GameFeedCommand): Promise<void> {
  await updateFeed(deps(), String(userId), cmd);
}

export function isGameDevToolsEnabled(): boolean {
  return devToolsOn();
}

export function gameDev(userId: number, cmd: GameDevCommand): Promise<GameStateResponse> {
  return runDevCommand(deps(), clock(), realVnToday(), String(userId), cmd);
}
