'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { USER_ROLES, type UserRole } from '@/lib/auth-types';
import { PAGE_HEADERS } from '@/lib/app-screens';
import { PERMISSION_MATRIX_CHANGED_EVENT } from '@/lib/permission-matrix-types';
import { EpicHeaderWidgetsProvider, useEpicHeaderWidgets, type EpicHeaderWidgetItem } from '@/lib/epic-header-widgets-context';
import {
  Bandaids,
  Calculator,
  Rss,
  Broom,
  Browsers,
  CalendarStar,
  CaretDoubleLeft,
  CaretDoubleRight,
  CaretRight,
  ChartLineUp,
  ClockCounterClockwise,
  Database,
  Faders,
  Funnel,
  GameController,
  GearSix,
  Globe,
  List,
  ListChecks,
  ListStar,
  Lock,
  PawPrint,
  Prohibit,
  ShareNetwork,
  Users,
  Warning,
  X,
} from '@phosphor-icons/react';
import type { Icon } from '@phosphor-icons/react';
import { cn } from '@/lib/utils';
import Image from 'next/image';
import { NEWS_LETTER_CHANGED_EVENT, NEWS_LETTER_READ_EVENT } from '@/lib/news-letter/types';
import { useMenuDotRefresh } from '@/lib/use-menu-dot-refresh';
import { trackFeatureUsage } from '@/lib/usage-tracking';
import { enqueueCacheFloatMessage } from '@/lib/bottom-right-slot';
import { CACHE_TAB_HREF, cacheStaleToastText, installCacheStaleWatcher } from '@/lib/cache-rebuild-status-client';
import { useCacheRebuildPending } from '@/lib/use-cache-rebuild-pending';
import { Tooltip } from '@/components/ui/Tooltip';
import { UserMenu } from '@/components/layout/UserMenu';
import { ChangePasswordModal } from '@/components/layout/ChangePasswordModal';
import { AppConfigModal } from '@/components/settings/AppConfigModal';
import { SystemAdminModal } from '@/components/settings/SystemAdminModal';
import { BlackListedEpicsModal } from '@/components/settings/BlackListedEpicsModal';
import { AdPopupDisplay } from '@/components/layout/AdPopupDisplay';
import { ViewAsBadge } from '@/components/layout/ViewAsFlow';
import { extractUsername } from '@/lib/username';
import { DailyCacheWarmer } from '@/components/layout/DailyCacheWarmer';
import { AssignedEpicsNotice } from '@/components/layout/AssignedEpicsNotice';
import { FloatMessageDisplay } from '@/components/layout/FloatMessage';
import { SystemStatusFooter } from '@/components/layout/SystemStatusFooter';
import { PENDING_USER_TICKETS_CHANGED_EVENT } from '@/lib/admin-pending-events';
import { DialogHost } from '@/components/ui/dialogs';
import { showToast, ToastProvider } from '@/components/ui/Toast';
import { TruncationTooltip } from '@/components/ui/TruncationTooltip';
import { fallbackPathFor, pageFeatureKey } from '@/lib/feature-access';
import { NEWS_LETTER_PATH, SUSPENDED_PATH, SYSTEM_SUSPENSION_CHANGED_EVENT } from '@/lib/system-suspension';
import { resolveScreenKeyFromPathname, trackScreenVisit } from '@/lib/visit-counter-client';
import { EpicQuickSearch } from '@/components/epic-search/EpicQuickSearch';
import { GameProvider, useGame } from '@/components/game/GameProvider';
import { PetHeaderWidget } from '@/components/game/PetHeaderWidget';
import { GameIntroPopup } from '@/components/game/GameIntroPopup';
import { PetWalk } from '@/components/game/PetWalk';

/** Sidebar key of "Góc Pet": removed from the menu while the game is off. */
const GAME_NAV_KEY = 'game_pet';

type NavigationModal = 'appConfig' | 'blackListedEpics' | 'systemAdmin';

interface NavigationItem {
  disabled?: boolean;
  /** `permission_features.feature_key` this entry belongs to. Unticking "Xem" for a role in
   * Ma trận phân quyền hides the entry for that role — on top of `roles`, never instead of it. */
  featureKey?: string;
  href?: string;
  icon: Icon;
  label: string;
  /** Pinned submenu item — shown at the top of its submenu (before the A-Z-sorted rest) and given a
   * darker background than a normal item (owner 2026-12-02, follow-up 2026-12-03: `*` removed). */
  pinned?: boolean;
  /** Set on entries that open a popup (rendered once by AppShell) instead of navigating. */
  modal?: NavigationModal;
  onClick?: () => void;
  /** Level-3 submenu (e.g. "Cấu hình module TTM"). When present the entry renders a caret and a
   * hover flyout to its right; `roles`/`featureKey` of a visible child still gate this entry, and
   * an entry whose children all disappear is dropped (see visibleNavigationFor). */
  children?: NavigationItem[];
  /** Omitted = every authenticated role. Matches the permission matrix (see AGENTS.md-adjacent docs). */
  roles?: UserRole[];
}

/** A sidebar entry that opens a popup submenu instead of navigating. `roles` gates the whole
 * group; each child keeps its own `roles` on top of that, and a group left with no visible
 * child is dropped (see visibleNavigationFor). */
interface NavigationGroup {
  icon: Icon;
  items: NavigationItem[];
  label: string;
  roles?: UserRole[];
}

type NavigationEntry = NavigationItem | NavigationGroup;

function hasChildren(item: NavigationItem): boolean {
  return Array.isArray(item.children) && item.children.length > 0;
}

interface NavigationSection {
  items: NavigationEntry[];
  label: string;
}

function isNavigationGroup(entry: NavigationEntry): entry is NavigationGroup {
  return 'items' in entry;
}

interface SidebarContentProps {
  expanded: boolean;
  /** "Tạm dừng hệ thống" with the "Bản tin" exception, for a user below SUPERADMIN: only "Bản tin" (+ the avatar menu). */
  newsLetterOnly?: boolean;
  onNavigate?: () => void;
  onOpenModal: (modal: NavigationModal) => void;
  onToggle?: () => void;
  /** Permission-matrix features whose "Xem" is unticked for the current role. */
  hiddenFeatureKeys: ReadonlySet<string>;
  /** Pending password-reset + inactive-registration tickets — drives the red dot on "Quản lý User". */
  pendingUserTicketsCount: number;
  /** The caches were built with an older configuration — red dot on "Nguồn dữ liệu" (SUPERADMIN, 2026-10-26). */
  cacheRebuildPending: boolean;
  role: UserRole | null;
}

/** Why a menu item carries the red dot (screen-reader text), or null. */
function navItemAlert(href: string | undefined, pendingUserTicketsCount: number, cacheRebuildPending: boolean): string | null {
  if (href === '/admin/users' && pendingUserTicketsCount > 0) return 'có ticket đang chờ xử lý';
  if (href === '/' && cacheRebuildPending) return 'cần tạo lại cache';
  return null;
}

/** "Bản tin" has a published article the viewer hasn't opened yet — red dot on its menu entry (owner 2026-11-06). */
const NEWS_LETTER_DOT_EVENTS = [NEWS_LETTER_READ_EVENT, NEWS_LETTER_CHANGED_EVENT] as const;
const USER_TICKETS_DOT_EVENTS = [PENDING_USER_TICKETS_CHANGED_EVENT] as const;
const NewsLetterUnreadContext = React.createContext(false);

/** Red dot of a top-level menu entry: the shared alerts, plus "Bản tin" unread. */
function topLevelNavAlert(href: string | undefined, pendingUserTicketsCount: number, cacheRebuildPending: boolean, newsLetterUnread: boolean): string | null {
  if (href === '/news-letter' && newsLetterUnread) return 'có bài viết mới chưa đọc';
  return navItemAlert(href, pendingUserTicketsCount, cacheRebuildPending);
}

/** The menu entry of a screen with sub-pages ("Bản tin" articles) stays highlighted on them. */
function isNavItemActive(href: string | undefined, pathname: string): boolean {
  if (!href) return false;
  return pathname === href || (href === '/news-letter' && pathname.startsWith('/news-letter/'));
}

/** Where a menu item links — "Nguồn dữ liệu" opens its "Theo dõi cache dữ liệu" tab while a rebuild is pending. */
function navItemHref(href: string, cacheRebuildPending: boolean): string {
  return href === '/' && cacheRebuildPending ? CACHE_TAB_HREF : href;
}

/** Value color of each header index widget: TTM-CNTT (QLDA) violet, (SỚM) primary text, TTM-E2E brown, (QA) green. */
const HEADER_WIDGET_TONE_CLASS: Record<EpicHeaderWidgetItem['tone'], string> = {
  actual: 'text-fb-text-primary',
  e2e: 'text-[var(--header-widget-e2e-color)]',
  qa: 'text-status-success',
  ttm: 'text-fb-accent',
};

