import { isWorkday, type WorkCalendar } from './calendar';
import type { GameConfig } from './config';
import type { IsoDate } from './dates';
import type { DayActivity } from './types';

export const EMPTY_ACTIVITY: DayActivity = { loggedIn: false, activeSeconds: 0 };

/** BR-07: active time is capped per day. */
export function addActiveSeconds(activity: DayActivity, seconds: number, config: GameConfig): DayActivity {
  const cap = config.dailyCapMinutes * 60;
  const add = Math.max(0, Math.floor(seconds));
  return { loggedIn: true, activeSeconds: Math.min(cap, activity.activeSeconds + add) };
}

export function reachedValidMinutes(activity: DayActivity, config: GameConfig): boolean {
  return activity.loggedIn && activity.activeSeconds >= config.validMinutes * 60;
}

/** A valid day is a working day with a login and at least `validMinutes` of real use. */
export function isValidDay(activity: DayActivity, date: IsoDate, calendar: WorkCalendar, config: GameConfig): boolean {
  return isWorkday(date, calendar) && reachedValidMinutes(activity, config);
}

export interface HeartbeatInput {
  /** Milliseconds since the last credited heartbeat of this user (across all tabs). */
  elapsedMs: number;
  /** Milliseconds since the last mouse / key / scroll interaction. */
  msSinceInteraction: number;
  tabVisible: boolean;
}

/** BR-05 / BR-06: seconds to credit for one heartbeat. Counts only a visible tab with an interaction in
 * the last `activityWindowSeconds`, and never more than one heartbeat period of real time, so several
 * tabs (which share the "last credited" timestamp) cannot count the same minute twice. */
export function heartbeatCredit(input: HeartbeatInput, config: GameConfig): number {
  if (!input.tabVisible) return 0;
  if (input.msSinceInteraction > config.activityWindowSeconds * 1000) return 0;
  if (input.elapsedMs <= 0) return 0;
  return Math.floor(Math.min(input.elapsedMs, config.heartbeatSeconds * 1000) / 1000);
}
