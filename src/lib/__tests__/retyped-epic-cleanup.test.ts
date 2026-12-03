import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { descendantIssueKeysOfScope, type EpicDeletionScopeItem } from '../epic-deletion-service';

const item = (issueKey: string, issueType: string, epicKey = 'ABC-123'): EpicDeletionScopeItem => ({ epicKey, issueKey, issueType });

describe('descendantIssueKeysOfScope (REQ-20261202-10 follow-up)', () => {
  it('keeps only Stories/Subtasks, dropping the re-typed Epic itself', () => {
    const scope = [
      item('ABC-123', 'EPIC'),      // the re-typed Epic — must stay, not deleted
      item('ABC-456', 'STORY'),     // Story of the Epic
      item('ABC-789', 'SUB-TASK'),  // Subtask of the Story
    ];
    assert.deepEqual(descendantIssueKeysOfScope(scope), ['ABC-456', 'ABC-789']);
  });

  it('treats CTNB/YCPT Epic rows (level 1) as the Epic itself and keeps them', () => {
    // new_epic_type keeps issues.issue_type = 'EPIC' / 'CTNB', so a re-typed Epic is still level 1.
    const scope = [
      item('ABC-123', 'CTNB'),      // re-typed Epic (hierarchy level 1) — kept
      item('ABC-456', 'TASK'),      // level-2 descendant — deleted
      item('ABC-789', 'BUG'),       // level-3 descendant — deleted
    ];
    assert.deepEqual(descendantIssueKeysOfScope(scope), ['ABC-456', 'ABC-789']);
  });

  it('returns an empty array when the scope holds only the Epic(s)', () => {
    assert.deepEqual(descendantIssueKeysOfScope([item('ABC-123', 'EPIC')]), []);
  });

  it('returns an empty array for an empty scope', () => {
    assert.deepEqual(descendantIssueKeysOfScope([]), []);
  });
});
