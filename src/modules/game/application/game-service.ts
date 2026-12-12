/**
 * Use cases of the "Góc Pet" game (REQ-20261201-01). Every function takes its dependencies (store, clock,
 * calendar, user names) so it runs the same against the in-memory store in tests and Postgres in UAT.
 * Day close is lazy and idempotent (BR-10): each call first catches the player up to "today".
 */
import { heartbeatCredit } from '../domain/activity';
import { resolveAvatar } from '../domain/avatar';
import { isWorkday, type WorkCalendar } from '../domain/calendar';
import { addDays, type IsoDate } from '../domain/dates';
import {
  activityOn, addActivity, canBeAvatar, catchUp, clearEgg, createPlayer, currentLoginStreak, drawTarot, eggBlockReason, equipPet,
  feedPet, freezePet, markIntroSeen, raisingPet, recordLogin, renamePet, setUseOriginalAvatar, shouldShowIntro, startEgg,
  unfreezePet, upgradeLegacyState, useMeat, type EngineContext,
} from '../domain/engine';
import {
  DEFAULT_FEED_PREFS, PUBLIC_FEED_TYPES, unreadCount, visibleFeed, type FeedPrefs,
} from '../domain/feed';
import {
  attachNoelItem, currentNoelStreak, drawNoel, isNoelOpen, markNoelPopupSeen, noelOf, shouldShowNoelPopup, type ForcedNoelDraw,
} from '../domain/noel';
import { claimOwnerGifts } from '../domain/owner-gifts';
import { openPairOf, partnerOf, type PairRecord } from '../domain/pairing';
import { createRng, shuffledIndexes } from '../domain/rng';
import { TAROT_CARDS } from '../domain/tarot';
import type { ActionResult, GameEvent, PetSnapshot, PlayerState } from '../domain/types';
import type {
  AvatarView, GameAction, GameDevCommand, GameFeedCommand, GameFeedResponse, GameStateResponse, GameUiEvent, GameZooResponse,
} from '../contract';
import { GameError, cfg, context, forcedNoelDrawsFor, ownerGiftsFor, publish, type GameDeps } from './game-support';
import type { PlayerRecord } from './game-store';
import { processDuePairs } from './pair-service';

export { GameError, type GameDeps };

type Action = (state: PlayerState, today: IsoDate, ctx: EngineContext) => ActionResult;

const FEED_LIMIT = 120;

function petView(p: PetSnapshot) {
  return { id: p.id, name: p.name, species: p.species, variant: p.variant, level: p.level };
}

/** Engine events the owner should see right away (toasts, hatch show). */
export function toUiEvents(events: GameEvent[]): GameUiEvent[] {
  const out: GameUiEvent[] = [];
  for (const e of events) {
    switch (e.type) {
      case 'day_valid': out.push({ type: 'day_valid' }); break;
      case 'egg_started': out.push({ type: 'egg_started' }); break;
      case 'egg_spoiled': out.push({ type: 'egg_spoiled', rottenEggs: e.rottenEggs }); break;
      case 'egg_shielded': out.push({ type: 'egg_shielded' }); break;
      case 'hatch': out.push({ type: 'hatch', pet: petView(e.pet) }); break;
      case 'level_up': out.push({ type: 'level_up', pet: petView(e.pet), level: e.level }); break;
      case 'pet_hungry': out.push({ type: 'pet_hungry', pet: petView(e.pet) }); break;
      case 'pet_away': out.push({ type: 'pet_away', pet: petView(e.pet) }); break;
      case 'pet_returned': out.push({ type: 'pet_returned', pet: petView(e.pet) }); break;
      case 'pet_frozen': out.push({ type: 'pet_frozen', pet: petView(e.pet) }); break;
      case 'pet_unfrozen': out.push({ type: 'pet_unfrozen', pet: petView(e.pet) }); break;
      case 'pet_dead': out.push({ type: 'pet_dead', pet: petView(e.pet), reason: e.reason }); break;
      case 'tarot_ticket': if (!e.wasted) out.push({ type: 'tarot_ticket' }); break;
      case 'buff_expired': out.push({ type: 'buff_expired', buff: e.buff }); break;
      case 'noel_ticket': if (!e.wasted) out.push({ type: 'noel_ticket' }); break;
      case 'noel_drawn': out.push({ type: 'noel_drawn', item: e.item, outcome: e.outcome }); break;
      case 'noel_expired': out.push({ type: 'noel_expired' }); break;
      case 'pet_born': out.push({ type: 'pet_born', pet: petView(e.pet), gifted: e.gifted }); break;
      case 'pair_birth_skipped': out.push({ type: 'pair_birth_skipped' }); break;
      default: break;
    }
  }
  return out;
}

