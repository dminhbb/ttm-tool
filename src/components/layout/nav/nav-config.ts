// Cây menu trái. Cấp 1 hiển thị đúng thứ tự khai báo ở đây; cấp 2 và 3 tự sắp A-Z (nav-model.ts).
// Thêm mục có `roles` thì thêm cả PAGE_ROLES trong AppShell.tsx.
import {
  Bandaids,
  BookOpenText,
  Broom,
  Browsers,
  Calculator,
  ChartLineUp,
  CirclesThree,
  ClockCounterClockwise,
  Database,
  Faders,
  Funnel,
  GameController,
  GearSix,
  Globe,
  ListChecks,
  Lock,
  PawPrint,
  Prohibit,
  Rss,
  ShareNetwork,
  Users,
  Warning,
} from '@phosphor-icons/react';
import type { UserRole } from '@/lib/auth-types';
import type { NavNode } from './nav-model';

// Admin config/monitoring screens: SUPERADMIN and SUPERVISOR both see everything here (SUPERVISOR is
// read-only — enforced by the API's per-method role checks, not by hiding nav items).
export const ADMIN_VIEW_ROLES: UserRole[] = ['ADMIN', 'SUPERADMIN', 'SUPERVISOR'];
export const SUPERADMIN_OR_SUPERVISOR: UserRole[] = ['SUPERADMIN', 'SUPERVISOR'];
// Data-processing screens (raw import/backup/restore/cleanup) — SUPERVISOR has no access, not even view.
export const SUPERADMIN_ONLY: UserRole[] = ['SUPERADMIN'];

/** `featureKey` of "Góc Pet". AppShell adds it to the hidden keys while the game is off (GAME_PET_ENABLED). */
export const GAME_NAV_KEY = 'game_pet';

/** Level 3: "Cấu hình module TTM". Roles stay on each entry, so grouping changes nothing about access. */
const TTM_MODULE_CONFIG: NavNode[] = [
  { id: 'alert-rules', href: '/admin/status-alert-rules', featureKey: 'status_alert_rules', icon: Warning, label: 'Cấu hình cảnh báo', roles: SUPERADMIN_OR_SUPERVISOR },
  { id: 'app-config', featureKey: 'general_settings', icon: GearSix, label: 'Cấu hình ứng dụng', modal: 'appConfig', roles: ADMIN_VIEW_ROLES },
  // "Epic ngoại lệ" (black listed Epics) — SUPERVISOR opens it read-only.
  { id: 'black-listed-epics', icon: Prohibit, label: 'Epic ngoại lệ', modal: 'blackListedEpics', roles: ADMIN_VIEW_ROLES },
  { id: 'projects', href: '/admin/projects', featureKey: 'projects', icon: ShareNetwork, label: 'Quản lý Dự án', roles: ADMIN_VIEW_ROLES },
  { id: 'rule-management', href: '/admin/rule-management', featureKey: 'rule_management', icon: ListChecks, label: 'Rule Management', roles: SUPERADMIN_ONLY },
];

export const NAVIGATION: readonly NavNode[] = [
  { id: 'pin-ttm-dashboard', href: '/ttm-dashboard-2', featureKey: 'ttm_dashboard_2', icon: Funnel, label: 'TTM Dashboard 2', pinned: true },
  { id: 'pin-epic-alerts', href: '/epic-alerts-15', featureKey: 'epic_alerts_15', icon: Browsers, label: 'Quản trị Epic', pinned: true },
  { id: 'news-letter', href: '/news-letter', featureKey: 'news_letter', icon: Rss, label: 'Bản tin' },
  {
    id: 'ttm',
    icon: CirclesThree,
    label: 'Time to Market tool',
    children: [
      { id: 'ttm-dashboard', href: '/ttm-dashboard-2', featureKey: 'ttm_dashboard_2', icon: Funnel, label: 'TTM Dashboard 2', pinned: true },
      { id: 'epic-alerts', href: '/epic-alerts-15', featureKey: 'epic_alerts_15', icon: Browsers, label: 'Quản trị Epic', pinned: true },
      { id: 'data-normalization', href: '/data-normalization', featureKey: 'data_normalization', icon: Broom, label: 'Sửa thông tin khai báo', pinned: true },
      { id: 'ttm-calculator', href: '/ttm-calculator', featureKey: 'ttm_calculator', icon: Calculator, label: 'TTM Calculator', pinned: true },
      { id: 'ttm-config', icon: Faders, label: 'Cấu hình module TTM', roles: ADMIN_VIEW_ROLES, children: TTM_MODULE_CONFIG },
      { id: 'epic-reports', href: '/reports', featureKey: 'epic_reports', icon: Bandaids, label: 'Epic Report' },
    ],
  },
  // Module PMS — framework only for now.
  {
    id: 'pms',
    icon: BookOpenText,
    label: 'Project Management',
    children: [
      { id: 'pms-projects', disabled: true, icon: ShareNetwork, label: 'Danh mục dự án' },
      { id: 'pms-config', disabled: true, icon: Faders, label: 'Cấu hình module PMS' },
    ],
  },
  // "Game Center" group — "Góc Pet" lives under it (owner 2026-12-04, back to a group so the menu
  // has room to grow game modules). GAME_NAV_KEY gates it: AppShell adds it to the hidden keys while
  // the game is off, and visibleNavigation drops the whole group when its only child is hidden.
  {
    id: 'game-center',
    icon: GameController,
    label: 'Game Center',
    children: [
      { id: 'goc-pet', href: '/goc-pet', featureKey: GAME_NAV_KEY, icon: PawPrint, label: 'Góc Pet' },
    ],
  },
  {
    id: 'system',
    icon: GearSix,
    label: 'Quản trị hệ thống',
    // No group-level `roles`: shown to every role that can reach at least one entry in it.
    children: [
      { id: 'system-admin', icon: GearSix, label: 'Quản trị hệ thống', modal: 'systemAdmin', roles: SUPERADMIN_ONLY, pinned: true },
      { id: 'permissions', href: '/admin/permissions', featureKey: 'permission_matrix', icon: Lock, label: 'Ma trận phân quyền', roles: SUPERADMIN_ONLY },
      { id: 'data-source', href: '/', featureKey: 'data_source', icon: Database, label: 'Nguồn dữ liệu', roles: SUPERADMIN_ONLY },
      { id: 'domains', href: '/admin/domains', featureKey: 'domains', icon: Globe, label: 'Quản lý Domain', roles: ADMIN_VIEW_ROLES },
      { id: 'users', href: '/admin/users', featureKey: 'users', icon: Users, label: 'Quản lý User', roles: ADMIN_VIEW_ROLES, pinned: true },
      { id: 'database', href: '/admin/database', featureKey: 'database_backup', icon: ClockCounterClockwise, label: 'Sao lưu / Phục hồi dữ liệu', roles: SUPERADMIN_ONLY },
      { id: 'visit-stats', href: '/visit-stats', featureKey: 'visit_counter', icon: ChartLineUp, label: 'Thống kê truy cập', pinned: true },
    ],
  },
];
