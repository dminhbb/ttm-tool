'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { USER_ROLES, type UserRole } from '@/lib/auth-types';
import { PAGE_HEADERS } from '@/lib/app-screens';
import { PERMISSION_MATRIX_CHANGED_EVENT } from '@/lib/permission-matrix-types';
import { EpicHeaderWidgetsProvider, useEpicHeaderWidgets, type EpicHeaderWidgetItem } from '@/lib/epic-header-widgets-context';
import { CaretDoubleLeft, CaretDoubleRight, List, Prohibit, X } from '@phosphor-icons/react';
import { cn } from '@/lib/utils';
import Image from 'next/image';
import { NEWS_LETTER_CHANGED_EVENT, NEWS_LETTER_READ_EVENT } from '@/lib/news-letter/types';
import { useMenuDotRefresh } from '@/lib/use-menu-dot-refresh';
import { trackFeatureUsage } from '@/lib/usage-tracking';
import { enqueueCacheFloatMessage } from '@/lib/bottom-right-slot';
import { cacheStaleToastText, installCacheStaleWatcher } from '@/lib/cache-rebuild-status-client';
import { useCacheRebuildPending } from '@/lib/use-cache-rebuild-pending';
import { Tooltip } from '@/components/ui/Tooltip';
import { SideNav } from '@/components/layout/nav/SideNav';
import { ADMIN_VIEW_ROLES, GAME_NAV_KEY, NAVIGATION, SUPERADMIN_ONLY, SUPERADMIN_OR_SUPERVISOR } from '@/components/layout/nav/nav-config';
import { flattenNavigation, visibleNavigation, type NavModal } from '@/components/layout/nav/nav-model';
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
import { SUSPENDED_PATH, SYSTEM_SUSPENSION_CHANGED_EVENT } from '@/lib/system-suspension';
import { resolveScreenKeyFromPathname, trackScreenVisit } from '@/lib/visit-counter-client';
import { EpicQuickSearch } from '@/components/epic-search/EpicQuickSearch';
import { ShoutBox } from '@/components/shout-box/ShoutBox';
import { GameProvider, useGame } from '@/components/game/GameProvider';
import { PetHeaderWidget } from '@/components/game/PetHeaderWidget';
import { GameIntroPopup } from '@/components/game/GameIntroPopup';
import { GameNoelPopup } from '@/components/game/GameNoelPopup';
import { PetWalk } from '@/components/game/PetWalk';

interface SidebarContentProps {
  expanded: boolean;
  /** "Tạm dừng hệ thống" with the "Bản tin" exception, for a user below SUPERADMIN: only "Bản tin" (+ the avatar menu). */
  newsLetterOnly?: boolean;
  onNavigate?: () => void;
  /** The mobile drawer: no hover, level 3 opens inline. */
  drawer?: boolean;
  onOpenModal: (modal: NavModal) => void;
  onToggle?: () => void;
  /** Permission-matrix features whose "Xem" is unticked for the current role. */
  hiddenFeatureKeys: ReadonlySet<string>;
  /** Pending password-reset + inactive-registration tickets — drives the red dot on "Quản lý User". */
  pendingUserTicketsCount: number;
  /** The caches were built with an older configuration — red dot on "Nguồn dữ liệu" (SUPERADMIN, 2026-10-26). */
  cacheRebuildPending: boolean;
  role: UserRole | null;
}

/** "Bản tin" has a published article the viewer hasn't opened yet — red dot on its menu entry (owner 2026-11-06). */
const NEWS_LETTER_DOT_EVENTS = [NEWS_LETTER_READ_EVENT, NEWS_LETTER_CHANGED_EVENT] as const;
const USER_TICKETS_DOT_EVENTS = [PENDING_USER_TICKETS_CHANGED_EVENT] as const;
const NewsLetterUnreadContext = React.createContext(false);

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

/** public/Icon MB Bank - MBB - 100px.png */
const APP_ICON_SRC = '/Icon%20MB%20Bank%20-%20MBB%20-%20100px.png';

