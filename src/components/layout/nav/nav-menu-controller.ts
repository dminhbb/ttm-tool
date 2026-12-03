// Panel nào của menu trái đang mở, và hẹn giờ rê chuột. Không phụ thuộc React hay DOM.

export const GROUP_OPEN_DELAY = 120;
export const GROUP_CLOSE_DELAY = 300;
export const SUB_OPEN_DELAY = 80;
/** Long enough to move diagonally from a parent entry down to the last entry of its panel. */
export const SUB_CLOSE_DELAY = 280;

/** Touch has no hover: a second tap closes what the first one opened. A second mouse click does not. */
export type NavPointer = 'mouse' | 'touch';

export interface NavMenuState {
  /** Level-2 panel of the collapsed sidebar. */
  groupId: string | null;
  /** Level-3 panel. */
  subId: string | null;
}

type TimerName = 'groupOpen' | 'groupClose' | 'subOpen' | 'subClose';

const CLOSED: NavMenuState = { groupId: null, subId: null };

export function createNavMenuController() {
  let state = CLOSED;
  const listeners = new Set<() => void>();
  const timers = new Map<TimerName, ReturnType<typeof setTimeout>>();

  const cancel = (...names: TimerName[]) => {
    for (const name of names) {
      clearTimeout(timers.get(name));
      timers.delete(name);
    }
  };
  const cancelAll = () => cancel('groupOpen', 'groupClose', 'subOpen', 'subClose');
  const schedule = (name: TimerName, delay: number, run: () => void) => {
    cancel(name);
    timers.set(name, setTimeout(() => { timers.delete(name); run(); }, delay));
  };
  const setState = (next: NavMenuState) => {
    if (next.groupId === state.groupId && next.subId === state.subId) return;
    state = next;
    for (const listener of listeners) listener();
  };

  const closeAll = () => {
    cancelAll();
    setState(CLOSED);
  };
  const openGroup = (id: string) => {
    cancelAll();
    setState({ groupId: id, subId: state.groupId === id ? state.subId : null });
  };
  const openSub = (id: string) => {
    cancel('subOpen', 'subClose', 'groupClose');
    setState({ groupId: state.groupId, subId: id });
  };
  const closeSub = () => {
    cancel('subOpen', 'subClose');
    setState({ groupId: state.groupId, subId: null });
  };

  return {
    getState: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    dispose: cancelAll,
    closeAll,
    closeSub,
    openGroup,
    openSub,

    // Level-1 entries (collapsed sidebar).
    hoverGroup: (id: string) => {
      if (state.groupId === id) cancel('groupOpen', 'groupClose');
      else schedule('groupOpen', GROUP_OPEN_DELAY, () => openGroup(id));
    },
    /** The pointer left a level-1 group or the level-2 panel. */
    leaveGroup: () => {
      cancel('groupOpen');
      if (state.groupId) schedule('groupClose', GROUP_CLOSE_DELAY, closeAll);
    },
    /** The pointer is on a level-1 entry without a submenu. */
    hoverLeaf: closeAll,
    enterPanel: () => cancel('groupOpen', 'groupClose'),
    pressGroup: (id: string, pointer: NavPointer) => {
      if (pointer === 'touch' && state.groupId === id) closeAll();
      else openGroup(id);
    },

    // The level-2 entry that has a level-3 panel.
    hoverParent: (id: string) => {
      cancel('subClose', 'groupClose');
      if (state.subId !== id) schedule('subOpen', SUB_OPEN_DELAY, () => openSub(id));
    },
    leaveParent: () => {
      cancel('subOpen');
      if (state.subId) schedule('subClose', SUB_CLOSE_DELAY, closeSub);
    },
    enterSubPanel: () => cancel('subOpen', 'subClose', 'groupClose'),
    leaveSubPanel: () => {
      if (state.subId) schedule('subClose', SUB_CLOSE_DELAY, closeSub);
      if (state.groupId) schedule('groupClose', GROUP_CLOSE_DELAY, closeAll);
    },
    pressParent: (id: string, pointer: NavPointer) => {
      if (pointer === 'touch' && state.subId === id) closeSub();
      else openSub(id);
    },
  };
}

export type NavMenuController = ReturnType<typeof createNavMenuController>;