export interface AppShellProps {
  children: React.ReactNode;
}

// Admin config/monitoring screens: SUPERADMIN and SUPERVISOR both see everything here (SUPERVISOR
// is read-only — enforced by the API's per-method role checks, not by hiding nav items — ADMIN
// keeps its existing scoped edit rights unchanged).
const ADMIN_VIEW_ROLES: UserRole[] = ['ADMIN', 'SUPERADMIN', 'SUPERVISOR'];
const SUPERADMIN_OR_SUPERVISOR: UserRole[] = ['SUPERADMIN', 'SUPERVISOR'];
// Data-processing screens (raw import/backup/restore/cleanup) — SUPERVISOR has zero access here,
// not even view, unlike the admin config screens above.
const SUPERADMIN_ONLY: UserRole[] = ['SUPERADMIN'];


/** Level-3 entries of "Cấu hình module TTM" (module TTM). These gathered the former "Admin: Cấu
 * hình ứng dụng" group plus "Rule Management" (moved from "Quản trị hệ thống"). Roles stay on
 * each child, so grouping changes nothing about who may open what. "Quản lý User" and "Quản lý
 * Domain" moved to "Quản trị hệ thống" (owner 2026-12-02); entries are sorted A-Z (keep diacritics). */
const TTM_MODULE_CONFIG_ITEMS: NavigationItem[] = [
  { href: '/admin/status-alert-rules', featureKey: 'status_alert_rules', icon: Warning, label: 'Cấu hình cảnh báo', roles: SUPERADMIN_OR_SUPERVISOR },
  { featureKey: 'general_settings', icon: GearSix, label: 'Cấu hình ứng dụng', modal: 'appConfig', roles: ADMIN_VIEW_ROLES },
  // "Epic ngoại lệ" (black listed Epics) — SUPERVISOR opens it read-only, like the screens above.
  { icon: Prohibit, label: 'Epic ngoại lệ', modal: 'blackListedEpics', roles: ADMIN_VIEW_ROLES },
  { href: '/admin/projects', featureKey: 'projects', icon: ShareNetwork, label: 'Quản lý Dự án', roles: ADMIN_VIEW_ROLES },
  { href: '/admin/rule-management', featureKey: 'rule_management', icon: ListChecks, label: 'Rule Management', roles: SUPERADMIN_ONLY },
];

const navigation: NavigationSection[] = [
  {
    label: 'Chức năng',
    items: [
      // "Bản tin" (owner 2026-11-06): articles posted by SUPERADMIN, readable per role; red dot = unread article.
      { href: '/news-letter', featureKey: 'news_letter', icon: Rss, label: 'Bản tin' },
      // Module TTM — every TTM screen lives under this group (icon `calendar-star`). Pinned
      // entries (marked `pinned: true`, given a darker background) stay on top; the rest are
      // sorted A-Z (owner 2026-12-02).
      {
        icon: CalendarStar,
        label: 'Time to Market tool',
        items: [
          // Landing page after sign-in, open to every role (permission matrix feature 'ttm_dashboard_2').
          { href: '/ttm-dashboard-2', featureKey: 'ttm_dashboard_2', icon: Funnel, label: 'TTM Dashboard 2', pinned: true },
          { href: '/epic-alerts-15', featureKey: 'epic_alerts_15', icon: Browsers, label: 'Quản trị Epic', pinned: true },
          // Epics to fix, per "Sai lệch dữ liệu" rule (permission matrix feature 'data_normalization').
          { href: '/data-normalization', featureKey: 'data_normalization', icon: Broom, label: 'Chuẩn hoá dữ liệu', pinned: true },
          // Milestones of an imaginary Epic (permission matrix feature 'ttm_calculator', View for all roles).
          { href: '/ttm-calculator', featureKey: 'ttm_calculator', icon: Calculator, label: 'TTM Calculator', pinned: true },
          // Level-3 config flyout for the TTM module.
          { icon: Faders, label: 'Cấu hình module TTM', roles: ADMIN_VIEW_ROLES, children: TTM_MODULE_CONFIG_ITEMS },
          { href: '/reports', featureKey: 'epic_reports', icon: Bandaids, label: 'Epic Report' },
        ],
      },

      // Module PMS — framework only for now; features land later (icon `list-star`).
      {
        icon: ListStar,
        label: 'Project Management',
        items: [
          { disabled: true, icon: ShareNetwork, label: 'Danh mục dự án' },
          { disabled: true, icon: Faders, label: 'Cấu hình module PMS' },
        ],
      },

      // Module Game Center — the Góc Pet game lives here (icon `game-controller`). "Game 2" was
      // removed (owner 2026-12-03) — Góc Pet is the only feature for now.
      {
        icon: GameController,
        label: 'Game Center',
        items: [
          // "Góc Pet" game (REQ-20261201-01), its own menu in Game Center. GAME_NAV_KEY is a UI-only key:
          // hidden while the game is off (GAME_PET_ENABLED); it is not a permission_features row yet.
          { href: '/goc-pet', featureKey: GAME_NAV_KEY, icon: PawPrint, label: 'Góc Pet' },
        ],
      },
    ],
  },
  {
    label: 'Quản trị',
    // Admin/system screens, gathered into popup submenus so the sidebar stays short. Grouping
    // changes nothing about who may open what: every child keeps the `roles` it had as a flat entry.
    items: [
      {
        icon: GearSix,
        label: 'Quản trị hệ thống',
        // No group-level `roles` (owner 2026-12-02): the icon shows for every role whenever at
        // least one of its submenu items is reachable (e.g. a USER with "Thống kê truy cập"). Each
        // child keeps its own `roles`, so SUPERADMIN-only entries stay locked to SUPERADMIN.
        items: [
          { icon: GearSix, label: 'Quản trị hệ thống', modal: 'systemAdmin', roles: SUPERADMIN_ONLY, pinned: true },
          { href: '/admin/permissions', featureKey: 'permission_matrix', icon: Lock, label: 'Ma trận phân quyền', roles: SUPERADMIN_ONLY },
          { href: '/', featureKey: 'data_source', icon: Database, label: 'Nguồn dữ liệu', roles: SUPERADMIN_ONLY },
          { href: '/admin/domains', featureKey: 'domains', icon: Globe, label: 'Quản lý Domain', roles: ADMIN_VIEW_ROLES },
          // Pinned (owner 2026-12-03): "Quản lý User" + "Thống kê truy cập" get the darker pinned
          // background and sit right after the pinned modal, before the A-Z-sorted rest.
          { href: '/admin/users', featureKey: 'users', icon: Users, label: 'Quản lý User', roles: ADMIN_VIEW_ROLES, pinned: true },
          { href: '/admin/database', featureKey: 'database_backup', icon: ClockCounterClockwise, label: 'Sao lưu / Phục hồi dữ liệu', roles: SUPERADMIN_ONLY },
          // Open to every role (permission matrix feature 'visit_counter' is View for all roles),
          // now a level-2 entry of "Quản trị hệ thống" rather than a flat entry (owner 2026-12-02).
          { href: '/visit-stats', featureKey: 'visit_counter', icon: ChartLineUp, label: 'Thống kê truy cập', pinned: true },
        ],
      },
    ],
  },
];

/** The "pinned left menu icons" strip pinned to the TOP of the left menu (REQ-20261203-06): the few
 * items the owner wants one click away, mirroring the same entries in their normal submenu (which keep
 * their own `pinned: true` darker background and are unchanged). Filtered by the same feature/role gates
 * as the rest of the nav. Kept as a plain array of flat Link entries so SidebarContent renders them like
 * any other top-level item. */
const PINNED_QUICK_ITEMS: NavigationItem[] = [
  { href: '/ttm-dashboard-2', featureKey: 'ttm_dashboard_2', icon: Funnel, label: 'TTM Dashboard 2' },
  { href: '/epic-alerts-15', featureKey: 'epic_alerts_15', icon: Browsers, label: 'Quản trị Epic' },
];

function roleAllowed(roles: UserRole[] | undefined, role: UserRole | null): boolean {
  return !roles || (role !== null && roles.includes(role));
}

const NO_HIDDEN_FEATURES: ReadonlySet<string> = new Set();

/** Every "Quản trị" item needs at least ADMIN, so a plain USER always ends up with an
 * empty section — dropped entirely rather than shown as a header with nothing under it.
 * Same for a group whose children are all out of reach for the role.
 * `hiddenFeatureKeys` (permission matrix, "Xem" unticked) only ever removes entries: it narrows
 * what `roles` already allows and can't reveal a screen the role has no access to. */
