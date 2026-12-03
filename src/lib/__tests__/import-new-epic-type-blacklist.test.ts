import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { planImportNewEpicTypeBlackListAdd } from '../import-black-list-plan';
import type { ExistingBlackListRow } from '../import-black-list-plan';

const row = (blackListed = false, source: 'MANUAL' | 'IMPORT' = 'MANUAL'): ExistingBlackListRow => ({ blackListed, source });

describe('planImportNewEpicTypeBlackListAdd (REQ-20261202-10)', () => {
  it('adds an IMPORT row for a re-typed Epic not yet black-listed', () => {
    const plan = planImportNewEpicTypeBlackListAdd(
      [{ epicKey: 'WM-1', projectKey: 'WM', newEpicType: 'CTNB' }],
      new Map(),
    );
    assert.deepEqual(plan.add, [{ epicKey: 'WM-1', projectKey: 'WM' }]);
  });

  it('skips a re-typed Epic that is already black-listed (whatever the source)', () => {
    const plan = planImportNewEpicTypeBlackListAdd(
      [
        { epicKey: 'WM-1', projectKey: 'WM', newEpicType: 'CTNB' },
        { epicKey: 'WM-2', projectKey: 'WM', newEpicType: 'YCPT' },
      ],
      new Map([
        ['WM-1', row(true, 'IMPORT')],
        ['WM-2', row(true, 'MANUAL')],
      ]),
    );
    assert.deepEqual(plan.add, []);
  });

  it('upper-cases keys and dedupes; project key is upper-cased', () => {
    const plan = planImportNewEpicTypeBlackListAdd(
      [
        { epicKey: 'wm-1', projectKey: 'wm', newEpicType: 'CTNB' },
        { epicKey: 'WM-1', projectKey: 'WM', newEpicType: 'YCPT' },
      ],
      new Map(),
    );
    assert.deepEqual(plan.add, [{ epicKey: 'WM-1', projectKey: 'WM' }]);
  });

  it('returns an empty add for no re-typed Epics', () => {
    assert.deepEqual(planImportNewEpicTypeBlackListAdd([], new Map()).add, []);
  });
});
