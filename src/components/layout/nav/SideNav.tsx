'use client';

// Menu trái: hàng cấp 1, cấp 2 (panel bay khi thu gọn, xổ tại chỗ khi mở rộng) và cấp 3.
// Luật nhóm/thứ tự ở nav-model.ts, hẹn giờ rê chuột ở nav-menu-controller.ts.
import * as React from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CaretDown, CaretRight, CaretUp } from '@phosphor-icons/react';
import { Tooltip } from '@/components/ui/Tooltip';
import { CACHE_TAB_HREF } from '@/lib/cache-rebuild-status-client';
import { trackFeatureUsage } from '@/lib/usage-tracking';
import { cn } from '@/lib/utils';
import { createNavMenuController, type NavPointer } from './nav-menu-controller';
import {
  arrangeMenu,
  isCurrentPage,
  isOnTrail,
  nodeAlerts,
  placePanel,
  type NavAlertState,
  type NavModal,
  type NavNode,
  type Point,
} from './nav-model';

/** `rail` = collapsed desktop sidebar (icons only), `expanded` = desktop with names, `drawer` = mobile. */
export type SideNavVariant = 'drawer' | 'expanded' | 'rail';

export interface SideNavProps {
  alerts: NavAlertState;
  onNavigate?: () => void;
  onOpenModal: (modal: NavModal) => void;
  /** Already filtered for the signed-in user (visibleNavigation). */
  tree: readonly NavNode[];
  variant: SideNavVariant;
}

const FLYOUT_GAP = 4;
/** Panel padding + border: lines the first row of a panel up with the entry that opened it. */
const FLYOUT_TOP_OFFSET = 7;
const FOCUSABLE_ROW = '[data-nav-row]:not(:disabled)';

type Surface = 'panel' | 'sidebar';

interface NavRowProps extends Omit<React.HTMLAttributes<HTMLElement>, 'children'> {
  children: React.ReactNode;
  current?: boolean;
  /** `aria-expanded` of an entry that has a submenu. */
  expanded?: boolean;
  /** Keeps the hover look while the submenu this entry opened is showing. */
  highlighted?: boolean;
  href?: string;
  node: NavNode;
  rowKey: string;
  trail?: boolean;
}

function NavRow({ children, current, expanded, highlighted, href, node, rowKey, trail, ...rest }: NavRowProps) {
  const shared = {
    ...rest,
    'data-nav-id': rowKey,
    'data-nav-row': '',
    'data-open': highlighted || undefined,
    'data-trail': trail || undefined,
  };
  if (href && !node.disabled) {
    return <Link {...shared} href={href} aria-current={current ? 'page' : undefined}>{children}</Link>;
  }
  return <button {...shared} type="button" disabled={node.disabled} aria-expanded={expanded}>{children}</button>;
}

interface RowContentProps {
  alerts: string[];
  iconOnly?: boolean;
  level: 1 | 2 | 3;
  marker?: React.ReactNode;
  node: NavNode;
}

function RowContent({ alerts, iconOnly = false, level, marker, node }: RowContentProps) {
  const EntryIcon = node.icon;
  const dot = alerts.length > 0;
  return (
    <>
      <span className="relative inline-flex shrink-0">
        <EntryIcon className={level === 1 ? 'size-6' : 'size-4'} weight={level === 1 ? 'fill' : 'regular'} aria-hidden="true" />
        {iconOnly && dot && <span className="nav-dot absolute -right-1 -top-1" aria-hidden="true" />}
      </span>
      <span className={iconOnly ? 'sr-only' : 'min-w-0 flex-1 leading-tight'}>{node.label}</span>
      {!iconOnly && node.disabled && <span className="shrink-0 text-[11px] font-medium">Sắp có</span>}
      {!iconOnly && dot && <span className="nav-dot shrink-0" aria-hidden="true" />}
      {dot && <span className="sr-only"> ({alerts.join(', ')})</span>}
      {marker}
    </>
  );
}

interface NavFlyoutProps extends React.HTMLAttributes<HTMLDivElement> {
  getAnchor: () => Point | null;
  panelRef: React.RefObject<HTMLDivElement | null>;
}

