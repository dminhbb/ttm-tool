export type ScreenKey = 'ttm_dashboard_2' | 'epic_alerts' | 'epic_reports' | 'news_letter' | 'data_normalization' | 'ttm_calculator' | 'game_pet';

export const SCREEN_NAMES: Record<ScreenKey, string> = {
  ttm_dashboard_2: 'TTM Dashboard 2',
  epic_alerts: 'Quản trị Epic',
  epic_reports: 'Báo cáo Epic',
  news_letter: 'Bản tin',
  // 2026-11-11: counted like the others (footer counter + charts of "Thống kê truy cập").
  data_normalization: 'Chuẩn hoá dữ liệu',
  ttm_calculator: 'TTM Calculator',
  // "Góc Pet" (REQ-20261201-01): page /goc-pet in Game Center, counted like the others.
  game_pet: 'Góc Pet',
};

export const TRACKED_SCREEN_KEYS: ScreenKey[] = ['ttm_dashboard_2', 'epic_alerts', 'epic_reports', 'news_letter', 'data_normalization', 'ttm_calculator', 'game_pet'];

/**
 * How far back (Vietnam calendar days before today, T) the Visit Counter needs per-event detail: the
 * "tuần trước" comparison is T-15 → T-8 against "tuần này" T-7 → T. visit_logs keeps exactly this window;
 * the housekeeping job folds every older row into visit_log_rollups (the cumulative totals) and deletes
 * it. getDetailedVisitStats builds its longest lookback from this constant, so the two cannot drift.
 */
export const VISIT_DETAIL_WINDOW_DAYS = 15;

export interface RecentLoginUser {
  userId: number;
  username: string;
  fullName: string;
  email: string;
  lastLoginAt: string;
}

export interface FooterVisitSummary {
  totalVisits: number;
  weeklyVisits: number;
  screenVisits: number | null;
  screenKey: ScreenKey | null;
  lastLoginUsers: RecentLoginUser[];
}

export interface TrendLinePoint {
  date: string;
  label: string;
  count: number;
}

export interface ScreenVisitStat {
  screenKey: ScreenKey;
  screenName: string;
  totalVisits: number;
  weeklyVisits: number;
  prevWeeklyVisits: number;
  todayVisits: number;
}

export interface DomainUserStat {
  userId: number;
  username: string;
  fullName: string;
  email: string;
  totalVisits: number;
  weeklyVisits: number;
  todayVisits: number;
}

export interface DomainVisitStat {
  domainId: number | null;
  domainCode: string;
  domainName: string;
  totalVisits: number;
  weeklyVisits: number;
  todayVisits: number;
  users: DomainUserStat[];
}

export interface DetailedVisitStats {
  appVisits: {
    total: number;
    weekly: number;
    today: number;
  };
  trendLine: TrendLinePoint[];
  screenStats: ScreenVisitStat[];
  domainStats: DomainVisitStat[];
  recentLogins: RecentLoginUser[];
}

/**
 * Resolves a URL path (query/hash/trailing slash tolerated) to one of the tracked ScreenKeys, or
 * null if the screen isn't tracked. Shared by the client tracker and the footer API so both always
 * agree on which paths count — previously each kept its own copy.
 */
export function resolveScreenKeyFromPath(rawPath?: string | null): ScreenKey | null {
  if (!rawPath) return null;
  const pathWithoutQuery = rawPath.split('?')[0].split('#')[0].trim();
  const cleanPath = pathWithoutQuery.replace(/\/+$/, '');
  const normalized = cleanPath.startsWith('/') ? cleanPath : `/${cleanPath}`;

  if (normalized === '/ttm-dashboard-2') return 'ttm_dashboard_2';
  if (normalized === '/epic-alerts-15') return 'epic_alerts';
  if (normalized === '/reports') return 'epic_reports';
  // "Bản tin" (2026-11-06): reading — the newest article or one article; not the editor pages (new / edit).
  if (normalized === '/news-letter' || /^\/news-letter\/\d+$/.test(normalized)) return 'news_letter';
  if (normalized === '/data-normalization') return 'data_normalization';
  if (normalized === '/ttm-calculator') return 'ttm_calculator';
  if (normalized === '/goc-pet') return 'game_pet';
  return null;
}