function visibleNavigationFor(role: UserRole | null, hiddenFeatureKeys: ReadonlySet<string>, newsLetterOnly = false): NavigationSection[] {
  const itemVisible = (item: NavigationItem) => (!newsLetterOnly || item.href === NEWS_LETTER_PATH)
    && roleAllowed(item.roles, role) && !(item.featureKey && hiddenFeatureKeys.has(item.featureKey));
  // A level-3 submenu entry ("Cấu hình module TTM") is visible only if at least one of its
  // children survives the same per-item gating; its own `roles` gates it too. An entry whose
  // children all disappear is dropped entirely (it is only a navigation wrapper).
  const pruneChildren = (item: NavigationItem): NavigationItem | null => {
    if (!hasChildren(item)) return itemVisible(item) ? item : null;
    const children = item.children!.filter(itemVisible);
    if (children.length === 0) return null;
    return itemVisible(item) ? { ...item, children } : null;
  };
  return navigation
    .map((section) => ({
      ...section,
      items: section.items.flatMap((entry): NavigationEntry[] => {
        if (!isNavigationGroup(entry)) return itemVisible(entry) ? [entry] : [];
        if (!roleAllowed(entry.roles, role)) return [];
        const items = entry.items.map(pruneChildren).filter((item): item is NavigationItem => item !== null);
        return items.length > 0 ? [{ ...entry, items }] : [];
      }),
    }))
    .filter((section) => section.items.length > 0);
}

interface NavigationGroupMenuProps {
  expanded: boolean;
  group: NavigationGroup;
  onNavigate?: () => void;
  onOpenModal: (modal: NavigationModal) => void;
  pendingUserTicketsCount: number;
  cacheRebuildPending: boolean;
}

/** Gap between the trigger and its popup. Kept at 0 so the submenu panel sits flush against the
 * menu icon (and the level-3 panel against the level-2 panel) — a gap made the menu vanish when
 * the pointer crossed it, because the trigger's onMouseLeave fired before the panel's onMouseEnter.
 * No visual gap is fine because closing is deferred (POPUP_CLOSE_DELAY) while the pointer is between
 * the two regions. */
const GROUP_POPUP_GAP = 0;
const GROUP_POPUP_VIEWPORT_MARGIN = 8;
/** How long (ms) a submenu panel stays open after the pointer leaves the trigger or panel, so the
 * pointer can travel from the sidebar item to the panel (or between level-2 and level-3 panels)
 * without the menu closing mid-way. onMouseEnter of the target panel cancels the pending close. */
const POPUP_CLOSE_DELAY = 180;

function popupItemClassName(itemActive: boolean, pinned = false): string {
  return cn(
    'flex w-full items-center gap-3 rounded-md px-3 py-2 text-left outline-none transition-colors',
    itemActive
      ? 'bg-fb-blue-soft text-fb-blue'
      : pinned
        ? 'bg-[var(--color-fb-menu-pinned-bg)] text-fb-text-primary hover:bg-fb-control'
        : 'text-fb-text-primary hover:bg-fb-control',
  );
}
// Font utilities sit on the label, not on the row: globals.css has an unlayered
// `button { font: inherit }`, which beats Tailwind's layered utilities on a <button> row but not
// on a <Link> row — that is what made the popup's modal entries look different from its links.
const labelClassName = 'text-sm font-semibold leading-tight';

function NavigationGroupMenu({ cacheRebuildPending, expanded, group, onNavigate, onOpenModal, pendingUserTicketsCount }: NavigationGroupMenuProps) {
  const pathname = usePathname();
  const buttonRef = React.useRef<HTMLButtonElement>(null);
  const popupRef = React.useRef<HTMLDivElement>(null);
  const closeTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const [open, setOpen] = React.useState(false);
  // Whether a level-3 flyout child (e.g. "Cấu hình module TTM") is currently open — declared up here
  // because closeOnOutsideClick (below, in the [open] effect) reads it (bug 2026-12-02).
  const [childFlyoutOpen, setChildFlyoutOpen] = React.useState(false);
  // Whether the pointer is currently inside this level-2 panel — a ref so onFlyoutOpenChange can read
  // the live value without re-subscribing (bug 2026-12-02).
  const pointerInPanelRef = React.useRef(false);
  const GroupIcon = group.icon;
  const active = group.items.some((item) => !!item.href && pathname === item.href);
  const hasPendingTickets = group.items.some((item) => navItemAlert(item.href, pendingUserTicketsCount, cacheRebuildPending) !== null);

  // Portalled + fixed (the <nav> scrolls, so an absolutely positioned popup would be clipped).
  // Opens to the right of the trigger; in the mobile drawer there's no room there, so it drops
  // below instead. Positioned by writing styles directly — it only needs measuring once per open.
  React.useLayoutEffect(() => {
    if (!open || !buttonRef.current || !popupRef.current) return;
    const trigger = buttonRef.current.getBoundingClientRect();
    const popup = popupRef.current;
    const { height, width } = popup.getBoundingClientRect();
    const maxLeft = window.innerWidth - width - GROUP_POPUP_VIEWPORT_MARGIN;
    const maxTop = window.innerHeight - height - GROUP_POPUP_VIEWPORT_MARGIN;
    const fitsRight = trigger.right + GROUP_POPUP_GAP <= maxLeft;
    const left = fitsRight ? trigger.right + GROUP_POPUP_GAP : Math.min(trigger.left, maxLeft);
    const top = fitsRight ? trigger.top : trigger.bottom + 4;
    popup.style.left = `${Math.max(GROUP_POPUP_VIEWPORT_MARGIN, left)}px`;
    popup.style.top = `${Math.max(GROUP_POPUP_VIEWPORT_MARGIN, Math.min(top, maxTop))}px`;
    popup.style.visibility = 'visible';
  }, [open]);

  React.useEffect(() => {
    if (!open) return undefined;
    const close = () => setOpen(false);
    const closeOnOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node;
      // The level-3 flyout is a separate portal (outside popupRef), so clicking one of its items
      // must NOT look like an outside click on this panel — otherwise mousedown closes this panel
      // (and the flyout with it) before the click's navigation fires, so the item never opens its
      // page (bug 2026-12-02). Re-subscribing on childFlyoutOpen keeps this closure fresh.
      if (childFlyoutOpen) return;
      if (!buttonRef.current?.contains(target) && !popupRef.current?.contains(target)) close();
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    document.addEventListener('mousedown', closeOnOutsideClick);
    window.addEventListener('keydown', closeOnEscape);
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, true);
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick);
      window.removeEventListener('keydown', closeOnEscape);
      window.removeEventListener('resize', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [open, childFlyoutOpen]);

  const openGroup = React.useCallback(() => setOpen(true), []);
  const scheduleClose = React.useCallback(() => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => setOpen(false), POPUP_CLOSE_DELAY);
  }, []);
  const cancelClose = React.useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  // A portalled level-3 flyout (e.g. "Cấu hình module TTM") opens to the right of this panel, so
  // the pointer leaves this panel to reach it. We track whether the flyout is open and whether the
  // pointer is inside this panel (bug 2026-12-02):
  //  - while the flyout is open, this panel must stay open when the pointer leaves it into the flyout;
  //  - when the flyout closes while the pointer is still inside this panel (e.g. the user moves the
  //    pointer down onto "Epic Report"), this panel must NOT close.
  const handleMouseLeave = React.useCallback(() => {
    pointerInPanelRef.current = false;
    if (childFlyoutOpen) return; // pointer moved into the open level-3 flyout — keep this panel open.
    scheduleClose();
  }, [childFlyoutOpen, scheduleClose]);
  const handlePanelEnter = React.useCallback(() => {
    pointerInPanelRef.current = true;
    cancelClose();
    openGroup();
  }, [cancelClose, openGroup]);
  const onFlyoutOpenChange = React.useCallback((open: boolean) => {
    const wasOpen = childFlyoutOpen;
    setChildFlyoutOpen(open);
    if (open) return;
    // Flyout closed. Only let this panel follow a close that is real (the flyout had been open) AND
    // the pointer is not inside this panel (so moving onto a sibling item like "Epic Report" keeps
    // this panel open). Skip the initial mount (open === false) so a freshly hovered group
    // ("Time to Market tool") doesn't close itself right after opening (bug 2026-12-02).
    if (wasOpen && !pointerInPanelRef.current) scheduleClose();
  }, [childFlyoutOpen, scheduleClose]);

  // Clear the deferred-close timer if the component unmounts while one is pending.
  React.useEffect(() => () => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
  }, []);

  return (
    <div className="relative" onMouseEnter={openGroup} onMouseLeave={handleMouseLeave}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((current) => !current)}
        className={cn(
          'flex min-h-10 w-full items-center rounded-md text-left outline-none transition-[background-color,color]',
          expanded ? 'gap-3 px-3 py-1.5' : 'justify-center px-2',
          active || open ? 'bg-fb-blue-soft text-fb-blue' : 'text-sidebar-text hover:bg-fb-blue-soft hover:text-fb-blue',
        )}
        aria-label={!expanded ? group.label : undefined}
        aria-expanded={open}
        aria-haspopup="menu"
        title={!expanded && !open ? group.label : undefined}
      >
        <span className="relative inline-flex shrink-0">
          <GroupIcon className="size-5 shrink-0" weight={active ? 'fill' : 'bold'} aria-hidden="true" />
          {hasPendingTickets && (
            <span className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-status-danger ring-2 ring-fb-surface" aria-hidden="true" />
          )}
        </span>
        {expanded && <span className={cn('min-w-0 flex-1', labelClassName)}>{group.label}</span>}
        {expanded && <CaretRight className="size-3.5 shrink-0" weight="bold" aria-hidden="true" />}
        {hasPendingTickets && <span className="sr-only"> (có việc cần xử lý)</span>}
      </button>
      {open && createPortal(
        <div
          ref={popupRef}
          className="fixed z-[60] min-w-60 rounded-lg border border-fb-border bg-fb-surface p-1 shadow-dialog"
          style={{ left: 0, top: 0, visibility: 'hidden' }}
          role="menu"
          aria-label={group.label}
          onMouseEnter={handlePanelEnter}
          onMouseLeave={handleMouseLeave}
        >
          <p className="px-3 py-2 text-xs font-bold text-fb-text-secondary">{group.label}</p>
          <div className="my-1 border-t border-fb-border" role="separator" />
          {group.items.map((item) => {
            // Level-3 flyout trigger (e.g. "Cấu hình module TTM") — renders a caret + hover panel.
            if (hasChildren(item)) {
              return (
                <NavigationSubGroupItem
                  key={item.label}
                  item={item}
                  pathname={pathname}
                  onNavigate={onNavigate}
                  onOpenModal={onOpenModal}
                  cacheRebuildPending={cacheRebuildPending}
                  pendingUserTicketsCount={pendingUserTicketsCount}
                  onFlyoutOpenChange={onFlyoutOpenChange}
                />
              );
            }
            const ItemIcon = item.icon;
            const itemActive = !!item.href && pathname === item.href;
            const itemAlert = navItemAlert(item.href, pendingUserTicketsCount, cacheRebuildPending);
            const itemHasPendingTickets = itemAlert !== null;
            const content = (
              <>
                <ItemIcon className="size-4 shrink-0" weight={itemActive ? 'fill' : 'bold'} aria-hidden="true" />
                <span className={labelClassName}>{item.label}</span>
                {itemHasPendingTickets && <span className="ml-auto size-2 shrink-0 rounded-full bg-status-danger" aria-hidden="true" />}
                {itemHasPendingTickets && <span className="sr-only"> ({itemAlert})</span>}
              </>
            );
            // Not-yet-built entries (e.g. module PMS) render as a muted disabled row with "Sắp có".
            if (item.disabled) {
              return (
                <button
                  key={item.label}
                  type="button"
                  disabled
                  className={cn(popupItemClassName(false, false), 'cursor-not-allowed text-sidebar-disabled')}
                  role="menuitem"
                  title={item.label}
                >
                  <ItemIcon className="size-4 shrink-0" weight="bold" aria-hidden="true" />
                  <span className={labelClassName}>{item.label}</span>
                  <span className="ml-auto text-[11px] font-medium text-sidebar-disabled">Sắp có</span>
                </button>
              );
            }
            if (item.href) {
              return (
                <Link
                  key={item.label}
                  href={navItemHref(item.href, cacheRebuildPending)}
                  onClick={() => { trackFeatureUsage(); setOpen(false); onNavigate?.(); }}
                  className={popupItemClassName(itemActive, item.pinned)}
                  aria-current={itemActive ? 'page' : undefined}
                  role="menuitem"
                >
                  {content}
                </Link>
              );
            }
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => {
                  trackFeatureUsage();
                  setOpen(false);
                  if (item.modal) onOpenModal(item.modal);
                  onNavigate?.();
                }}
                className={popupItemClassName(false, item.pinned)}
                role="menuitem"
              >
                {content}
              </button>
            );
          })}
        </div>,
        document.body,
      )}
    </div>
  );
}