/**
 * Portalled so the scrolling menu cannot clip it. A layout effect places it before the browser paints, so
 * it is never hidden while measured — under "reduce motion" hiding it would also stop focus() reaching it.
 */
function NavFlyout({ children, getAnchor, panelRef, ...rest }: NavFlyoutProps) {
  React.useLayoutEffect(() => {
    const panel = panelRef.current;
    const wanted = getAnchor();
    if (!panel || !wanted) return;
    const { height, width } = panel.getBoundingClientRect();
    const { left, top } = placePanel(wanted, { width, height }, { width: window.innerWidth, height: window.innerHeight });
    panel.style.left = `${left}px`;
    panel.style.top = `${top}px`;
  });

  return createPortal(
    <div {...rest} ref={panelRef} className="nav-panel" style={{ left: 0, top: 0 }} role="group">
      {children}
    </div>,
    document.body,
  );
}

/** Mouse and pen hover; a finger does not. */
function hover(enter: () => void, leave?: () => void) {
  return {
    onPointerEnter: (event: React.PointerEvent) => { if (event.pointerType !== 'touch') enter(); },
    onPointerLeave: (event: React.PointerEvent) => { if (event.pointerType !== 'touch') leave?.(); },
  };
}

function moveFocus(container: HTMLElement, step: 1 | -1): void {
  const rows = [...container.querySelectorAll<HTMLElement>(FOCUSABLE_ROW)];
  if (rows.length === 0) return;
  const index = rows.indexOf(document.activeElement as HTMLElement);
  rows[(index + step + rows.length) % rows.length]?.focus();
}

