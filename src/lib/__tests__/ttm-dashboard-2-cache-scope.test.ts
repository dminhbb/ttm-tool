import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { AccessScope } from '@/lib/epic-alert-service';
import {
  dashboardScopeFingerprint,
  scopeFingerprint,
  type DashboardScope,
} from '@/lib/ttm-dashboard-2-cache-service';

const emptyScope: AccessScope = { accessRole: 'PM_SM', projectComponents: new Map(), sourceProjectKeys: [] };
const projectScope: AccessScope = { accessRole: 'PM_SM', projectComponents: new Map(), sourceProjectKeys: ['API', 'BPMCN'] };

describe('TTM Dashboard 2 — dashboard scope fingerprint (REQ-20261210-02)', () => {
  it('matches scopeFingerprint when there are no view grants — so pre-warmed entries stay cache HITs', () => {
    const dash: DashboardScope = { scope: projectScope, viewGrants: null };
    assert.equal(dashboardScopeFingerprint(dash), scopeFingerprint(projectScope));
  });

  it('changes when view grants are added to an empty real scope — the entry for a view-only viewer is distinct', () => {
    const noGrants: DashboardScope = { scope: emptyScope, viewGrants: null };
    const withGrants: DashboardScope = {
      scope: emptyScope,
      viewGrants: { createdAfter: null, epicKeys: [], projects: new Map([['API', []]]), startAfter: null },
    };
    assert.notEqual(dashboardScopeFingerprint(noGrants), dashboardScopeFingerprint(withGrants));
  });

  it('changes when the granted projects differ — cache invalidates on a grant change', () => {
    const grantsA: DashboardScope = {
      scope: emptyScope,
      viewGrants: { createdAfter: null, epicKeys: [], projects: new Map([['API', []]]), startAfter: null },
    };
    const grantsB: DashboardScope = {
      scope: emptyScope,
      viewGrants: { createdAfter: null, epicKeys: [], projects: new Map([['BPMCN', []]]), startAfter: null },
    };
    assert.notEqual(dashboardScopeFingerprint(grantsA), dashboardScopeFingerprint(grantsB));
  });

  it('changes when the granted Epic keys differ', () => {
    const a: DashboardScope = { scope: emptyScope, viewGrants: { createdAfter: null, epicKeys: ['API-100'], projects: new Map(), startAfter: null } };
    const b: DashboardScope = { scope: emptyScope, viewGrants: { createdAfter: null, epicKeys: ['API-200'], projects: new Map(), startAfter: null } };
    assert.notEqual(dashboardScopeFingerprint(a), dashboardScopeFingerprint(b));
  });

  it('changes when the grant date limits change', () => {
    const a: DashboardScope = { scope: emptyScope, viewGrants: { createdAfter: '2026-01-01', epicKeys: [], projects: new Map([['API', []]]), startAfter: null } };
    const b: DashboardScope = { scope: emptyScope, viewGrants: { createdAfter: '2026-02-01', epicKeys: [], projects: new Map([['API', []]]), startAfter: null } };
    assert.notEqual(dashboardScopeFingerprint(a), dashboardScopeFingerprint(b));
  });
});
