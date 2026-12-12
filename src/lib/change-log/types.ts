/**
 * "Change log" / Release Notes (owner 2026-12-03, route /change-log) — shapes and limits shared by
 * the API (server) and the /change-log page (client). Kept free of any database import so the
 * browser can use it (the server-only logic lives in service.ts, which imports from here).
 */

/** One row of the /change-log table: a (date, version) pair with the change bullets of that build.
 * Two builds on the same day (e.g. 261203.1607 and 261203.1707) are two separate rows. */
export interface ChangeLogGroup {
  /** The build stamp (version.json) of the release this row groups. */
  version: string;
  /** ISO date (YYYY-MM-DD) of the group. */
  date: string;
  /** The change items of this build, newest first — each renders as one bullet. */
  details: string[];
}

/** React key of a table row: neither `date` nor `version` alone identifies a group. */
export const changeLogGroupKey = (group: ChangeLogGroup): string => `${group.date}|${group.version}`;

/** Row metadata for the merged Ngày column: the first build of each date spans the rows that share it.
 * `groups` must already be sorted so the same-date rows are adjacent (the service returns them
 * date DESC, version DESC). Callers render the Ngày cell only where `isFirstOfDate` is true. */
export interface ChangeLogDateRow {
  group: ChangeLogGroup;
  rowSpan: number;
  isFirstOfDate: boolean;
}

export function computeDateRowSpans(groups: readonly ChangeLogGroup[]): ChangeLogDateRow[] {
  const firstIndexOfDate = new Map<string, number>();
  const countOfDate = new Map<string, number>();
  groups.forEach((group, index) => {
    if (!firstIndexOfDate.has(group.date)) firstIndexOfDate.set(group.date, index);
    countOfDate.set(group.date, (countOfDate.get(group.date) ?? 0) + 1);
  });
  return groups.map((group, index) => ({
    group,
    rowSpan: countOfDate.get(group.date) ?? 1,
    isFirstOfDate: firstIndexOfDate.get(group.date) === index,
  }));
}

/** Escapes the LIKE wildcards of a user keyword so it matches literally. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

/** Escapes the RegExp metacharacters of a keyword so it matches literally. */
export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** A run of a detail split by a search keyword: the matched segments get `highlight = true` so the
 * caller wraps them in <mark> (theme-aware class ttm-modal-search-highlight). Case-insensitive. */
export interface KeywordSegment {
  text: string;
  highlight: boolean;
}

/** Splits `text` on every occurrence of `keyword` (literal, case-insensitive). Returns the text as
 * alternating plain/highlight segments; when `keyword` is empty it is one plain segment. */
export function splitByKeyword(text: string, keyword: string): KeywordSegment[] {
  if (!keyword) return [{ text, highlight: false }];
  const parts = text.split(new RegExp(`(${escapeRegExp(keyword)})`, 'gi'));
  return parts
    .filter((part) => part !== '')
    .map((part) => ({ text: part, highlight: part.toLocaleLowerCase('en-US') === keyword.toLocaleLowerCase('en-US') }));
}

/** Max rows (date+version groups) per page of the /change-log table (owner 2026-12-03). */
export const CHANGE_LOG_PAGE_SIZE = 20;