interface NavigationSubGroupItemProps {
  cacheRebuildPending: boolean;
  item: NavigationItem;
  /** Called when this portalled flyout opens/closes so the parent level-2 panel (NavigationGroupMenu)
   * can keep itself open while the pointer is over this flyout instead of closing (bug 2026-12-02). */
  onFlyoutOpenChange?: (open: boolean) => void;
  onNavigate?: () => void;
  onOpenModal: (modal: NavigationModal) => void;
  pendingUserTicketsCount: number;
  pathname: string;
}

/** Level-3 flyout trigger: a level-2 entry (e.g. "Cấu hình module TTM") that opens a small
 * portalled panel to its right on hover instead of navigating. Reuses the measure-and-portal
 * approach of NavigationGroupMenu; closes when the pointer leaves both the trigger and the panel. */
function NavigationSubGroupItem({ cacheRebuildPending, item, onFlyoutOpenChange, onNavigate, onOpenModal, pathname, pendingUserTicketsCount }: NavigationSubGroupItemProps) {
  const [open, setOpen] = React.useState(false);
  // Let the parent level-2 panel know this portalled flyout is open/closed so it keeps itself
  // open while the pointer is over us (its own onMouseLeave would otherwise close it, 2026-12-02).
  React.useEffect(() => {
    onFlyoutOpenChange?.(open);
  }, [onFlyoutOpenChange, open]);
  const triggerRef = React.useRef<HTMLDivElement>(null);
  const popupRef = React.useRef<HTMLDivElement>(null);
  const closeTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const ItemIcon = item.icon;
  const active = (item.children ?? []).some((child) => !!child.href && pathname === child.href);

  // Portal + fixed so it is not clipped by the <nav>; positioned to the right of the trigger.
  React.useLayoutEffect(() => {
    if (!open || !triggerRef.current || !popupRef.current) return;
    const trigger = triggerRef.current.getBoundingClientRect();
    const popup = popupRef.current;
    const { height, width } = popup.getBoundingClientRect();
    const maxLeft = window.innerWidth - width - GROUP_POPUP_VIEWPORT_MARGIN;
    const maxTop = window.innerHeight - height - GROUP_POPUP_VIEWPORT_MARGIN;
    const left = Math.min(trigger.right + GROUP_POPUP_GAP, maxLeft);
    const top = Math.max(GROUP_POPUP_VIEWPORT_MARGIN, Math.min(trigger.top, maxTop));
    popup.style.left = `${left}px`;
    popup.style.top = `${top}px`;
    popup.style.visibility = 'visible';
  }, [open]);

  const close = React.useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setOpen(false);
  }, []);
  const scheduleClose = React.useCallback(() => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => setOpen(false), POPUP_CLOSE_DELAY);
  }, []);
  const cancelClose = React.useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);
  const openFlyout = React.useCallback(() => setOpen(true), []);
  // Level-3 trigger now toggles on click too, not just hover (owner 2026-12-02): clicking a
  // submenu like "Cấu hình module TTM" used to do nothing because the button had no onClick.
  const toggleFlyout = React.useCallback(() => setOpen((current) => !current), []);

  // Clear the deferred-close timer if the component unmounts while one is pending.
  React.useEffect(() => () => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
  }, []);

  const content = (
    <>
      <span className="relative inline-flex shrink-0">
        <ItemIcon className="size-4 shrink-0" weight={active ? 'fill' : 'bold'} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1 text-sm font-semibold leading-tight">{item.label}</span>
      <CaretRight className="size-3.5 shrink-0" weight="bold" aria-hidden="true" />
    </>
  );

  const triggerClassName = cn(
    'flex w-full items-center gap-3 rounded-md px-3 py-2 text-left outline-none transition-colors',
    active ? 'bg-fb-blue-soft text-fb-blue' : 'text-fb-text-primary hover:bg-fb-blue-soft hover:text-fb-blue',
  );

  return (
    <div
      ref={triggerRef}
      className="relative"
      onMouseEnter={openFlyout}
      onMouseLeave={scheduleClose}
    >
      <button type="button" onClick={toggleFlyout} className={triggerClassName} aria-haspopup="menu" aria-expanded={open}>
        {content}
      </button>
      {open && createPortal(
        <div
          ref={popupRef}
          className="fixed z-[60] min-w-56 rounded-lg border border-fb-border bg-fb-surface p-1 shadow-dialog"
          style={{ left: 0, top: 0, visibility: 'hidden' }}
          role="menu"
          aria-label={item.label}
          onMouseEnter={() => { cancelClose(); openFlyout(); }}
          onMouseLeave={scheduleClose}
        >
          {(item.children ?? []).map((child) => {
            const ChildIcon = child.icon;
            const childActive = !!child.href && pathname === child.href;
            const childAlert = navItemAlert(child.href, pendingUserTicketsCount, cacheRebuildPending);
            const childHasPendingTickets = childAlert !== null;
            const childContent = (
              <>
                <ChildIcon className="size-4 shrink-0" weight={childActive ? 'fill' : 'bold'} aria-hidden="true" />
                <span className={labelClassName}>{child.label}</span>
                {childHasPendingTickets && <span className="ml-auto size-2 shrink-0 rounded-full bg-status-danger" aria-hidden="true" />}
              </>
            );
            if (child.href) {
              return (
                <Link
                  key={child.label}
                  href={navItemHref(child.href, cacheRebuildPending)}
                  onClick={() => { trackFeatureUsage(); close(); onNavigate?.(); }}
                  className={popupItemClassName(childActive)}
                  aria-current={childActive ? 'page' : undefined}
                  role="menuitem"
                >
                  {childContent}
                </Link>
              );
            }
            return (
              <button
                key={child.label}
                type="button"
                onClick={() => {
                  trackFeatureUsage();
                  close();
                  if (child.modal) onOpenModal(child.modal);
                  onNavigate?.();
                }}
                className={popupItemClassName(false)}
                role="menuitem"
              >
                {childContent}
              </button>
            );
          })}
        </div>,
        document.body,
      )}
    </div>
  );
}