export function SideNav({ alerts, onNavigate, onOpenModal, tree, variant }: SideNavProps) {
  const pathname = usePathname();
  const uid = React.useId();
  const rootRef = React.useRef<HTMLElement>(null);
  const panelRef = React.useRef<HTMLDivElement>(null);
  const subPanelRef = React.useRef<HTMLDivElement>(null);
  const pointerRef = React.useRef<NavPointer>('mouse');
  const [controller] = React.useState(createNavMenuController);
  const { groupId, subId } = React.useSyncExternalStore(controller.subscribe, controller.getState, controller.getState);
  /** The user's own open/closed choice of the accordion, valid for the page it was made on. */
  const [accordion, setAccordion] = React.useState<{ pathname: string; groupId: string | null } | null>(null);
  const [drawerSubId, setDrawerSubId] = React.useState<string | null>(null);
  const [focusRequest, setFocusRequest] = React.useState<{ listId: string; seq: number } | null>(null);

  const rail = variant === 'rail';
  const drawer = variant === 'drawer';
  const rowKey = (id: string) => `${uid}${id}`;
  const findRow = (id: string) => document.querySelector<HTMLElement>(`[data-nav-id="${rowKey(id)}"]`);

  // Without a choice, the group holding the current page is open.
  const trailGroupId = tree.find((node) => isOnTrail(node, tree, pathname))?.id ?? null;
  const openGroupId = rail ? null : accordion?.pathname === pathname ? accordion.groupId : trailGroupId;
  const panelGroup = rail ? tree.find((node) => node.id === groupId && node.children) : undefined;
  const shownGroup = rail ? panelGroup : tree.find((node) => node.id === openGroupId);
  const subNode = drawer ? undefined : shownGroup?.children?.find((node) => node.id === subId && node.children);

  const focusFirst = (listId: string) => setFocusRequest((current) => ({ listId, seq: (current?.seq ?? 0) + 1 }));

  React.useEffect(() => {
    if (!focusRequest) return;
    document.querySelector<HTMLElement>(`[data-nav-list="${uid}${focusRequest.listId}"] ${FOCUSABLE_ROW}`)?.focus();
  }, [focusRequest, uid]);

  React.useEffect(() => { controller.closeAll(); }, [controller, pathname, variant]);
  React.useEffect(() => controller.dispose, [controller]);

  const anyPanelOpen = Boolean(groupId || subId);
  React.useEffect(() => {
    if (!anyPanelOpen) return undefined;
    const close = () => controller.closeAll();
    const closeOnOutsidePress = (event: PointerEvent) => {
      const inside = [rootRef, panelRef, subPanelRef].some((ref) => ref.current?.contains(event.target as Node));
      if (!inside) close();
    };
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') close(); };
    document.addEventListener('pointerdown', closeOnOutsidePress);
    window.addEventListener('keydown', closeOnEscape);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePress);
      window.removeEventListener('keydown', closeOnEscape);
      window.removeEventListener('resize', close);
    };
  }, [anyPanelOpen, controller]);

  const select = (node: NavNode) => {
    trackFeatureUsage();
    controller.closeAll();
    if (node.modal) onOpenModal(node.modal);
    onNavigate?.();
  };

  const toggleAccordion = (id: string | null) => {
    controller.closeAll();
    setDrawerSubId(null);
    setAccordion({ pathname, groupId: id });
  };

  // Enter and Space arrive as a click with `detail` 0: they open the submenu and move into it.
  const pressGroup = (node: NavNode, event: React.MouseEvent) => {
    const keyboard = event.detail === 0;
    if (rail) {
      if (!keyboard) {
        controller.pressGroup(node.id, pointerRef.current);
        return;
      }
      controller.openGroup(node.id);
      focusFirst(node.id);
      return;
    }
    const opening = openGroupId !== node.id;
    toggleAccordion(opening ? node.id : null);
    if (opening && keyboard) focusFirst(node.id);
  };

  const openGroupFromKeyboard = (node: NavNode) => {
    if (rail) controller.openGroup(node.id);
    else if (openGroupId !== node.id) toggleAccordion(node.id);
    focusFirst(node.id);
  };

  const openSubFromKeyboard = (node: NavNode) => {
    if (drawer) setDrawerSubId(node.id);
    else controller.openSub(node.id);
    focusFirst(node.id);
  };

  const pressSub = (node: NavNode, event: React.MouseEvent) => {
    if (event.detail === 0 && !(drawer && drawerSubId === node.id)) openSubFromKeyboard(node);
    else if (drawer) setDrawerSubId(drawerSubId === node.id ? null : node.id);
    else controller.pressParent(node.id, pointerRef.current);
  };

  const openOnArrowRight = (open: () => void) => (event: React.KeyboardEvent) => {
    if (event.key !== 'ArrowRight') return;
    event.preventDefault();
    open();
  };

  /** ← and Esc: close the deepest thing that is open and return focus to what opened it. */
  const closeOneLevel = (fromGroup: boolean): boolean => {
    const openSubId = drawer ? drawerSubId : subId;
    if (openSubId) {
      if (drawer) setDrawerSubId(null);
      else controller.closeSub();
      findRow(openSubId)?.focus();
      return true;
    }
    if (rail && groupId) {
      findRow(groupId)?.focus();
      controller.closeAll();
      return true;
    }
    if (fromGroup && openGroupId) {
      findRow(openGroupId)?.focus();
      toggleAccordion(null);
      return true;
    }
    return false;
  };

  const handleRootKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      moveFocus(event.currentTarget, event.key === 'ArrowDown' ? 1 : -1);
      return;
    }
    if (event.key !== 'ArrowLeft' && event.key !== 'Escape') return;
    const group = (event.target as HTMLElement).closest<HTMLElement>('[data-nav-group]');
    if (closeOneLevel(Boolean(openGroupId) && group?.dataset.navGroup === rowKey(openGroupId ?? ''))) {
      event.preventDefault();
      event.stopPropagation();
    }
  };

  const handlePanelKeyDown = (level: 'group' | 'sub') => (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      moveFocus(event.currentTarget, event.key === 'ArrowDown' ? 1 : -1);
    } else if (event.key === 'ArrowLeft' || event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeOneLevel(false);
    } else if (event.key === 'Tab') {
      // The panel sits at the end of <body>: go back to its opener so Tab continues from there.
      const openerId = level === 'sub' ? subId : groupId;
      if (openerId) findRow(openerId)?.focus();
      if (level === 'sub') controller.closeSub();
      else controller.closeAll();
    }
  };

  const hrefOf = (node: NavNode) => (node.href === '/' && alerts.cacheRebuildPending ? CACHE_TAB_HREF : node.href);

  const renderMenu = (nodes: readonly NavNode[], level: 2 | 3, surface: Surface): React.ReactNode => {
    const { normal, pinned } = arrangeMenu(nodes, 'alphabetical');
    return (
      <>
        {pinned.length > 0 && <ul className="space-y-0.5">{pinned.map((node) => renderEntry(node, level, surface))}</ul>}
        {pinned.length > 0 && normal.length > 0 && (
          <div className={surface === 'panel' ? 'nav-panel-divider' : 'nav-divider mx-2 my-1'} role="separator" />
        )}
        {normal.length > 0 && <ul className="space-y-0.5">{normal.map((node) => renderEntry(node, level, surface))}</ul>}
      </>
    );
  };

  const renderEntry = (node: NavNode, level: 2 | 3, surface: Surface): React.ReactNode => {
    const entryClassName = surface === 'panel' ? 'nav-panel-item' : 'nav-item nav-item-child';
    const entryAlerts = nodeAlerts(node, alerts);
    if (!node.children) {
      return (
        <li key={node.id}>
          <NavRow
            node={node}
            rowKey={rowKey(node.id)}
            href={node.href ? hrefOf(node) : undefined}
            current={isCurrentPage(node, pathname)}
            className={entryClassName}
            onClick={() => select(node)}
          >
            <RowContent node={node} level={level} alerts={entryAlerts} />
          </NavRow>
        </li>
      );
    }
    const open = drawer ? drawerSubId === node.id : subId === node.id;
    const Marker = !drawer ? CaretRight : open ? CaretUp : CaretDown;
    return (
      <li key={node.id}>
        <NavRow
          node={node}
          rowKey={rowKey(node.id)}
          trail={isOnTrail(node, tree, pathname)}
          expanded={open}
          highlighted={!drawer && open}
          className={entryClassName}
          onClick={(event) => pressSub(node, event)}
          onKeyDown={openOnArrowRight(() => openSubFromKeyboard(node))}
          {...(drawer ? {} : hover(() => controller.hoverParent(node.id), controller.leaveParent))}
        >
          <RowContent node={node} level={level} alerts={entryAlerts} marker={<Marker className="size-3.5 shrink-0" weight="bold" aria-hidden="true" />} />
        </NavRow>
        {drawer && open && (
          <div data-nav-list={rowKey(node.id)} className="pl-4">{renderMenu(node.children, 3, 'sidebar')}</div>
        )}
      </li>
    );
  };

  // Keyboard focus moving on to another level-1 entry leaves the open panel behind: close it.
  const closeForeignPanel = (id: string) => () => {
    if (rail && controller.getState().groupId && controller.getState().groupId !== id) controller.closeAll();
  };

  const renderTopEntry = (node: NavNode): React.ReactNode => {
    const entryAlerts = nodeAlerts(node, alerts);
    const rowClassName = cn('nav-item', rail ? 'justify-center px-2' : 'gap-3 px-3');
    if (!node.children) {
      return (
        <li key={node.id} onFocus={closeForeignPanel(node.id)} {...(rail ? hover(controller.hoverLeaf) : {})}>
          <Tooltip content={node.label} disabled={!rail}>
            <NavRow
              node={node}
              rowKey={rowKey(node.id)}
              href={node.href ? hrefOf(node) : undefined}
              current={isCurrentPage(node, pathname)}
              className={rowClassName}
              onClick={() => select(node)}
            >
              <RowContent node={node} level={1} alerts={entryAlerts} iconOnly={rail} />
            </NavRow>
          </Tooltip>
        </li>
      );
    }
    const open = rail ? groupId === node.id : openGroupId === node.id;
    const marker = rail
      ? <CaretRight className="absolute right-1 size-2.5 opacity-70" weight="bold" aria-hidden="true" />
      : open
        ? <CaretUp className="size-3.5 shrink-0" weight="bold" aria-hidden="true" />
        : <CaretDown className="size-3.5 shrink-0" weight="bold" aria-hidden="true" />;
    return (
      <li key={node.id} data-nav-group={rowKey(node.id)} className={cn(!rail && open && 'nav-group')} onFocus={closeForeignPanel(node.id)}>
        <NavRow
          node={node}
          rowKey={rowKey(node.id)}
          trail={isOnTrail(node, tree, pathname)}
          expanded={open}
          highlighted={rail && open}
          className={rowClassName}
          onClick={(event) => pressGroup(node, event)}
          onKeyDown={openOnArrowRight(() => openGroupFromKeyboard(node))}
          {...(rail ? hover(() => controller.hoverGroup(node.id), controller.leaveGroup) : {})}
        >
          <RowContent node={node} level={1} alerts={entryAlerts} iconOnly={rail} marker={marker} />
        </NavRow>
        {!rail && open && (
          <div data-nav-list={rowKey(node.id)} className="py-1 pl-4 pr-1">{renderMenu(node.children, 2, 'sidebar')}</div>
        )}
      </li>
    );
  };

  const level1 = arrangeMenu(tree, 'declared');

  return (
    <>
      <nav
        ref={rootRef}
        className="flex min-h-0 flex-1 flex-col pt-3"
        aria-label="Điều hướng chính"
        onKeyDown={handleRootKeyDown}
        onPointerDownCapture={(event) => { pointerRef.current = event.pointerType === 'touch' ? 'touch' : 'mouse'; }}
      >
        {level1.pinned.length > 0 && <ul className="shrink-0 space-y-1 px-2">{level1.pinned.map(renderTopEntry)}</ul>}
        {level1.pinned.length > 0 && level1.normal.length > 0 && <div className="nav-divider mx-3 my-2 shrink-0" role="separator" />}
        {/* A scroll moves the entry a panel belongs to, so the panel closes with it. */}
        <ul className="nav-scroll min-h-0 flex-1 space-y-1 overflow-y-auto px-2 pb-3" onScroll={controller.closeAll}>
          {level1.normal.map(renderTopEntry)}
        </ul>
      </nav>

      {panelGroup && (
        <NavFlyout
          key={panelGroup.id}
          panelRef={panelRef}
          aria-label={panelGroup.label}
          getAnchor={() => {
            const trigger = findRow(panelGroup.id);
            const root = rootRef.current;
            if (!trigger || !root) return null;
            return { left: root.getBoundingClientRect().right + FLYOUT_GAP, top: trigger.getBoundingClientRect().top - FLYOUT_TOP_OFFSET };
          }}
          onKeyDown={handlePanelKeyDown('group')}
          onPointerDownCapture={(event) => { pointerRef.current = event.pointerType === 'touch' ? 'touch' : 'mouse'; }}
          {...hover(controller.enterPanel, controller.leaveGroup)}
        >
          <p className="nav-panel-title">{panelGroup.label}</p>
          <div data-nav-list={rowKey(panelGroup.id)}>{renderMenu(panelGroup.children ?? [], 2, 'panel')}</div>
        </NavFlyout>
      )}

      {subNode && (
        <NavFlyout
          key={subNode.id}
          panelRef={subPanelRef}
          aria-label={subNode.label}
          getAnchor={() => {
            const trigger = findRow(subNode.id);
            const edge = rail ? panelRef.current : rootRef.current;
            if (!trigger || !edge) return null;
            return { left: edge.getBoundingClientRect().right + FLYOUT_GAP, top: trigger.getBoundingClientRect().top - FLYOUT_TOP_OFFSET };
          }}
          onKeyDown={handlePanelKeyDown('sub')}
          {...hover(controller.enterSubPanel, controller.leaveSubPanel)}
        >
          <div data-nav-list={rowKey(subNode.id)}>{renderMenu(subNode.children ?? [], 3, 'panel')}</div>
        </NavFlyout>
      )}
    </>
  );
}
