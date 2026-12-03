import type { TtmAppliedKind } from '@/lib/scoring/types';

/** Pure part of the import black list (see import-black-list.ts) — no database, unit tested. */

export interface ImportedEpicTtmApplied {
  epicKey: string;
  projectKey: string;
  ttmApplied: TtmAppliedKind;
}

export interface ExistingBlackListRow {
  blackListed: boolean;
  source: 'MANUAL' | 'IMPORT';
}

export interface ImportBlackListPlan {
  add: { epicKey: string; projectKey: string }[];
  remove: string[];
}

/** Pure: what the import changes in the black list, from the Epics of the file and the rows already there (keys upper-cased). */
export function planImportBlackList(epics: readonly ImportedEpicTtmApplied[], existing: ReadonlyMap<string, ExistingBlackListRow>): ImportBlackListPlan {
  const add = new Map<string, { epicKey: string; projectKey: string }>();
  const remove = new Set<string>();
  for (const epic of epics) {
    const epicKey = epic.epicKey.trim().toUpperCase();
    const row = existing.get(epicKey);
    if (epic.ttmApplied === 'NOT_APPLICABLE') {
      if (!row?.blackListed) add.set(epicKey, { epicKey, projectKey: epic.projectKey.trim().toUpperCase() });
    } else if (row?.source === 'IMPORT') {
      remove.add(epicKey);
    }
  }
  return { add: [...add.values()], remove: [...remove] };
}

/** A re-typed Epic of the file (REQ-20261202-10) — the caller has already narrowed these to Epics
 * whose key exists in the system (a brand-new CTNB/YCPT Epic was denied at admission and never reaches
 * the black-list sync). */
export interface ImportedEpicNewType {
  epicKey: string;
  projectKey: string;
  newEpicType: 'CTNB' | 'YCPT';
}

/** Pure: the black-list ADD half of the CTNB/YCPT-retype handling — a re-typed Epic that isn't
 * black-listed yet gets an IMPORT row. (The REMOVE half is not here: it must be scoped to Epics that
 * were previously re-typed, which is a database fact the pure planner can't see — the sync function
 * resolves it. Keys upper-cased.) */
export function planImportNewEpicTypeBlackListAdd(epics: readonly ImportedEpicNewType[], existing: ReadonlyMap<string, ExistingBlackListRow>): { add: { epicKey: string; projectKey: string }[] } {
  const add = new Map<string, { epicKey: string; projectKey: string }>();
  for (const epic of epics) {
    const epicKey = epic.epicKey.trim().toUpperCase();
    const row = existing.get(epicKey);
    if (!row?.blackListed) add.set(epicKey, { epicKey, projectKey: epic.projectKey.trim().toUpperCase() });
  }
  return { add: [...add.values()] };
}