/** public/Icon MB Bank - MBB - 100px.png */
const APP_ICON_SRC = '/Icon%20MB%20Bank%20-%20MBB%20-%20100px.png';

function SidebarContent({ cacheRebuildPending, expanded, hiddenFeatureKeys, newsLetterOnly = false, onNavigate, onOpenModal, onToggle, pendingUserTicketsCount, role }: SidebarContentProps) {
  const newsLetterUnread = React.useContext(NewsLetterUnreadContext);
  const pathname = usePathname();
  const gameEnabled = useGame()?.enabled === true;
  const navHidden = React.useMemo(
    () => (gameEnabled ? hiddenFeatureKeys : new Set([...hiddenFeatureKeys, GAME_NAV_KEY])),
    [gameEnabled, hiddenFeatureKeys],
  );
  const sections = visibleNavigationFor(role, navHidden, newsLetterOnly);

  return (
    <>
      <div className={cn('flex h-16 items-center border-b border-fb-border', expanded ? 'gap-3 px-4' : 'justify-center px-2')}>
        {/* App mark (owner 2026-12-02): clicking the logo returns to the default landing page
            /ttm-dashboard-2 (also the post-sign-in home). Icon: the MB mark (2026-11-27). */}
        <Link
          href="/ttm-dashboard-2"
          onClick={() => { trackFeatureUsage(); onNavigate?.(); }}
          className={cn('flex shrink-0 items-center rounded-md outline-none transition-opacity hover:opacity-80 focus-visible:ring-2 focus-visible:ring-fb-blue', expanded ? 'gap-3' : 'gap-0')}
          aria-label="Về trang chủ (TTM Dashboard 2)"
          title="Về trang chủ"
        >
          <Image alt="" aria-hidden="true" className="size-9 shrink-0 rounded-md" height={36} src={APP_ICON_SRC} unoptimized width={36} />
          {expanded && (
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold tracking-[-0.02em] text-fb-text-primary">PMB</p>
              <p className="line-clamp-2 text-[11px] font-medium leading-tight text-sidebar-muted">Project Management MB</p>
            </div>
          )}
        </Link>
      </div>

      {/* "Pinned left menu icons" (REQ-20261203-06): the few quick-access items pinned to the top of the
          left menu, gated by the same feature/role rules as the nav below. A brighter divider separates it
          from the rest. The same items still appear in their normal submenu (unchanged). */}
      {(() => {
        const pinnedItems = PINNED_QUICK_ITEMS.filter(
          (item) => roleAllowed(item.roles, role) && !(item.featureKey && navHidden.has(item.featureKey)),
        );
        if (pinnedItems.length === 0) return null;
        return (
          <div className="px-3 pt-3">
            <ul className="space-y-1">
              {pinnedItems.map((item) => {
                // Every PINNED_QUICK_ITEMS entry navigates (has an href); guard for TS like the flat-item branch.
                if (!item.href) return null;
                const ItemIcon = item.icon;
                const active = isNavItemActive(item.href, pathname);
                const sharedClassName = cn(
                  'flex min-h-10 w-full items-center rounded-md text-left text-sm font-semibold outline-none transition-[background-color,color]',
                  expanded ? 'gap-3 px-3' : 'justify-center px-2',
                  active && 'bg-fb-blue-soft text-fb-blue',
                  !active && 'text-sidebar-text hover:bg-[var(--color-fb-menu-hover-bg)] hover:text-fb-text-primary',
                );
                return (
                  <li key={item.label}>
                    <Tooltip content={item.label} disabled={expanded}>
                      <Link
                        href={navItemHref(item.href, cacheRebuildPending)}
                        onClick={() => { trackFeatureUsage(); onNavigate?.(); }}
                        className={sharedClassName}
                        aria-current={active ? 'page' : undefined}
                        aria-label={!expanded ? item.label : undefined}
                        title={!expanded ? item.label : undefined}
                      >
                        <span className="relative inline-flex shrink-0">
                          <ItemIcon className="size-5 shrink-0" weight={active ? 'fill' : 'bold'} aria-hidden="true" />
                        </span>
                        {expanded && <span className="truncate">{item.label}</span>}
                      </Link>
                    </Tooltip>
                  </li>
                );
              })}
            </ul>
            {/* The ONE divider of the whole left panel (follow-up 2026-12-03): bright, right under the
                pinned group. The per-section dividers in the nav below are gone, so there is no
                whitespace gap between it and a second divider. */}
            <div className="mt-2 h-px bg-[var(--color-fb-sidebar-divider-bright)]" aria-hidden="true" />
          </div>
        );
      })()}

      <nav className={cn('flex-1 overflow-y-auto py-4', expanded ? 'px-3' : 'px-2')} aria-label="Điều hướng chính">
        {sections.map((section) => (
          <div key={section.label} className="mb-5 last:mb-0">
            {expanded ? (
              <p className="mb-1.5 px-3 text-[11px] font-bold tracking-wide text-sidebar-muted">{section.label}</p>
            ) : null}
            <ul className="space-y-1">
              {section.items.map((item) => {
                if (isNavigationGroup(item)) {
                  return (
                    <li key={item.label}>
                      <NavigationGroupMenu
                        expanded={expanded}
                        group={item}
                        onNavigate={onNavigate}
                        onOpenModal={onOpenModal}
                        pendingUserTicketsCount={pendingUserTicketsCount}
                        cacheRebuildPending={cacheRebuildPending}
                      />
                    </li>
                  );
                }
                const ItemIcon = item.icon;
                const active = isNavItemActive(item.href, pathname);
                const sharedClassName = cn(
                  'flex min-h-10 w-full items-center rounded-md text-left text-sm font-semibold outline-none transition-[background-color,color]',
                  expanded ? 'gap-3 px-3' : 'justify-center px-2',
                  active && 'bg-fb-blue-soft text-fb-blue',
                  !active && !item.disabled && 'text-sidebar-text hover:bg-[var(--color-fb-menu-hover-bg)] hover:text-fb-text-primary',
                  item.disabled && 'cursor-not-allowed text-sidebar-disabled',
                );
                const itemAlert = topLevelNavAlert(item.href, pendingUserTicketsCount, cacheRebuildPending, newsLetterUnread);
                const hasPendingTickets = itemAlert !== null;
                const content = (
                  <>
                    <span className="relative inline-flex shrink-0">
                      <ItemIcon className="size-5 shrink-0" weight={active ? 'fill' : 'bold'} aria-hidden="true" />
                      {hasPendingTickets && (
                        <span
                          className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-status-danger ring-2 ring-fb-surface"
                          aria-hidden="true"
                        />
                      )}
                    </span>
                    {expanded && <span className="truncate">{item.label}</span>}
                    {expanded && hasPendingTickets && (
                      <span className="ml-auto size-2 shrink-0 rounded-full bg-status-danger" aria-hidden="true" />
                    )}
                    {expanded && item.disabled && <span className="ml-auto text-[11px] font-medium">Sắp có</span>}
                    {hasPendingTickets && <span className="sr-only"> ({itemAlert})</span>}
                  </>
                );
                const { modal } = item;

                return (
                  <li key={item.label}>
                    <Tooltip content={item.label} disabled={expanded}>
                      {modal ? (
                        <button
                          type="button"
                          className={sharedClassName}
                          aria-label={!expanded ? item.label : undefined}
                          onClick={() => {
                            trackFeatureUsage();
                            onOpenModal(modal);
                            onNavigate?.();
                          }}
                        >
                          {content}
                        </button>
                      ) : item.disabled || !item.href ? (
                        <button
                          type="button"
                          disabled={item.disabled}
                          className={sharedClassName}
                          aria-label={!expanded ? item.label : undefined}
                        >
                          {content}
                        </button>
                      ) : (
                        <Link
                          href={navItemHref(item.href, cacheRebuildPending)}
                          onClick={() => { trackFeatureUsage(); onNavigate?.(); }}
                          className={sharedClassName}
                          aria-current={active ? 'page' : undefined}
                          aria-label={!expanded ? item.label : undefined}
                        >
                          {content}
                        </Link>
                      )}
                    </Tooltip>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-fb-border p-2">
        <UserMenu expanded={expanded} hiddenFeatureKeys={hiddenFeatureKeys} />
        {onToggle && (
          <button
            type="button"
            onClick={onToggle}
            className={cn(
              'mt-1 flex min-h-9 w-full items-center rounded-md text-sidebar-text outline-none transition-colors hover:bg-fb-control hover:text-fb-text-primary',
              expanded ? 'gap-3 px-3' : 'justify-center px-2',
            )}
            aria-label={expanded ? 'Thu gọn thanh điều hướng' : 'Mở rộng thanh điều hướng'}
            title={expanded ? 'Thu gọn' : 'Mở rộng'}
            aria-expanded={expanded}
          >
            {expanded
              ? <CaretDoubleLeft className="size-5 shrink-0" weight="bold" aria-hidden="true" />
              : <CaretDoubleRight className="size-5 shrink-0" weight="bold" aria-hidden="true" />}
          </button>
        )}
      </div>
    </>
  );
}

// PAGE_HEADERS now lives in '@/lib/app-screens' (a dependency-free leaf module) so InfoBannersPanel
// can import it too without creating AppShell → GeneralSettingsModal → InfoBannersPanel → AppShell,
// a circular import that throws "Cannot access 'PAGE_HEADERS' before initialization" — importing it
// back out of this file was the original approach and is exactly what caused that.

// Mirrors the API-side role checks (epic-alerts, users, domains, projects, status-alert-rules,
// database, holidays/issue-type-roles routes) — a safe landing spot when a role that lacks access
// hits one of these URLs directly (nav already hides the link, but a direct URL still needs a
// redirect instead of a page full of 403s).
const PAGE_ROLES: Record<string, UserRole[]> = {
  '/': SUPERADMIN_ONLY,
  '/admin/database': SUPERADMIN_ONLY,
  '/admin/domains': ADMIN_VIEW_ROLES,
  '/admin/permissions': SUPERADMIN_ONLY,
  '/admin/projects': ADMIN_VIEW_ROLES,
  '/admin/rule-management': SUPERADMIN_ONLY,
  '/admin/status-alert-rules': SUPERADMIN_OR_SUPERVISOR,
  '/admin/users': ADMIN_VIEW_ROLES,
  // /data-review/[batchId] drills into "Nguồn dữ liệu" — same SUPERADMIN-only gate as its API.
  '/data-review': SUPERADMIN_ONLY,
  // "Soạn bài viết" of Bản tin (editing /news-letter/<id>/edit is refused by its API for any other role).
  '/news-letter/new': SUPERADMIN_ONLY,
  // Release Notes — only ADMIN and above (REQ-20261203-09; the API route enforces the same gate).
  '/change-log': ['SUPERADMIN', 'ADMIN'],
};

function requiredRolesFor(pathname: string): UserRole[] | undefined {
  if (PAGE_ROLES[pathname]) return PAGE_ROLES[pathname];
  const prefixMatch = Object.keys(PAGE_ROLES).find((path) => path !== '/' && pathname.startsWith(`${path}/`));
  return prefixMatch ? PAGE_ROLES[prefixMatch] : undefined;
}

// Catches the case where a nav item is given `roles` but its route has no matching PAGE_ROLES
// entry: the link would be hidden correctly, but a direct URL visit wouldn't get redirected.
if (process.env.NODE_ENV !== 'production') {
  for (const section of navigation) {
    for (const item of section.items.flatMap((entry) => (isNavigationGroup(entry) ? entry.items : [entry]))) {
      if (item.roles && item.href && !requiredRolesFor(item.href)) {
        console.warn(`[AppShell] "${item.label}" (${item.href}) declares roles but has no PAGE_ROLES entry — direct navigation to it won't be redirect-protected.`);
      }
    }
  }
}

// Where a denied page sends the user: TTM Dashboard 2 (the landing page after sign-in) unless the
// permission matrix took its "Xem" away too — then the next page the role may still view
// (fallbackPathFor, feature-access.ts — same rule as src/proxy.ts).

// Session-only cache of the last known role, keyed per tab. Lets a repeat page load in the same
// tab restore the nav instantly instead of flashing the "no role" (fully collapsed) menu while
// /api/auth/me is in flight.
const ROLE_CACHE_KEY = 'ttm-role-cache';

function readCachedRole(): UserRole | null {
  const cached = window.sessionStorage.getItem(ROLE_CACHE_KEY);
  return cached && (USER_ROLES as readonly string[]).includes(cached) ? (cached as UserRole) : null;
}

// sessionStorage isn't reactive, but useSyncExternalStore is still the right tool here: it lets
// the cached role be read synchronously during render (no setState-in-effect cascade) while
// still returning `null` on the server snapshot, so hydration always matches the initial markup.
function subscribeToRoleCache(): () => void {
  return () => undefined;
}

/** Persist the user's explicit sidebar expanded/collapsed choice so it survives a reload. `null` means
 * "the user has not toggled yet" — the default (collapsed) applies. */
const NAV_EXPANDED_KEY = 'ttm-monitor.nav-expanded';
function readStoredNavExpanded(): boolean | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(NAV_EXPANDED_KEY);
    if (raw === '1') return true;
    if (raw === '0') return false;
    return null;
  } catch {
    return null;
  }
}
function writeStoredNavExpanded(value: boolean | null): void {
  try {
    if (value === null) window.localStorage.removeItem(NAV_EXPANDED_KEY);
    else window.localStorage.setItem(NAV_EXPANDED_KEY, value ? '1' : '0');
  } catch {
    /* best-effort; ignoring storage failure only loses the preference for this reload */
  }
}

function AppShellInner({ children }: AppShellProps) {
  const { items: epicHeaderWidgetItems } = useEpicHeaderWidgets();
  const [mobileNavigationOpen, setMobileNavigationOpen] = React.useState(false);
  // null = the user has not toggled yet: collapsed.
  // The explicit choice is persisted (readStoredNavExpanded) so it survives a reload instead of flashing back to the default.
  const [navigationExpandedByUser, setNavigationExpandedByUser] = React.useState<boolean | null>(readStoredNavExpanded);
  const desktopNavigationExpanded = navigationExpandedByUser ?? false;
  const [appConfigOpen, setAppConfigOpen] = React.useState(false);
  const [systemAdminOpen, setSystemAdminOpen] = React.useState(false);
  const [systemAdminSection, setSystemAdminSection] = React.useState<string | undefined>(undefined);
  // "Tạm dừng hệ thống" is ON (from /api/auth/me): `restricted` = this user is below SUPERADMIN (only "Bản tin" is left).
  const [systemSuspension, setSystemSuspension] = React.useState<{ restricted: boolean } | null>(null);
  const suspensionRestricted = Boolean(systemSuspension?.restricted);
  const [blackListedEpicsOpen, setBlackListedEpicsOpen] = React.useState(false);
  const openNavigationModal = React.useCallback((modal: NavigationModal) => {
    if (modal === 'appConfig') setAppConfigOpen(true);
    else if (modal === 'systemAdmin') { setSystemAdminSection(undefined); setSystemAdminOpen(true); }
    else setBlackListedEpicsOpen(true);
  }, []);
  const [mustChangePassword, setMustChangePassword] = React.useState(false);
  const [role, setRole] = React.useState<UserRole | null>(null);
  // Username being viewed while a SUPERADMIN is in "View as" mode (badge bottom-right).
  const [viewAsUsername, setViewAsUsername] = React.useState<string | null>(null);
  const [pendingUserTicketsCount, setPendingUserTicketsCount] = React.useState(0);
  // "Cần tạo lại cache" dot on "Nguồn dữ liệu" — only SUPERADMIN runs "Tạo lại cache" (2026-10-26).
  const cacheRebuildPending = useCacheRebuildPending(role === 'SUPERADMIN');
  // A save that only marks the caches stale (users, projects, Domains, Epic ngoại lệ, scope, Rule Groups, restored backup) answers with a header — warn right away (2026-10-27).
  React.useEffect(() => { installCacheStaleWatcher((source) => enqueueCacheFloatMessage(cacheStaleToastText(source))); }, []);
  const [hiddenFeatureKeys, setHiddenFeatureKeys] = React.useState<ReadonlySet<string>>(NO_HIDDEN_FEATURES);
  // Bumped when Ma trận phân quyền is saved in this tab, so the menu follows the new ticks at once
  // (other sessions pick the change up on their next navigation, via the same /api/auth/me call).
  const [permissionMatrixRevision, setPermissionMatrixRevision] = React.useState(0);
  // Best-effort last-known role for this tab, used only to avoid flashing the "no role" nav —
  // never to decide `isAuthorized` below, so a stale/downgraded cache can't skip the real gate.
  const cachedRole = React.useSyncExternalStore(subscribeToRoleCache, readCachedRole, () => null);
  const searchParams = useSearchParams();
  const isEmbedded = searchParams?.get('embedded') === 'true' || searchParams?.get('embedded') === '1';
  const displayRole = role ?? cachedRole;
  const pathname = usePathname();
  const router = useRouter();
  // Red dot on "Bản tin" (owner 2026-11-06): loaded once, then when an article is read / saved, and — only if the last check
  // is over 5 minutes old — on navigation, on returning to the tab or on a 5-minute timer (use-menu-dot-refresh.ts).
  const [newsLetterUnread, setNewsLetterUnread] = React.useState(false);
  const isShellFree = pathname === '/login' || pathname === SUSPENDED_PATH;
  const newsLetterAllowed = role !== null && !hiddenFeatureKeys.has('news_letter') && !isShellFree;
  const loadNewsLetterUnread = React.useCallback(() => {
    fetch('/api/news-letter/unread', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { unread?: boolean } | null) => setNewsLetterUnread(Boolean(data?.unread)))
      .catch(() => undefined);
  }, []);
  useMenuDotRefresh(loadNewsLetterUnread, { enabled: newsLetterAllowed, events: NEWS_LETTER_DOT_EVENTS, navigationKey: pathname, pollMs: 300_000, staleMs: 300_000 });
  const header = PAGE_HEADERS[pathname] ?? (pathname.startsWith('/news-letter/') ? PAGE_HEADERS['/news-letter'] : PAGE_HEADERS['/']);
  const requiredRoles = requiredRolesFor(pathname);
  // Gates `children` below, not just the redirect: a protected page's own effects (data fetches,
  // etc.) must not mount for a role that doesn't belong there, even for the one tick before
  // router.replace takes effect. Deliberately uses the confirmed `role`, not `displayRole`.
  // Ma trận phân quyền: "Xem" unticked for this page's feature blocks the page too (2026-10-05). The
  // proxy already refuses a direct request; this covers the current tab right after the matrix is
  // saved (hiddenFeatureKeys refreshes via PERMISSION_MATRIX_CHANGED_EVENT / the next navigation).
  const currentFeatureKey = pageFeatureKey(pathname);
  const featureDenied = Boolean(currentFeatureKey && hiddenFeatureKeys.has(currentFeatureKey));
  const isAuthorized = !featureDenied && (!requiredRoles || (role !== null && requiredRoles.includes(role)));

  React.useEffect(() => {
    if (pathname === '/login' || pathname === SUSPENDED_PATH) return;
    let cancelled = false;
    // ?path= lets the server renew the session when this screen is one of the renewing ones (session-policy.ts).
    fetch(`/api/auth/me?path=${encodeURIComponent(pathname)}`, { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { hiddenFeatureKeys?: string[]; systemSuspension?: { restricted: boolean } | null; user?: { email?: string; mustChangePassword?: boolean; role: UserRole; viewAs?: unknown } } | null) => {
        if (cancelled || !data?.user) return;
        setRole(data.user.role);
        setSystemSuspension(data.systemSuspension ?? null);
        setViewAsUsername(data.user.viewAs && data.user.email ? extractUsername(data.user.email) : null);
        setHiddenFeatureKeys(new Set(data.hiddenFeatureKeys ?? []));
        window.sessionStorage.setItem(ROLE_CACHE_KEY, data.user.role);
        // Unconditional sync (not just "set true"): AppShell is a shared layout that survives a
        // client-side logout→/login→login-again round trip without unmounting, so a `true` from an
        // earlier session (forced first-time change) would otherwise never get cleared back to
        // `false` once the DB flag is actually cleared — reproducing exactly the reported bug (only
        // a full reload, which remounts AppShell from its `false` default, "fixed" it).
        setMustChangePassword(Boolean(data.user.mustChangePassword));
      })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [pathname, permissionMatrixRevision]);

  React.useEffect(() => {
    const refresh = () => setPermissionMatrixRevision((current) => current + 1);
    window.addEventListener(PERMISSION_MATRIX_CHANGED_EVENT, refresh);
    window.addEventListener(SYSTEM_SUSPENSION_CHANGED_EVENT, refresh);
    return () => {
      window.removeEventListener(PERMISSION_MATRIX_CHANGED_EVENT, refresh);
      window.removeEventListener(SYSTEM_SUSPENSION_CHANGED_EVENT, refresh);
    };
  }, []);

  React.useEffect(() => {
    if (!role) return;
    if (featureDenied || (requiredRoles && !requiredRoles.includes(role))) router.replace(fallbackPathFor(hiddenFeatureKeys, pathname));
  }, [featureDenied, hiddenFeatureKeys, pathname, role, requiredRoles, router]);

  // Landed here because the proxy refused a page (?denied=<featureKey>): say why once, then drop the
  // parameter so a reload doesn't repeat it.
  const deniedFeature = searchParams?.get('denied');
  React.useEffect(() => {
    if (!deniedFeature) return;
    showToast('Bạn không có quyền xem chức năng vừa mở (Ma trận phân quyền) — đã chuyển về màn hình được phép.', 6000);
    const params = new URLSearchParams(searchParams?.toString() ?? '');
    params.delete('denied');
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname);
  }, [deniedFeature, pathname, router, searchParams]);

  // Red dot on "Quản lý User": an admin sitting on another page notices a new self-lockout ticket (5 failed logins, see
  // auth-service.ts) without reloading — but only a visible tab polls, every 3 minutes (like the cache-rebuild dot).
  const ticketsDotEnabled = Boolean(role && ADMIN_VIEW_ROLES.includes(role));
  const loadPendingUserTickets = React.useCallback(() => {
    fetch('/api/admin/pending-tickets-count', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { total?: number } | null) => { if (data) setPendingUserTicketsCount(data.total ?? 0); })
      .catch(() => undefined);
  }, []);
  React.useEffect(() => {
    if (!ticketsDotEnabled) void Promise.resolve().then(() => setPendingUserTicketsCount(0));
  }, [ticketsDotEnabled]);
  useMenuDotRefresh(loadPendingUserTickets, { enabled: ticketsDotEnabled, events: USER_TICKETS_DOT_EVENTS, pollMs: 180_000, staleMs: 180_000 });

  React.useEffect(() => {
    if (!mobileNavigationOpen) return undefined;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileNavigationOpen(false);
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [mobileNavigationOpen]);

  React.useEffect(() => {
    if (!role || mustChangePassword) return;
    const screenKey = resolveScreenKeyFromPathname(pathname);
    if (screenKey) {
      trackScreenVisit(screenKey);
    }
  }, [pathname, role, mustChangePassword]);

  // Full-screen pages without the shell (no left panel, no footer).
  if (isShellFree) return <>{children}</>;

  if (isEmbedded) {
    return (
      <div className="app-type-unified min-h-screen bg-fb-bg text-fb-text-primary">
        <main className="w-full min-h-screen p-2 sm:p-4">
          {mustChangePassword ? (
            <div className="flex flex-1 flex-col items-center justify-center py-24 text-center">
              <p className="text-base font-bold text-fb-text-primary">Yêu cầu đổi mật khẩu lần đầu</p>
              <p className="mt-2 text-sm text-fb-text-secondary">
                Tài khoản của bạn cần đổi mật khẩu lần đầu để đảm bảo bảo mật trước khi tiếp tục sử dụng hệ thống.
              </p>
            </div>
          ) : isAuthorized ? children : (
            <div className="flex flex-1 items-center justify-center py-24 text-sm text-fb-text-secondary">
              Đang kiểm tra quyền truy cập…
            </div>
          )}
        </main>
      </div>
    );
  }

  return (
    <NewsLetterUnreadContext.Provider value={newsLetterAllowed && newsLetterUnread}>
    <div className="app-type-unified min-h-[100dvh] bg-fb-bg text-fb-text-primary">
      {viewAsUsername && <ViewAsBadge username={viewAsUsername} />}
      <aside
        className={cn(
          'sidebar-surface fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-fb-border transition-[width] duration-150 lg:flex',
          desktopNavigationExpanded ? 'w-64' : 'w-[72px]',
        )}
      >
        <SidebarContent
          expanded={desktopNavigationExpanded}
          onOpenModal={openNavigationModal}
          onToggle={() => { const next = !desktopNavigationExpanded; setNavigationExpandedByUser(next); writeStoredNavExpanded(next); }}
          pendingUserTicketsCount={pendingUserTicketsCount}
          cacheRebuildPending={cacheRebuildPending}
          role={displayRole}
          hiddenFeatureKeys={hiddenFeatureKeys}
          newsLetterOnly={suspensionRestricted}
        />
      </aside>

      {mobileNavigationOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-black/60"
            onClick={() => setMobileNavigationOpen(false)}
            aria-label="Đóng điều hướng"
          />
          <aside className="sidebar-surface relative flex h-full w-[min(20rem,88vw)] flex-col border-r border-fb-border shadow-dialog">
            <button
              type="button"
              onClick={() => setMobileNavigationOpen(false)}
              className="absolute right-3 top-3 z-10 grid size-9 place-items-center rounded-md text-sidebar-text hover:bg-fb-control hover:text-fb-text-primary"
              aria-label="Đóng menu"
            >
              <X className="size-5" weight="bold" aria-hidden="true" />
            </button>
            <SidebarContent
              expanded
              onNavigate={() => setMobileNavigationOpen(false)}
              onOpenModal={openNavigationModal}
              pendingUserTicketsCount={pendingUserTicketsCount}
              cacheRebuildPending={cacheRebuildPending}
              role={displayRole}
              hiddenFeatureKeys={hiddenFeatureKeys}
              newsLetterOnly={suspensionRestricted}
            />
          </aside>
        </div>
      )}

      <AppConfigModal isOpen={appConfigOpen} onClose={() => setAppConfigOpen(false)} role={role} />
      <SystemAdminModal initialSectionId={systemAdminSection} isOpen={systemAdminOpen} onClose={() => setSystemAdminOpen(false)} role={role} />
      <BlackListedEpicsModal isOpen={blackListedEpicsOpen} onClose={() => setBlackListedEpicsOpen(false)} />
      {!suspensionRestricted && <AdPopupDisplay />}
      {/* "Tìm nhanh Epic" — key F on any page of the full shell (owner 2026-11-11). */}
      {role !== null && !suspensionRestricted && <EpicQuickSearch />}
      <ChangePasswordModal isForceChangePassword isOpen={mustChangePassword} onClose={() => {}} />
      {/* Only in the full shell (never the embedded/iframe branch above), so a dashboard drill-down
          popup doesn't run a second trigger/poll alongside its parent page. */}
      <DailyCacheWarmer enabled={role !== null && !mustChangePassword && !suspensionRestricted} />

      <div className={cn('app-content min-w-0', desktopNavigationExpanded ? 'lg:pl-64' : 'lg:pl-[72px]')}>
        {systemSuspension && !suspensionRestricted && (
          <SystemSuspensionStrip onOpenSettings={() => { setSystemAdminSection('system-suspension'); setSystemAdminOpen(true); }} />
        )}
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-fb-border ttm-frosted-header px-4 sm:px-6">
          <button
            type="button"
            onClick={() => setMobileNavigationOpen(true)}
            className="grid size-10 place-items-center rounded-md text-fb-text-secondary hover:bg-fb-control lg:hidden"
            aria-label="Mở điều hướng"
          >
            <List className="size-5" weight="bold" aria-hidden="true" />
          </button>
          <div className="min-w-0">
            <h1 className="truncate text-xl font-extrabold tracking-[-0.025em]">{header.title}</h1>
            <p className="hidden text-sm text-fb-text-secondary sm:block">{header.subtitle}</p>
          </div>
          {pathname === '/' && (
            <div className="ml-auto hidden rounded-md border border-fb-border bg-fb-surface-muted px-3 py-1.5 text-xs font-semibold text-fb-text-secondary sm:block">
              CSV Adapter đang hoạt động
            </div>
          )}
          {pathname === '/epic-alerts-15' && epicHeaderWidgetItems && (
            <div className="ml-auto hidden shrink-0 items-center gap-1.5 lg:flex">
              {epicHeaderWidgetItems.map((item) => {
                const body = (
                  <>
                    <span className="text-[11px] font-bold uppercase tracking-wide text-fb-text-secondary">{item.label}</span>
                    <span className={cn('text-sm font-extrabold', HEADER_WIDGET_TONE_CLASS[item.tone])}>{item.value}</span>
                  </>
                );
                const boxClass = 'flex flex-col items-end gap-0 rounded-md border border-fb-border bg-fb-surface-muted px-2 py-1 leading-none hover:bg-fb-control transition-colors';
                return (
                  <Tooltip key={item.key} multiline side="bottom" align="end" content={item.tooltip} className="inline-flex w-auto">
                    {item.href
                      ? <Link href={item.href} className={cn(boxClass, 'cursor-pointer')} aria-label={item.label + ' — mở Báo cáo Epic start sớm'}>{body}</Link>
                      : <div className={cn(boxClass, 'cursor-help')}>{body}</div>}
                  </Tooltip>
                );
              })}
            </div>
          )}
          {/* "Góc Pet" widget (REQ-20261201-01); renders nothing while the game is off. */}
          <PetHeaderWidget className={cn('shrink-0', pathname === '/' || pathname === '/epic-alerts-15' ? 'ml-3' : 'ml-auto')} />
        </header>

        {/* Quản trị Epic's 13-column table is 10% wider than the other screens' content (2026-10-06). */}
        <main className={cn('mx-auto flex w-full flex-col gap-6 p-4 sm:p-6 lg:p-8', pathname === '/epic-alerts-15' ? 'max-w-[1760px]' : 'max-w-[1600px]')}>
          {mustChangePassword ? (
            <div className="flex flex-1 flex-col items-center justify-center py-24 text-center">
              <p className="text-base font-bold text-fb-text-primary">Yêu cầu đổi mật khẩu lần đầu</p>
              <p className="mt-2 text-sm text-fb-text-secondary">
                Tài khoản của bạn cần đổi mật khẩu lần đầu để đảm bảo bảo mật trước khi tiếp tục sử dụng hệ thống.
              </p>
            </div>
          ) : isAuthorized ? children : (
            <div className="flex flex-1 items-center justify-center py-24 text-sm text-fb-text-secondary">
              Đang kiểm tra quyền truy cập…
            </div>
          )}
        </main>
      </div>

      <SystemStatusFooter />
      {/* Login notice "My assigned epics" — only for a user who may open Quản trị Epic. */}
      {!mustChangePassword && !suspensionRestricted && role !== null && !hiddenFeatureKeys.has('epic_alerts_15') && (requiredRolesFor('/epic-alerts-15')?.includes(role) ?? true) && <AssignedEpicsNotice />}
      {/* Float message (Quản trị hệ thống, owner 2026-11-17): bottom-right it waits for AssignedEpicsNotice (bottom-right-slot.ts). */}
      {!mustChangePassword && !suspensionRestricted && role !== null && <FloatMessageDisplay />}
      {/* "Dắt pet đi dạo" (REQ-20261201-01 đợt 2): renders nothing while the game is off or the player switched it off. */}
      {!mustChangePassword && !suspensionRestricted && <PetWalk className={desktopNavigationExpanded ? 'lg:left-64' : 'lg:left-[72px]'} />}
      {/* Góc Pet launch popup (REQ-20261202-12): from introPopupFromMs (server time), once per player. */}
      {!mustChangePassword && !suspensionRestricted && <GameIntroPopup />}
    </div>
    </NewsLetterUnreadContext.Provider>
  );
}

/** SUPERADMIN reminder while "Tạm dừng hệ thống" is ON — every other user is cut off. */
function SystemSuspensionStrip({ onOpenSettings }: { onOpenSettings: () => void }) {
  return (
    <div className="flex items-center justify-center gap-2 bg-status-danger px-4 py-1.5 text-center text-xs font-bold text-white" role="status">
      <Prohibit className="size-4 shrink-0" weight="bold" aria-hidden="true" />
      <span>Hệ thống đang tạm dừng — chỉ SUPERADMIN dùng được đầy đủ chức năng.</span>
      <button type="button" onClick={onOpenSettings} className="cursor-pointer underline underline-offset-2 hover:opacity-80">Cấu hình</button>
    </div>
  );
}

export function AppShell({ children }: AppShellProps) {
  return (
    <EpicHeaderWidgetsProvider>
      <ToastProvider>
        <React.Suspense fallback={<div className="min-h-screen bg-fb-bg" />}>
          <GameProvider>
            <AppShellInner>{children}</AppShellInner>
          </GameProvider>
        </React.Suspense>
        <DialogHost />
        {/* Mount một lần cho toàn app: mọi ô mang class `.ias-td-truncate` sẽ hiện
            đầy đủ nội dung khi hover, qua một delegated listener trên document.
            Thay cho attribute `title` (hộp tooltip của OS, không phải bubble của DS)
            và khôi phục phần chữ bị cắt mà hiện không có cách nào đọc được. */}
        <TruncationTooltip />
      </ToastProvider>
    </EpicHeaderWidgetsProvider>
  );
}
