import { addDays, dayOfWeek, type IsoDate } from './dates';

/**
 * Same shape as TTM's `HolidaySet` (`src/lib/working-days.ts`, loaded by `getActiveHolidaySet()` from the
 * `holidays` and `makeup_workdays` tables), so the real calendar is passed in unchanged.
 */
export interface WorkCalendar {
  /** Holiday dates (YYYY-MM-DD). */
  holidays: ReadonlySet<string>;
  /** Weekend dates that are working days ("ngày làm bù"). Always win over weekend/holiday. */
  workdays: ReadonlySet<string>;
}

export const EMPTY_CALENDAR: WorkCalendar = { holidays: new Set(), workdays: new Set() };

/** BR-03: Monday to Friday, minus holidays, plus make-up days. */
export function isWorkday(date: IsoDate, calendar: WorkCalendar): boolean {
  if (calendar.workdays.has(date)) return true;
  const dow = dayOfWeek(date);
  if (dow === 0 || dow === 6) return false;
  return !calendar.holidays.has(date);
}

const SEARCH_LIMIT = 400;

export function previousWorkday(date: IsoDate, calendar: WorkCalendar): IsoDate | null {
  let d = addDays(date, -1);
  for (let i = 0; i < SEARCH_LIMIT; i += 1, d = addDays(d, -1)) {
    if (isWorkday(d, calendar)) return d;
  }
  return null;
}

export function nextWorkday(date: IsoDate, calendar: WorkCalendar): IsoDate | null {
  let d = addDays(date, 1);
  for (let i = 0; i < SEARCH_LIMIT; i += 1, d = addDays(d, 1)) {
    if (isWorkday(d, calendar)) return d;
  }
  return null;
}

/** BRD v0.3: holiday names are not shown, only that today is a rest day. Null on a working day. */
export function restReason(date: IsoDate, calendar: WorkCalendar): 'Cuối tuần' | 'Ngày nghỉ' | null {
  if (isWorkday(date, calendar)) return null;
  const dow = dayOfWeek(date);
  return dow === 0 || dow === 6 ? 'Cuối tuần' : 'Ngày nghỉ';
}
