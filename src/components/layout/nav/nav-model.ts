// Luật của menu trái, không phụ thuộc React hay DOM (spec 2026-12-03-left-nav-design.md).
import type { Icon } from '@phosphor-icons/react';
import type { UserRole } from '@/lib/auth-types';
import { NEWS_LETTER_PATH } from '@/lib/system-suspension';

/** Entries that open a popup (rendered once by AppShell) instead of navigating. */
export type NavModal = 'appConfig' | 'blackListedEpics' | 'systemAdmin';

export interface NavNode {
  /** Unique in the whole tree — a pinned level-1 entry and its copy inside a group have their own ids. */
  id: string;
  label: string;
  icon: Icon;
  href?: string;
  modal?: NavModal;
  disabled?: boolean;
  /** Shown in the top group of its menu, above the divider. */
  pinned?: boolean;
  /** `permission_features.feature_key`: unticking "Xem" for a role hides the entry — on top of `roles`, never instead. */
  featureKey?: string;
  /** Omitted = every authenticated role. */
  roles?: readonly UserRole[];
  children?: readonly NavNode[];
}

export interface NavAccess {
  role: UserRole | null;
  hiddenFeatureKeys: ReadonlySet<string>;
  /** "Tạm dừng hệ thống" with the "Bản tin" exception: nothing but "Bản tin". */
  newsLetterOnly?: boolean;
}

/** What the red dots are about. */
export interface NavAlertState {
  pendingUserTickets: number;
  cacheRebuildPending: boolean;
  newsLetterUnread: boolean;
}

export interface ArrangedMenu {
  pinned: NavNode[];
  normal: NavNode[];
}

export interface Point {
  left: number;
  top: number;
}

export interface Size {
  width: number;
  height: number;
}

const PANEL_VIEWPORT_MARGIN = 8;

/** Screens whose sub-pages still belong to their menu entry. */
const SUB_PAGE_PREFIX: Record<string, string> = {
  '/': '/data-review/',
  '/news-letter': '/news-letter/',
};

/** Role and permission-matrix gates at every level; a parent with no visible child disappears. */
export function visibleNavigation(nodes: readonly NavNode[], access: NavAccess): NavNode[] {
  return nodes.flatMap((node): NavNode[] => {
    const roleAllowed = !node.roles || (access.role !== null && node.roles.includes(access.role));
    if (!roleAllowed || (node.featureKey && access.hiddenFeatureKeys.has(node.featureKey))) return [];
    if (node.children) {
      const children = visibleNavigation(node.children, access);
      return children.length > 0 ? [{ ...node, children }] : [];
    }
    return access.newsLetterOnly && node.href !== NEWS_LETTER_PATH ? [] : [node];
  });
}

/** The two groups of one menu. Level 1 keeps the declared order; levels 2 and 3 are A-Z by their shown name. */
export function arrangeMenu(nodes: readonly NavNode[], order: 'declared' | 'alphabetical'): ArrangedMenu {
  const ordered = order === 'alphabetical' ? [...nodes].sort((a, b) => a.label.localeCompare(b.label, 'vi')) : nodes;
  return { pinned: ordered.filter((node) => node.pinned), normal: ordered.filter((node) => !node.pinned) };
}

export function flattenNavigation(nodes: readonly NavNode[]): NavNode[] {
  return nodes.flatMap((node) => [node, ...flattenNavigation(node.children ?? [])]);
}

export function isCurrentPage(node: NavNode, pathname: string): boolean {
  if (!node.href) return false;
  if (pathname === node.href) return true;
  const prefix = SUB_PAGE_PREFIX[node.href];
  return prefix !== undefined && pathname.startsWith(prefix);
}

/**
 * Whether a group gets the "you are in here" bar. When the page has its own pinned level-1 entry, that
 * entry says where the user is, so the groups holding a copy of it stay unmarked.
 */
export function isOnTrail(node: NavNode, tree: readonly NavNode[], pathname: string): boolean {
  if (!node.children) return false;
  if (tree.some((top) => top.pinned && isCurrentPage(top, pathname))) return false;
  return flattenNavigation(node.children).some((child) => isCurrentPage(child, pathname));
}

function ownAlert(node: NavNode, alerts: NavAlertState): string | null {
  if (node.href === '/admin/users' && alerts.pendingUserTickets > 0) return 'có ticket đang chờ xử lý';
  if (node.href === '/' && alerts.cacheRebuildPending) return 'cần tạo lại cache';
  if (node.href === NEWS_LETTER_PATH && alerts.newsLetterUnread) return 'có bài viết mới chưa đọc';
  return null;
}

/** Reasons for the red dot of an entry: its own and those of everything under it. Empty = no dot. */
export function nodeAlerts(node: NavNode, alerts: NavAlertState): string[] {
  const reasons = flattenNavigation([node]).map((candidate) => ownAlert(candidate, alerts));
  return [...new Set(reasons.filter((reason): reason is string => reason !== null))];
}

/** Keeps a floating panel inside the viewport; one taller than it sticks to the top and scrolls inside. */
export function placePanel(wanted: Point, panel: Size, viewport: Size): Point {
  const clamp = (value: number, max: number) => Math.max(PANEL_VIEWPORT_MARGIN, Math.min(value, max));
  return {
    left: clamp(wanted.left, viewport.width - panel.width - PANEL_VIEWPORT_MARGIN),
    top: clamp(wanted.top, viewport.height - panel.height - PANEL_VIEWPORT_MARGIN),
  };
}
