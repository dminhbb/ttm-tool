import type { GameConfig } from './config';
import { addDays, type IsoDate } from './dates';
import type { Buff, BuffType } from './types';

export function activeBuff(buffs: Buff[], type: BuffType, date: IsoDate): Buff | null {
  return buffs.find((b) => b.type === type && b.grantedOn <= date && date <= b.expiresOn) ?? null;
}

/** At most one buff of each type. Getting a type you already hold refreshes its 7-day validity. */
export function grantBuff(buffs: Buff[], type: BuffType, date: IsoDate, config: GameConfig): { buffs: Buff[]; refreshed: boolean } {
  const refreshed = buffs.some((b) => b.type === type);
  const next = buffs.filter((b) => b.type !== type);
  next.push({ type, grantedOn: date, expiresOn: addDays(date, config.buffDurationDays) });
  return { buffs: next, refreshed };
}

export function consumeBuff(buffs: Buff[], type: BuffType): Buff[] {
  return buffs.filter((b) => b.type !== type);
}

/** Removes buffs whose last valid date is `date` or earlier, run when `date` closes. */
export function expireBuffs(buffs: Buff[], date: IsoDate): { buffs: Buff[]; expired: Buff[] } {
  const expired = buffs.filter((b) => b.expiresOn <= date);
  return { buffs: buffs.filter((b) => b.expiresOn > date), expired };
}
