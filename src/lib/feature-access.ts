/**
 * Ma trận phân quyền → page access (2026-10-05). Unticking "Xem" of a feature for a role now blocks
 * that role from the feature's page itself — not only its menu entry: src/proxy.ts redirects a page
 * request (and answers 403 to the page's own data API), AppShell does the same for an in-tab change
 * right after the matrix is saved. The matrix still only NARROWS access: the hardcoded role gates
 * (AppShell PAGE_ROLES, requireUser(..., roles) in each API) keep applying on top.
 *
 * Pure (no db import) so the proxy, server code and the client all share this one mapping.
 */

/** Page path → feature key of Ma trận phân quyền. `prefix` also covers sub-paths (path + '/…'). */
const PAGE_FEATURES: readonly { featureKey: string; path: string; prefix?: boolean }[] = [
  { path: '/', featureKey: 'data_source' },
  { path: '/data-review', featureKey: 'data_source', prefix: true },
  { path: '/ttm-dashboard-2', featureKey: 'ttm_dashboard_2' },
  { path: '/epic-alerts-15', featureKey: 'epic_alerts_15' },
  { path: '/data-normalization', featureKey: 'data_normalization' },
  { path: '/reports', featureKey: 'epic_reports' },
  { path: '/news-letter', featureKey: 'news_letter', prefix: true },
  { path: '/ttm-calculator', featureKey: 'ttm_calculator' },
  { path: '/goc-pet', featureKey: 'game_pet' },
  { path: '/visit-stats', featureKey: 'visit_counter' },
  { path: '/docs/product', featureKey: 'product_docs' },
  { path: '/docs/product-guide.html', featureKey: 'product_docs' },
  { path: '/admin/users', featureKey: 'users', prefix: true },
  { path: '/admin/projects', featureKey: 'projects', prefix: true },
  { path: '/admin/domains', featureKey: 'domains', prefix: true },
  { path: '/admin/status-alert-rules', featureKey: 'status_alert_rules', prefix: true },
  { path: '/admin/database', featureKey: 'database_backup', prefix: true },
  { path: '/admin/permissions', featureKey: 'permission_matrix', prefix: true },
  { path: '/admin/rule-management', featureKey: 'rule_management', prefix: true },
];

/**
 * Data APIs that serve exactly one page, so denying the page's "Xem" also denies its data. Shared
 * APIs (e.g. /api/epic-alerts-15, used by Quản trị Epic and the dashboards' drill-down
 * popups; /api/projects, /api/users…) are left to their own role checks — blocking them for one
 * screen would break the others.
 */
const API_FEATURES: readonly { featureKey: string; prefix: string }[] = [
  { prefix: '/api/ttm-dashboard-2', featureKey: 'ttm_dashboard_2' },
  { prefix: '/api/data-normalization', featureKey: 'data_normalization' },
  { prefix: '/api/ttm-calculator', featureKey: 'ttm_calculator' },
  { prefix: '/api/reports', featureKey: 'epic_reports' },
  { prefix: '/api/news-letter', featureKey: 'news_letter' },
  { prefix: '/api/rule-groups', featureKey: 'rule_management' },
  { prefix: '/api/docs/product-guide', featureKey: 'product_docs' },
  { prefix: '/api/game', featureKey: 'game_pet' },
];

/**
 * MCP tools → the matrix feature(s) whose screen shows the same data (2026-10-08). A tool is refused
 * when the caller's role has "Xem" unticked on EVERY feature listed for it — one screen still allowed
 * to show the data is enough. Like the pages, this only narrows: the tool's own role check
 * (MCP_TOOL_ROLES in mcp-server.ts) still applies first. mcp-server.ts can only register a tool
 * listed here (its `registerTool` takes a McpToolName).
 */
