/** Calendar dates as ISO strings 'YYYY-MM-DD'. Arithmetic is done in UTC so it never depends on the
 * machine's time zone. Nothing here reads the system clock: "today" always comes from the caller. */
export type IsoDate = string;

const DAY_MS = 86_400_000;
const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(value: string): boolean {
  return ISO_RE.test(value) && fromUtcMs(toUtcMs(value)) === value;
}

export function toUtcMs(date: IsoDate): number {
  const [y, m, d] = date.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export function fromUtcMs(ms: number): IsoDate {
  return new Date(ms).toISOString().slice(0, 10);
}

/** Vietnam is UTC+7 all year (no daylight saving). */
const VN_OFFSET_MS = 7 * 3_600_000;

/**
 * The game's "today": the Vietnam calendar date of a SERVER timestamp (epoch ms). It never depends on the
 * machine's time zone, and the browser's clock or time zone never reaches it (owner 2026-12-02: theo giờ server).
 */
export function vnDateOf(epochMs: number): IsoDate {
  return fromUtcMs(epochMs + VN_OFFSET_MS);
}

export function addDays(date: IsoDate, days: number): IsoDate {
  return fromUtcMs(toUtcMs(date) + days * DAY_MS);
}

/** 0 = Sunday ... 6 = Saturday. */
export function dayOfWeek(date: IsoDate): number {
  return new Date(toUtcMs(date)).getUTCDay();
}

export function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.round((toUtcMs(to) - toUtcMs(from)) / DAY_MS);
}

/** Every date from `from` to `to`, both inclusive. Empty when from > to. */
export function eachDate(from: IsoDate, to: IsoDate): IsoDate[] {
  const out: IsoDate[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

const WEEKDAY_VI = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

export function weekdayVi(date: IsoDate): string {
  return WEEKDAY_VI[dayOfWeek(date)];
}

/** "01/12/2026" */
export function formatDateVi(date: IsoDate): string {
  const [y, m, d] = date.split('-');
  return `${d}/${m}/${y}`;
}

/** "Thứ Ba, 01/12/2026" */
export function formatLongVi(date: IsoDate): string {
  return `${weekdayVi(date)}, ${formatDateVi(date)}`;
}