function SidebarContent({ cacheRebuildPending, drawer = false, expanded, hiddenFeatureKeys, newsLetterOnly = false, onNavigate, onOpenModal, onToggle, pendingUserTicketsCount, role }: SidebarContentProps) {
  const newsLetterUnread = React.useContext(NewsLetterUnreadContext);
  const gameEnabled = useGame()?.enabled === true;
  const navHidden = React.useMemo(
    () => (gameEnabled ? hiddenFeatureKeys : new Set([...hiddenFeatureKeys, GAME_NAV_KEY])),
    [gameEnabled, hiddenFeatureKeys],
  );
  const tree = visibleNavigation(NAVIGATION, { role, hiddenFeatureKeys: navHidden, newsLetterOnly });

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

      <SideNav
        tree={tree}
        variant={drawer ? 'drawer' : expanded ? 'expanded' : 'rail'}
        alerts={{ pendingUserTickets: pendingUserTicketsCount, cacheRebuildPending, newsLetterUnread }}
        onNavigate={onNavigate}
        onOpenModal={onOpenModal}
      />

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
  '/news-letter/new': ['SUPERADMIN', 'ADMIN'],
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
  for (const item of flattenNavigation(NAVIGATION)) {
    if (item.roles && item.href && !requiredRolesFor(item.href)) {
      console.warn(`[AppShell] "${item.label}" (${item.href}) declares roles but has no PAGE_ROLES entry — direct navigation to it won't be redirect-protected.`);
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
  try {
    const raw = window.localStorage.getItem(NAV_EXPANDED_KEY);
    if (raw === '1') return true;
    if (raw === '0') return false;
    return null;
  } catch {
    return null;
  }
}
function writeStoredNavExpanded(value: boolean): void {
  try {
    window.localStorage.setItem(NAV_EXPANDED_KEY, value ? '1' : '0');
  } catch {
    /* best-effort; ignoring storage failure only loses the preference for this reload */
  }
}

const NO_HIDDEN_FEATURES: ReadonlySet<string> = new Set();

function AppShellInner({ children }: AppShellProps) {
  const { items: epicHeaderWidgetItems } = useEpicHeaderWidgets();
  const [mobileNavigationOpen, setMobileNavigationOpen] = React.useState(false);
  // The stored choice is read after hydration (the server snapshot is null), so the first client render
  // matches the server markup. null = the user has never toggled: collapsed.
  const storedNavExpanded = React.useSyncExternalStore(subscribeToRoleCache, readStoredNavExpanded, () => null);
  const [navigationExpandedByUser, setNavigationExpandedByUser] = React.useState<boolean | null>(null);
  const desktopNavigationExpanded = navigationExpandedByUser ?? storedNavExpanded ?? false;
  const [appConfigOpen, setAppConfigOpen] = React.useState(false);
  const [systemAdminOpen, setSystemAdminOpen] = React.useState(false);
  const [systemAdminSection, setSystemAdminSection] = React.useState<string | undefined>(undefined);
  // "Tạm dừng hệ thống" is ON (from /api/auth/me): `restricted` = this user is below SUPERADMIN (only "Bản tin" is left).
  const [systemSuspension, setSystemSuspension] = React.useState<{ restricted: boolean } | null>(null);
  const suspensionRestricted = Boolean(systemSuspension?.restricted);
  const [blackListedEpicsOpen, setBlackListedEpicsOpen] = React.useState(false);
  const openNavigationModal = React.useCallback((modal: NavModal) => {
    if (modal === 'appConfig') setAppConfigOpen(true);
    else if (modal === 'systemAdmin') { setSystemAdminSection(undefined); setSystemAdminOpen(true); }
    else setBlackListedEpicsOpen(true);
  }, []);
  const [mustChangePassword, setMustChangePassword] = React.useState(false);
  const [role, setRole] = React.useState<UserRole | null>(null);
  // Username of the logged-in account (local part of their email) — QLDALÔ uses it to right-align own messages.
  const [currentUsername, setCurrentUsername] = React.useState('');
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
      .then((data: { hiddenFeatureKeys?: string[]; systemSuspension?: { restricted: boolean } | null; user?: { email?: string; mustChangePassword?: boolean; role: UserRole; viewAs?: { actorEmail?: string } | null } } | null) => {
        if (cancelled || !data?.user) return;
        setRole(data.user.role);
        setSystemSuspension(data.systemSuspension ?? null);
        setViewAsUsername(data.user.viewAs && data.user.email ? extractUsername(data.user.email) : null);
        // The real account's username: data.user.email is the viewed user's while in "View as" — read the actor's
        // email for that case (QLDALÔ is hidden under viewAs anyway, this just keeps the value sane).
        setCurrentUsername(data.user.viewAs?.actorEmail ? extractUsername(data.user.viewAs.actorEmail) : extractUsername(data.user.email ?? ''));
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
              drawer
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
      {/* "Shout box" (owner 2026-12-11, REQ-20261211-01) — hidden while "Xem dưới quyền" (viewAs). */}
      {role !== null && !suspensionRestricted && viewAsUsername === null && <ShoutBox role={role} username={currentUsername} />}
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
      {/* Góc Pet Noel "what's new" popup (REQ-20261209-02): from 06:00 10/12/2026 (server time), once per player. */}
      {!mustChangePassword && !suspensionRestricted && <GameNoelPopup />}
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