interface Mutation {
  record: PlayerRecord;
  events: GameEvent[];
  error: string | null;
}

/** Catch the player up, then run `step` on the record (which may also update the heartbeat stamp). */
async function mutate(
  deps: GameDeps,
  userId: string,
  step: (record: PlayerRecord, today: IsoDate, ctx: EngineContext) => { record: PlayerRecord; result: ActionResult | null },
): Promise<Mutation> {
  const ctx = await context(deps);
  const today = deps.today();
  const outcome = await deps.store.mutatePlayer<Mutation>(userId, (current) => {
    const base: PlayerRecord = current ?? { state: createPlayer(userId, today), lastHeartbeatAt: null };
    const caught = catchUp(upgradeLegacyState(base.state), today, ctx);
    const record: PlayerRecord = { ...base, state: caught.state };
    const { record: next, result } = step(record, today, ctx);
    if (result && !result.ok) return { record, result: { record, events: caught.events, error: result.error } };
    const state = result?.ok ? result.state : next.state;
    return {
      record: { ...next, state },
      result: { record: { ...next, state }, events: [...caught.events, ...(result?.ok ? result.events : [])], error: null },
    };
  });
  await publish(deps, userId, outcome.events);
  return outcome;
}

async function stateResponse(deps: GameDeps, userId: string, m: Mutation, openPairs?: PairRecord[]): Promise<GameStateResponse> {
  const ctx = await context(deps);
  const today = deps.today();
  const s = m.record.state;
  const act = activityOn(s, today);
  const noel = noelOf(s);
  const pairs = openPairs ?? await deps.store.listOpenPairs();
  const prefs = (await deps.store.getPrefs(userId)) ?? DEFAULT_FEED_PREFS;
  const feed = await deps.store.listFeedFor(userId, addDays(today, -cfg(deps).feedRetentionDays), FEED_LIMIT);
  return {
    userId: Number(userId),
    today,
    isWorkday: isWorkday(today, ctx.calendar),
    minutesToday: Math.floor(act.activeSeconds / 60),
    validToday: isWorkday(today, ctx.calendar) && act.activeSeconds >= ctx.config.validMinutes * 60,
    egg: s.egg,
    pets: s.pets,
    memorial: s.memorial,
    rottenEggs: s.rottenEggs,
    equippedPetId: s.equippedPetId,
    useOriginalAvatar: s.useOriginalAvatar,
    unreadFeed: unreadCount(feed, userId, prefs),
    buffs: s.buffs.filter((b) => b.expiresOn >= today),
    tarot: {
      streak: currentLoginStreak(s, today, ctx.calendar),
      streakDays: ctx.config.tarotStreakDays,
      ticket: s.ticket ? { grantedOn: s.ticket.grantedOn, cards: s.ticket.deckOrder.length } : null,
      draws: s.draws.slice(0, 10),
      collection: s.collection,
    },
    showIntro: shouldShowIntro(s, deps.nowMs(), ctx.config),
    showNoelPopup: shouldShowNoelPopup(s, deps.nowMs(), today, ctx.config, shouldShowIntro(s, deps.nowMs(), ctx.config)),
    noel: {
      open: isNoelOpen(today, ctx.config),
      startOn: ctx.config.noel.startOn,
      endOn: ctx.config.noel.endOn,
      // A streak whose last login is older than the previous working day is broken, like the Tarot streak.
      streak: currentNoelStreak(s, today, ctx.calendar),
      streakDays: ctx.config.noel.streakDays,
      ticket: noel.ticket,
      prize: noel.prize,
      draws: noel.draws.slice(0, 10),
    },
    incomingPairRequests: pairs.filter((p) => p.status === 'pending' && p.targetId === userId).length,
    events: toUiEvents(m.events),
    devTools: deps.devTools,
  };
}

