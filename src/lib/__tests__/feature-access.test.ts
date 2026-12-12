import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { apiFeatureKey, fallbackPathFor, MCP_TOOL_FEATURES, mcpToolViewDenied, NO_ACCESS_PATH, pageFeatureKey } from '../feature-access';
import { formatTtmFailPct, formatTtmPassPct, hasTtmVerdict, summarizeTtmCnttFromCounts } from '../ttm-cntt-qa';

describe('feature-access — Ma trận phân quyền blocks the page (2026-10-05)', () => {
  it('maps every gated page, exact or by prefix, and never confuses look-alike paths', () => {
    assert.equal(pageFeatureKey('/ttm-dashboard-2'), 'ttm_dashboard_2');
    assert.equal(pageFeatureKey('/epic-alerts-15'), 'epic_alerts_15');
    // "Góc Pet" (REQ-20261203-04): page + its Game Center API both gated by the 'game_pet' matrix feature.
    assert.equal(pageFeatureKey('/goc-pet'), 'game_pet');
    // Màn hình đã gỡ (2026-10-11): chỉ còn redirect ở next.config.ts, không còn gắn feature.
    assert.equal(pageFeatureKey('/dashboard-new'), null);
    assert.equal(pageFeatureKey('/epic-alerts'), null);
    assert.equal(pageFeatureKey('/dashboard'), null);
    assert.equal(pageFeatureKey('/epic-in-po'), null);
    assert.equal(pageFeatureKey('/data-review/42'), 'data_source');
    assert.equal(pageFeatureKey('/admin/users'), 'users');
    assert.equal(pageFeatureKey('/'), 'data_source');
    assert.equal(pageFeatureKey('/login'), null);
    assert.equal(pageFeatureKey(NO_ACCESS_PATH), null);
    assert.equal(pageFeatureKey('/epic-alerts-15/extra'), null);
  });

  it('only page-exclusive data APIs are gated', () => {
    assert.equal(apiFeatureKey('/api/ttm-dashboard-2'), 'ttm_dashboard_2');
    assert.equal(apiFeatureKey('/api/ttm-dashboard-2/rows'), 'ttm_dashboard_2');
    assert.equal(apiFeatureKey('/api/reports'), 'epic_reports');
    assert.equal(apiFeatureKey('/api/epic-alerts-15'), null); // shared by several screens
    assert.equal(apiFeatureKey('/api/projects'), null);
    // Game Center APIs are page-exclusive to /goc-pet (REQ-20261203-04).
    assert.equal(apiFeatureKey('/api/game'), 'game_pet');
    assert.equal(apiFeatureKey('/api/game/state'), 'game_pet');
    assert.equal(apiFeatureKey('/api/game/zoo'), 'game_pet');
  });

  it('falls back to the first landing page still allowed, never the denied page itself, else /no-access', () => {
    assert.equal(fallbackPathFor(new Set(), '/reports'), '/ttm-dashboard-2');
    assert.equal(fallbackPathFor(new Set(), '/ttm-dashboard-2'), '/epic-alerts-15');
    assert.equal(fallbackPathFor(new Set(['ttm_dashboard_2']), '/reports'), '/epic-alerts-15');
    const everything = new Set(['ttm_dashboard_2', 'epic_alerts_15', 'epic_reports', 'visit_counter']);
    assert.equal(fallbackPathFor(everything, '/reports'), NO_ACCESS_PATH);
  });
});

describe('feature-access — Ma trận phân quyền also gates the MCP tools (2026-10-08)', () => {
  it('a tool is refused only when "Xem" is unticked on every screen showing its data', () => {
    // REQ-20261212-03: baseline Calculator tool follows the TTM Calculator screen only.
    assert.equal(mcpToolViewDenied('calculate_ttm_baseline', new Set(['ttm_calculator'])), true);
    assert.equal(mcpToolViewDenied('calculate_ttm_baseline', new Set(['ttm_dashboard_2', 'epic_alerts_15'])), false);
    assert.equal(mcpToolViewDenied('get_ttm_dashboard', new Set(['ttm_dashboard_2'])), true);
    assert.equal(mcpToolViewDenied('get_ttm_dashboard', new Set(['epic_alerts_15'])), false);
    // get_dashboard_summary is the deprecated alias of get_ttm_dashboard — same gate.
    assert.equal(mcpToolViewDenied('get_dashboard_summary', new Set(['ttm_dashboard_2'])), true);
    assert.equal(mcpToolViewDenied('get_dashboard_summary', new Set(['epic_alerts_15'])), false);
    assert.equal(mcpToolViewDenied('list_epic_alerts', new Set(['epic_alerts_15'])), true);
    assert.equal(mcpToolViewDenied('list_epic_alerts', new Set(['ttm_dashboard_2'])), false);
    // Duyệt Epic opens from two screens — either one still viewable keeps the tool.
    const epicDetailScreens = ['epic_alerts_15', 'epic_reports'];
    for (const stillViewable of epicDetailScreens) {
      assert.equal(mcpToolViewDenied('get_epic_detail', new Set(epicDetailScreens.filter((key) => key !== stillViewable))), false, stillViewable);
    }
    assert.equal(mcpToolViewDenied('get_epic_detail', new Set(epicDetailScreens)), true);
    assert.equal(mcpToolViewDenied('search_product_docs', new Set(['product_docs'])), true);
    assert.equal(mcpToolViewDenied('get_product_doc_section', new Set()), false);
  });

  it('every tool names at least one feature', () => {
    for (const [tool, entry] of Object.entries(MCP_TOOL_FEATURES)) {
      assert.ok(entry.featureKeys.length > 0 && entry.screen, tool);
    }
    assert.equal(Object.keys(MCP_TOOL_FEATURES).length, 15);
  });
});

describe('TTM ratios with no verdict yet (2026-10-05) — "—", never 100%', () => {
  it('denominator 0 → "—" for Pass and Fail; otherwise the 1-decimal Vietnamese percentage', () => {
    const none = summarizeTtmCnttFromCounts(3, 0, 0, 5);
    assert.equal(hasTtmVerdict(none), false);
    assert.equal(formatTtmPassPct(none), '—');
    assert.equal(formatTtmFailPct(none), '—');
    const some = summarizeTtmCnttFromCounts(4, 3, 1, 6);
    assert.equal(hasTtmVerdict(some), true);
    assert.equal(formatTtmPassPct(some), '75,0%');
    assert.equal(formatTtmFailPct(some), '25,0%');
    assert.equal(formatTtmPassPct(null), '—');
  });
});
