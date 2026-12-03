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

/** Max rows (date+version groups) per page of the /change-log table (owner 2026-12-03). */
export const CHANGE_LOG_PAGE_SIZE = 20;