const actionStep = (action: Action) => (record: PlayerRecord, today: IsoDate, ctx: EngineContext) => ({
  record,
  result: action(record.state, today, ctx),
});

/** GET /api/game/state: opening TTM counts as a login for the day (Tarot streak, phase 2). */
export async function getGameState(deps: GameDeps, userId: string): Promise<GameStateResponse> {
  const pairs = await processDuePairs(deps);
  const gifts = await ownerGiftsFor(deps, userId);
  const m = await mutate(deps, userId, actionStep((s, d, c) => {
    const login = recordLogin(s, d, c);
    if (!login.ok || gifts.length === 0) return login;
    // Owner gifts (REQ-20261210-02) are given at login, after the welcome Noel ticket.
    const gifted = claimOwnerGifts(login.state, gifts, d, deps.nowMs(), c);
    return gifted.ok ? { ok: true, state: gifted.state, events: [...login.events, ...gifted.events] } : login;
  }));
  return stateResponse(deps, userId, m, pairs);
}

export interface HeartbeatInput {
  visible: boolean;
  /** The tab saw a mouse / key / scroll interaction in the last activity window. */
  active: boolean;
}

/** POST /api/game/heartbeat. The server decides how many seconds to credit (BR-04..BR-07). */
export async function recordHeartbeat(deps: GameDeps, userId: string, input: HeartbeatInput): Promise<GameStateResponse> {
  const now = deps.nowMs();
  const config = cfg(deps);
  const pairs = await processDuePairs(deps);
  const m = await mutate(deps, userId, (record, today, ctx) => {
    const credit = heartbeatCredit({
      elapsedMs: record.lastHeartbeatAt === null ? config.heartbeatSeconds * 1000 : now - record.lastHeartbeatAt,
      msSinceInteraction: input.active ? 0 : Number.POSITIVE_INFINITY,
      tabVisible: input.visible,
    }, config);
    if (credit <= 0) return { record, result: recordLogin(record.state, today, ctx) };
    return { record: { ...record, lastHeartbeatAt: now }, result: addActivity(record.state, today, credit, ctx) };
  });
  return stateResponse(deps, userId, m, pairs);
}

function actionFor(a: GameAction, forcedNoel: readonly ForcedNoelDraw[] = []): Action {
  switch (a.action) {
    case 'startEgg': return (s, d, c) => startEgg(s, d, c);
    case 'restartEgg': return (s, d, c) => {
      const cleared = clearEgg(s);
      return cleared.ok ? startEgg(cleared.state, d, c) : cleared;
    };
    case 'feed': return (s, d, c) => feedPet(s, a.petId, d, c);
    case 'rename': return (s, _d, c) => renamePet(s, a.petId, a.name, c);
    case 'equip': return (s) => equipPet(s, a.petId);
    case 'useOriginalAvatar': return (s) => setUseOriginalAvatar(s, a.value);
    case 'drawTarot': return (s, d, c) => drawTarot(s, a.position, a.topic, d, c);
    case 'useMeat': return (s, d, c) => useMeat(s, a.petId, d, c);
    case 'freeze': return (s, d, c) => freezePet(s, a.petId, d, c);
    case 'unfreeze': return (s, d, c) => unfreezePet(s, a.petId, d, c);
    case 'dismissIntro': return (s, d) => markIntroSeen(s, d);
    case 'drawNoel': return (s, d, c) => drawNoel(s, d, c, forcedNoel);
    case 'attachNoel': return (s, d, c) => attachNoelItem(s, a.petId, d, c);
    case 'dismissNoelPopup': return (s, d) => markNoelPopupSeen(s, d);
    default: {
      const never: never = a;
      throw new GameError(`Thao tác không hợp lệ: ${JSON.stringify(never)}`);
    }
  }
}