export const MCP_TOOL_FEATURES = {
  // Deprecated alias of get_ttm_dashboard (the old Dashboard screen was removed) — same data, same gate.
  get_dashboard_summary: { featureKeys: ['ttm_dashboard_2'], screen: 'TTM Dashboard 2' },
  // Duyệt Epic (EpicBrowserModal) is opened from both of these screens.
  // The popup "Logic cảnh báo" (menu người dùng) — its matrix key is help_alert_logic.
  // Baseline các khâu của Epic giả định (REQ-20261212-03) — cùng dữ liệu với màn TTM Calculator.
  calculate_ttm_baseline: { featureKeys: ['ttm_calculator'], screen: 'TTM Calculator' },
  get_alert_logic: { featureKeys: ['help_alert_logic'], screen: 'Logic cảnh báo' },
  get_epic_detail: {
    featureKeys: ['epic_alerts_15', 'epic_reports'],
    screen: 'Quản trị Epic / Báo cáo Epic',
  },
  get_product_doc_section: { featureKeys: ['product_docs'], screen: 'Tài liệu sản phẩm' },
  get_ttm_dashboard: { featureKeys: ['ttm_dashboard_2'], screen: 'TTM Dashboard 2' },
  get_ttm_policies: { featureKeys: ['status_alert_rules'], screen: 'Cấu hình cảnh báo' },
  list_domains: { featureKeys: ['domains'], screen: 'Quản lý Domain' },
  list_epic_alerts: { featureKeys: ['epic_alerts_15'], screen: 'Quản trị Epic' },
  // Ngày nghỉ / ngày làm bù live in the "Cấu hình ứng dụng" modal (feature general_settings).
  list_holidays: { featureKeys: ['general_settings'], screen: 'Cấu hình ứng dụng (Quản lý ngày nghỉ)' },
  list_projects: { featureKeys: ['projects'], screen: 'Quản lý Dự án' },
  list_report_filters: { featureKeys: ['epic_reports'], screen: 'Báo cáo Epic' },
  search_product_docs: { featureKeys: ['product_docs'], screen: 'Tài liệu sản phẩm' },
  // "Bản tin" (2026-11-08): only with the hashtag #bantin, never the folder "Thông báo từ hệ thống" (news-letter/mcp-rules.ts).
  get_news_letter_article: { featureKeys: ['news_letter'], screen: 'Bản tin' },
  search_news_letters: { featureKeys: ['news_letter'], screen: 'Bản tin' },
} as const satisfies Record<string, { featureKeys: readonly string[]; screen: string }>;

export type McpToolName = keyof typeof MCP_TOOL_FEATURES;

/** True when the role may view none of the screens behind `tool`. */
export function mcpToolViewDenied(tool: McpToolName, deniedFeatureKeys: ReadonlySet<string>): boolean {
  return MCP_TOOL_FEATURES[tool].featureKeys.every((featureKey) => deniedFeatureKeys.has(featureKey));
}

/** Where a denied page sends the user — the first of these the role may still view. */
const LANDING_PATHS: readonly string[] = ['/ttm-dashboard-2', '/epic-alerts-15', '/reports', '/visit-stats'];

/** Shown when the role may view none of LANDING_PATHS. Never feature-gated itself. */
export const NO_ACCESS_PATH = '/no-access';

function matches(pathname: string, path: string, prefix = false): boolean {
  return pathname === path || (prefix && pathname.startsWith(`${path}/`));
}

/** Feature key guarding a page path, or null when the page isn't tied to a matrix feature. */
export function pageFeatureKey(pathname: string): string | null {
  return PAGE_FEATURES.find((entry) => matches(pathname, entry.path, entry.prefix))?.featureKey ?? null;
}

/** Feature key guarding an API path (page-exclusive data APIs only), or null. */
export function apiFeatureKey(pathname: string): string | null {
  return API_FEATURES.find((entry) => matches(pathname, entry.prefix, true))?.featureKey ?? null;
}

/** First landing page whose "Xem" the role still has (never `exceptPath`), else NO_ACCESS_PATH. */
export function fallbackPathFor(deniedFeatureKeys: ReadonlySet<string>, exceptPath?: string): string {
  return LANDING_PATHS.find((path) => path !== exceptPath && !deniedFeatureKeys.has(pageFeatureKey(path) ?? '')) ?? NO_ACCESS_PATH;
}
