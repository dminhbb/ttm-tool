import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildFilterClause } from '../epic-alert-row-cache-query-service';
import type { AccessScope } from '../epic-alert-service';

// A scope with no narrowing → buildAccessScopeClause returns 'TRUE', so the WHERE is purely the
// toolbar filters — exactly what these tests assert against.
const OPEN_SCOPE: AccessScope = {
  accessRole: 'PM_SM',
  sourceProjectKeys: null,
  projectComponents: new Map(),
};

describe('buildFilterClause — retyped quick filter (REQ-20261202-10 follow-up)', () => {
  it('adds a newEpicType clause when retyped is true', () => {
    const { sql } = buildFilterClause(OPEN_SCOPE, { retyped: true });
    assert.ok(sql.includes(`(row_data->>'newEpicType') IS NOT NULL AND (row_data->>'newEpicType') <> ''`));
  });

  it('omits the newEpicType clause when retyped is false/undefined', () => {
    const { sql } = buildFilterClause(OPEN_SCOPE, {});
    assert.ok(!sql.includes(`row_data->>'newEpicType'`));
  });

  it('combines with other filters (AND)', () => {
    const { sql } = buildFilterClause(OPEN_SCOPE, { retyped: true, dataIssueOnly: true });
    assert.ok(sql.includes(`row_data->>'newEpicType'`));
    assert.ok(sql.includes(`has_data_anomaly = TRUE`));
  });
});