/** POST /api/game/actions. Throws GameError with a Vietnamese message when a rule refuses it. */
export async function runGameAction(deps: GameDeps, userId: string, action: GameAction): Promise<GameStateResponse> {
  const forced = action.action === 'drawNoel' ? await forcedNoelDrawsFor(deps, userId) : [];
  const m = await mutate(deps, userId, actionStep(actionFor(action, forced)));
  if (m.error) throw new GameError(m.error);
  return stateResponse(deps, userId, m);
}

/** GET /api/game/avatars: what every avatar in TTM should show. Players are caught up in memory only. */
export async function getAvatars(deps: GameDeps, userIds: number[]): Promise<AvatarView[]> {
  const ctx = await context(deps);
  const today = deps.today();
  const states = await deps.store.getPlayers(userIds.map(String));
  return userIds.map((userId) => {
    const stored = states.get(String(userId));
    const view = resolveAvatar(stored ? catchUp(upgradeLegacyState(stored), today, ctx).state : undefined, ctx.config);
    if (view.kind === 'original') return { userId, kind: 'original', away: view.away };
    return {
      userId, kind: 'pet', species: view.pet.species, variant: view.pet.variant, level: view.level, mood: view.mood,
      legendary: view.legendary, petName: view.pet.name,
    };
  });
}

const ZOO_PLAYERS = 300;

/** GET /api/game/zoo: pets at home or frozen of the most recently active players (away and dead pets stay off the lawn). */
export async function getZoo(deps: GameDeps, viewerId: string): Promise<GameZooResponse> {
  const ctx = await context(deps);
  const today = deps.today();
  const open = await processDuePairs(deps);
  const states = await deps.store.listPlayers(ZOO_PLAYERS);
  const names = await deps.userNames([...states.keys()].map(Number));
  // A pair's partner may be outside the most recent players: load them too, to know whether they own the sleigh.
  const partnerIds = [...new Set(open.filter((p) => p.status === 'active').flatMap((p) => [p.requesterId, p.targetId]))].filter((id) => !states.has(id));
  const extra = partnerIds.length > 0 ? await deps.store.getPlayers(partnerIds) : new Map<string, PlayerState>();
  const current = new Map<string, PlayerState>();
  for (const [id, stored] of [...states, ...extra]) current.set(id, catchUp(upgradeLegacyState(stored), today, ctx).state);
  const residents: GameZooResponse['residents'] = [];
  for (const id of states.keys()) {
    const s = current.get(id) as PlayerState;
    for (const pet of s.pets.filter(canBeAvatar).sort((a, b) => a.seq - b.seq)) {
      const pair = openPairOf(open, id, pet.id);
      const partner = pair?.status === 'active' ? partnerOf(pair, id) : null;
      const partnerPet = partner ? current.get(partner.userId)?.pets.find((p) => p.id === partner.petId) ?? null : null;
      const together = pair !== null && partnerPet !== null;
      residents.push({
        petId: pet.id, name: pet.name, species: pet.species, variant: pet.variant, level: pet.level,
        mood: pet.status === 'hungry' ? 'hungry' : 'happy', frozen: pet.status === 'frozen', ownerId: Number(id),
        ownerName: id === viewerId ? 'Bạn' : names.get(Number(id)) ?? 'Đồng nghiệp', mine: id === viewerId,
        noelItems: pet.noelItems ?? [],
        pairId: together ? pair.id : null,
        partnerPetId: together && partner ? partner.petId : null,
        rideSleigh: (pet.noelItems ?? []).includes('sleigh') || (partnerPet?.noelItems ?? []).includes('sleigh'),
        pairBusy: pair !== null,
      });
    }
  }
  return { residents };
}

