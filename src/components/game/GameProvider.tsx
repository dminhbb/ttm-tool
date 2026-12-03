'use client';

import * as React from 'react';
import { usePathname } from 'next/navigation';
import { showToast } from '@/components/ui/Toast';
import type { AvatarView, GameAction, GameDevCommand, GameStateResponse, PetView } from '@/modules/game/contract';
import { gameApi } from './game-api';
import { changesAvatar, eventToast } from './game-texts';
import { HatchModal } from './HatchModal';
import './game.css';

const HEARTBEAT_MS = 30_000;
const ACTIVITY_WINDOW_MS = 60_000;
const AVATAR_TTL_MS = 5 * 60_000;

export interface GameContextValue {
  /** null while unknown (first load); false when the game is off, signed out or "Xem dưới quyền". */
  enabled: boolean | null;
  state: GameStateResponse | null;
  /** Returns an error message, or null on success. */
  act: (a: GameAction) => Promise<string | null>;
  dev: (c: GameDevCommand) => Promise<string | null>;
  refresh: () => Promise<void>;
  avatarOf: (userId: number) => AvatarView | undefined;
  requestAvatar: (userId: number) => void;
  hatchQueue: PetView[];
  popHatch: () => void;
  /** Pets that just levelled up, for the evolve animation. */
  evolving: string[];
  /** "Dắt pet đi dạo trên màn hình" (BRD 5.2c), saved in this browser. */
  walkOn: boolean;
  setWalkOn: (value: boolean) => void;
}

const WALK_KEY = 'ttm-game-pet:walk';

const GameContext = React.createContext<GameContextValue | null>(null);

/** Safe outside the provider: then the game simply looks "off". */
export function useGame(): GameContextValue | null {
  return React.useContext(GameContext);
}

export function GameProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [enabled, setEnabled] = React.useState<boolean | null>(null);
  const [state, setState] = React.useState<GameStateResponse | null>(null);
  const [hatchQueue, setHatchQueue] = React.useState<PetView[]>([]);
  const [evolving, setEvolving] = React.useState<string[]>([]);
  const [avatars, setAvatars] = React.useState<Map<number, { view: AvatarView; at: number }>>(new Map());
  const requested = React.useRef(new Set<number>());
  const pending = React.useRef(new Set<number>());
  const flushTimer = React.useRef<number | null>(null);
  const lastInteraction = React.useRef(0);
  const [walkOn, setWalkOnState] = React.useState(true);
  React.useEffect(() => {
    void Promise.resolve().then(() => setWalkOnState(window.localStorage.getItem(WALK_KEY) !== 'off'));
  }, []);
  const setWalkOn = React.useCallback((value: boolean) => {
    setWalkOnState(value);
    window.localStorage.setItem(WALK_KEY, value ? 'on' : 'off');
  }, []);

  const flushAvatars = React.useCallback(async (ids: number[]) => {
    for (let i = 0; i < ids.length; i += 100) {
      const r = await gameApi.avatars(ids.slice(i, i + 100));
      if (!r.ok) return;
      const at = Date.now();
      setAvatars((prev) => {
        const next = new Map(prev);
        for (const v of r.data.avatars) next.set(v.userId, { view: v, at });
        return next;
      });
    }
  }, []);

  const requestAvatar = React.useCallback((userId: number) => {
    if (!Number.isInteger(userId) || userId <= 0) return;
    requested.current.add(userId);
    pending.current.add(userId);
    if (flushTimer.current !== null) return;
    flushTimer.current = window.setTimeout(() => {
      flushTimer.current = null;
      const ids = [...pending.current];
      pending.current.clear();
      void flushAvatars(ids);
    }, 60);
  }, [flushAvatars]);

  const refreshAllAvatars = React.useCallback(() => {
    if (requested.current.size > 0) void flushAvatars([...requested.current]);
  }, [flushAvatars]);

  const apply = React.useCallback((next: GameStateResponse) => {
    setEnabled(true);
    setState(next);
    if (next.events.length === 0) return;
    const hatches: PetView[] = [];
    const evolved: string[] = [];
    for (const e of next.events) {
      if (e.type === 'hatch') hatches.push(e.pet);
      if (e.type === 'level_up') evolved.push(e.pet.id);
      const text = eventToast(e);
      if (text) showToast(text, 5000);
    }
    if (hatches.length) setHatchQueue((q) => [...q, ...hatches]);
    if (evolved.length) {
      setEvolving((v) => [...v, ...evolved]);
      window.setTimeout(() => setEvolving((v) => v.filter((id) => !evolved.includes(id))), 1400);
    }
    if (next.events.some(changesAvatar)) refreshAllAvatars();
  }, [refreshAllAvatars]);

  const refresh = React.useCallback(async () => {
    const r = await gameApi.state();
    if (r.ok) apply(r.data);
    else if (r.off) { setEnabled(false); setState(null); }
  }, [apply]);

  // (Re)check after navigation while the game is not known to be on (e.g. right after signing in).
  React.useEffect(() => {
    if (enabled !== true) void Promise.resolve().then(refresh);
  }, [pathname, enabled, refresh]);

  const act = React.useCallback(async (a: GameAction) => {
    const r = await gameApi.action(a);
    if (!r.ok) return r.error;
    apply(r.data);
    if (a.action === 'equip' || a.action === 'useOriginalAvatar' || a.action === 'rename' || a.action === 'useMeat') refreshAllAvatars();
    return null;
  }, [apply, refreshAllAvatars]);

  const dev = React.useCallback(async (c: GameDevCommand) => {
    const r = await gameApi.dev(c);
    if (!r.ok) return r.error;
    apply(r.data);
    refreshAllAvatars();
    return null;
  }, [apply, refreshAllAvatars]);

  // Heartbeat (BR-04..BR-06): the tab reports "visible" and "had an interaction"; the server counts the time.
  React.useEffect(() => {
    if (enabled !== true) return undefined;
    const mark = () => { lastInteraction.current = Date.now(); };
    mark();
    const evts = ['mousemove', 'keydown', 'scroll', 'pointerdown'] as const;
    evts.forEach((e) => window.addEventListener(e, mark, { passive: true }));
    const id = window.setInterval(async () => {
      const visible = document.visibilityState === 'visible';
      if (!visible) return;
      const r = await gameApi.heartbeat(visible, Date.now() - lastInteraction.current < ACTIVITY_WINDOW_MS);
      if (r.ok) apply(r.data);
      else if (r.off) setEnabled(false);
    }, HEARTBEAT_MS);
    return () => {
      window.clearInterval(id);
      evts.forEach((e) => window.removeEventListener(e, mark));
    };
  }, [enabled, apply]);

  // Avatars are refreshed every few minutes so colleagues' pets level up on screen too.
  React.useEffect(() => {
    if (enabled !== true) return undefined;
    const id = window.setInterval(refreshAllAvatars, AVATAR_TTL_MS);
    return () => window.clearInterval(id);
  }, [enabled, refreshAllAvatars]);

  const value = React.useMemo<GameContextValue>(() => ({
    enabled,
    state,
    act,
    dev,
    refresh,
    avatarOf: (userId) => avatars.get(userId)?.view,
    requestAvatar,
    hatchQueue,
    popHatch: () => setHatchQueue((q) => q.slice(1)),
    evolving,
    walkOn,
    setWalkOn,
  }), [enabled, state, act, dev, refresh, avatars, requestAvatar, hatchQueue, evolving, walkOn, setWalkOn]);

  return (
    <GameContext.Provider value={value}>
      {children}
      <HatchModal />
    </GameContext.Provider>
  );
}