/** GET /api/game/feed */
export async function getFeed(deps: GameDeps, viewerId: string): Promise<GameFeedResponse> {
  const today = deps.today();
  const prefs = (await deps.store.getPrefs(viewerId)) ?? DEFAULT_FEED_PREFS;
  const raw = await deps.store.listFeedFor(viewerId, addDays(today, -cfg(deps).feedRetentionDays), FEED_LIMIT);
  const items = visibleFeed(raw, viewerId, prefs);
  const ids = [...new Set([...items.map((i) => Number(i.actorId)), ...prefs.hiddenUserIds.map(Number)])];
  const names = await deps.userNames(ids);
  return {
    items: items.map((i) => ({ ...i, actorName: names.get(Number(i.actorId)) ?? 'Đồng nghiệp' })),
    prefs,
    hiddenUsers: prefs.hiddenUserIds.map((id) => ({ id: Number(id), name: names.get(Number(id)) ?? 'Đồng nghiệp' })),
  };
}

/** POST /api/game/feed */
export async function updateFeed(deps: GameDeps, viewerId: string, cmd: GameFeedCommand): Promise<FeedPrefs> {
  const prefs = (await deps.store.getPrefs(viewerId)) ?? { ...DEFAULT_FEED_PREFS };
  let next: FeedPrefs = prefs;
  if (cmd.op === 'markSeen') {
    // Postgres rejects year 0000 ("date/time field value out of range"), so "all time" starts at 1970-01-01.
    const latest = await deps.store.listFeedFor(viewerId, '1970-01-01', 1);
    next = { ...prefs, lastSeenSeq: Math.max(prefs.lastSeenSeq, latest[0]?.seq ?? 0) };
  } else if (cmd.op === 'toggleType') {
    if (!PUBLIC_FEED_TYPES.includes(cmd.type)) throw new GameError('Loại tin không hợp lệ.');
    next = { ...prefs, mutedTypes: prefs.mutedTypes.includes(cmd.type) ? prefs.mutedTypes.filter((t) => t !== cmd.type) : [...prefs.mutedTypes, cmd.type] };
  } else {
    const id = String(cmd.userId);
    if (id === viewerId) throw new GameError('Không thể ẩn chính mình.');
    next = { ...prefs, hiddenUserIds: prefs.hiddenUserIds.includes(id) ? prefs.hiddenUserIds.filter((u) => u !== id) : [...prefs.hiddenUserIds, id] };
  }
  await deps.store.savePrefs(viewerId, next);
  return next;
}

// ------------------------------------------------------------------------------------------------
// Local development simulator (decision 2026-12-01: local first). Never available in production.
// ------------------------------------------------------------------------------------------------

export interface DevClock {
  /** Days added to the real Vietnam date. */
  offsetDays: number;
}

function nextWorkdayOffset(clock: DevClock, realToday: IsoDate, calendar: WorkCalendar): number {
  let offset = clock.offsetDays + 1;
  for (let i = 0; i < 30 && !isWorkday(addDays(realToday, offset), calendar); i += 1) offset += 1;
  return offset;
}

export async function runDevCommand(deps: GameDeps, clock: DevClock, realToday: IsoDate, userId: string, cmd: GameDevCommand): Promise<GameStateResponse> {
  if (!deps.devTools) throw new GameError('Chỉ dùng được ở môi trường dev.');
  const calendar = await deps.calendar();
  if (cmd.op === 'minutes') {
    const seconds = Math.max(1, Math.min(60, Math.floor(cmd.minutes))) * 60;
    const m = await mutate(deps, userId, actionStep((s, d, c) => addActivity(s, d, seconds, c)));
    return stateResponse(deps, userId, m);
  }
  if (cmd.op === 'endDay') {
    clock.offsetDays = nextWorkdayOffset(clock, realToday, calendar);
    return getGameState(deps, userId);
  }
  if (cmd.op === 'skipTomorrow') {
    clock.offsetDays = nextWorkdayOffset(clock, realToday, calendar);
    clock.offsetDays = nextWorkdayOffset(clock, realToday, calendar);
    return getGameState(deps, userId);
  }
  if (cmd.op === 'reset') {
    await deps.store.deletePlayer(userId);
    return getGameState(deps, userId);
  }
  const config = cfg(deps);
  if (cmd.op === 'noelTicket') {
    const m = await mutate(deps, userId, (record, today) => {
      const noel = noelOf(record.state);
      if (noel.ticket) return { record, result: { ok: false, error: 'Bạn đang có lượt quay quà Noel rồi.' } };
      const s = structuredClone(record.state);
      s.noel = { ...noel, ticket: { grantedOn: today }, ticketsGranted: noel.ticketsGranted + 1, streak: 0 };
      return { record: { ...record, state: s }, result: { ok: true, state: s, events: [{ type: 'noel_ticket', date: today, wasted: false }] } };
    });
    if (m.error) throw new GameError(m.error);
    return stateResponse(deps, userId, m);
  }
  if (cmd.op === 'tarotTicket') {
    const m = await mutate(deps, userId, (record, today) => {
      if (record.state.ticket) return { record, result: { ok: false, error: 'Bạn đang có lượt bói rồi.' } };
      const s = structuredClone(record.state);
      s.ticket = { grantedOn: today, deckOrder: shuffledIndexes(TAROT_CARDS.length, createRng(`${userId}|ticket|${s.ticketsGranted}`)) };
      s.ticketsGranted += 1;
      s.loginStreak = 0;
      return { record: { ...record, state: s }, result: { ok: true, state: s, events: [{ type: 'tarot_ticket', date: today, wasted: false }] } };
    });
    if (m.error) throw new GameError(m.error);
    return stateResponse(deps, userId, m);
  }
  if (cmd.op === 'almostLevel3') {
    // The raised pet is one fed day away from the freeze level; today logged in with < validMinutes.
    const m = await mutate(deps, userId, (record, today) => {
      const s = structuredClone(record.state);
      const pet = raisingPet(s, config);
      if (!pet || pet.status === 'away') return { record, result: { ok: false, error: 'Chưa có pet đang nuôi ở nhà. Hãy ấp trứng trước.' } };
      pet.status = 'healthy';
      pet.level = config.freezeMinLevel - 1;
      pet.streakDays = config.levelUpDays[pet.level - 1] - 1;
      pet.foodDate = null;
      pet.lastFedDate = null;
      const act = activityOn(s, today);
      s.activity[today] = { loggedIn: true, activeSeconds: Math.min(act.activeSeconds, Math.floor((config.validMinutes * 60) / 2)) };
      return { record: { ...record, state: s }, result: { ok: true, state: s, events: [] } };
    });
    if (m.error) throw new GameError(m.error);
    return stateResponse(deps, userId, m);
  }
  // almostHatch: egg at hatchDays-1, credited yesterday, today logged in with < validMinutes.
  const m = await mutate(deps, userId, (record, today) => {
    const s = structuredClone(record.state);
    const blocked = eggBlockReason({ ...s, egg: null }, config);
    if (blocked) return { record, result: { ok: false, error: blocked } };
    s.eggsStarted += 1;
    s.egg = { id: `${userId}-egg${s.eggsStarted}`, status: 'incubating', startedOn: addDays(today, -7), validDays: config.hatchDays - 1, lastCreditedDate: addDays(today, -1) };
    const act = activityOn(s, today);
    s.activity[today] = { loggedIn: true, activeSeconds: Math.min(act.activeSeconds, Math.floor((config.validMinutes * 60) / 2)) };
    return { record: { ...record, state: s }, result: { ok: true, state: s, events: [] } };
  });
  if (m.error) throw new GameError(m.error);
  return stateResponse(deps, userId, m);
}
