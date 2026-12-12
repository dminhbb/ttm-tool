/**
 * Game rules for one player. Every function is pure: it takes the player state plus a context (config,
 * work calendar) and the date to act on, and returns a new state and the events that happened. Nothing
 * reads the system clock or the DOM, so the same code can run in the TTM server and in tests, and the
 * prototype can "time travel" by passing any date.
 */
import { EMPTY_ACTIVITY, addActiveSeconds, isValidDay, reachedValidMinutes } from './activity';
import { activeBuff, consumeBuff, expireBuffs, grantBuff } from './buffs';
import { isWorkday, previousWorkday, type WorkCalendar } from './calendar';
import { daysToNextLevel, maxLevel, type GameConfig } from './config';
import { addDays, type IsoDate } from './dates';
import { computeOdds, rollHatch } from './hatch';
import { applyNoelLogin, breakNoelStreak, expireNoel } from './noel';
import { createRng, shuffledIndexes } from './rng';
import { displayName } from './species';
import { TAROT_CARDS, tarotCard } from './tarot';
import { TAROT_WISHES, isTarotTopic, type TarotTopic } from './tarot-readings';
import type {
  ActionResult, BuffType, DayActivity, GameEvent, Pet, PetSnapshot, PlayerState, Species, Variant,
} from './types';

export interface EngineContext {
  config: GameConfig;
  calendar: WorkCalendar;
  /** Force the result of the next hatch (demo tool, owner gifts). `name` replaces the default pet name. */
  forcedHatch?: { species: Species; variant: Variant; name?: string } | null;
}

const ACTIVITY_KEEP_DAYS = 60;

// ---------------------------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------------------------

export function createPlayer(userId: string, today: IsoDate): PlayerState {
  return {
    userId,
    createdOn: today,
    activity: {},
    loginStreak: 0,
    lastLoginWorkday: null,
    ticketsGranted: 0,
    ticket: null,
    draws: [],
    collection: {},
    buffs: [],
    egg: null,
    pets: [],
    memorial: [],
    rottenEggs: 0,
    eggsStarted: 0,
    hatchedCount: 0,
    equippedPetId: null,
    useOriginalAvatar: false,
    lastClosedDate: addDays(today, -1),
  };
}

export function activityOn(state: PlayerState, date: IsoDate): DayActivity {
  return state.activity[date] ?? EMPTY_ACTIVITY;
}

/** Meal thresholds of the rules before REQ-20261203-10 (5 levels at 0/3/10/21/40 meals). Only used to read old states. */
const LEGACY_MEAL_THRESHOLDS = [0, 3, 10, 21, 40];

/**
 * Pets stored before REQ-20261203-10 have `meals` / `maxLevel` instead of `level` / `streakDays`. They keep the level
 * their meals gave them and start a fresh streak (owner decision 2026-12-03, option b). New states pass through as is.
 */
export function upgradeLegacyState(state: PlayerState): PlayerState {
  const needs = (p: Pet) => typeof (p as Partial<Pet>).level !== 'number' || typeof (p as Partial<Pet>).streakDays !== 'number';
  if (!state.pets.some(needs) && !state.memorial.some(needs)) return state;
  const upgrade = (p: Pet): Pet => {
    if (!needs(p)) return p;
    const legacy = p as Pet & { meals?: number; maxLevel?: number };
    const meals = legacy.meals ?? 0;
    const byMeals = Math.max(1, LEGACY_MEAL_THRESHOLDS.filter((t) => meals >= t).length);
    const level = Math.max(byMeals, legacy.maxLevel ?? 1);
    const rest: Record<string, unknown> = { ...legacy };
    delete rest.meals;
    delete rest.maxLevel;
    return { ...(rest as unknown as Pet), level, streakDays: 0 };
  };
  return { ...state, pets: state.pets.map(upgrade), memorial: state.memorial.map(upgrade) };
}

export function snapshot(pet: Pet): PetSnapshot {
  return { id: pet.id, name: pet.name, species: pet.species, variant: pet.variant, level: pet.level };
}

/** At home and awake (healthy or hungry). Frozen and away pets are not home. */
export function isHome(pet: Pet): boolean {
  return pet.status === 'healthy' || pet.status === 'hungry';
}

export function isMaxLevel(pet: Pet, config: GameConfig): boolean {
  return pet.level >= maxLevel(config);
}

/** Needs a meal every working day: at home and below max level (Lv5 pets never eat or starve, PT-24). */
export function needsFood(pet: Pet, config: GameConfig): boolean {
  return isHome(pet) && !isMaxLevel(pet, config);
}

/** The pet being raised right now (home or away, below max level). At most one at a time (PT-01). */
export function raisingPet(state: Pick<PlayerState, 'pets'>, config: GameConfig): Pet | null {
  return state.pets.find((p) => (isHome(p) || p.status === 'away') && !isMaxLevel(p, config)) ?? null;
}

/** Frozen pets can still be the avatar; pets that ran away cannot (AV-04, AV-05). */
export function canBeAvatar(pet: Pet): boolean {
  return isHome(pet) || pet.status === 'frozen';
}

/** Collection size: every living pet, including away and frozen pets (PT-01). */
export function slotsUsed(state: Pick<PlayerState, 'pets'>): number {
  return state.pets.length;
}

/** Why a new egg cannot be started right now, or null when it can (EG-01, EG-06). */
export function eggBlockReason(state: Pick<PlayerState, 'egg' | 'pets'>, config: GameConfig): string | null {
  if (state.egg?.status === 'incubating') return 'Bạn đang ấp một quả trứng rồi.';
  if (slotsUsed(state) >= config.maxPets) {
    return `Bộ sưu tập đã đủ ${config.maxPets} pet (tính cả pet đang đóng băng và pet bỏ nhà). Cần trống 1 chỗ mới ấp được trứng mới.`;
  }
  const raising = raisingPet(state, config);
  if (raising?.status === 'away') return `Bé ${raising.name} đang bỏ nhà đi. Gọi bé về và nuôi tiếp trước khi ấp trứng mới.`;
  if (raising) {
    return raising.level >= config.freezeMinLevel
      ? `Bạn đang nuôi bé ${raising.name}. Đóng băng bé để ấp trứng mới, hoặc nuôi bé lên Lv${maxLevel(config)}.`
      : `Bạn đang nuôi bé ${raising.name} (Lv${raising.level}). Nuôi bé lên Lv${config.freezeMinLevel} rồi đóng băng mới ấp được trứng mới.`;
  }
  return null;
}

export function isDayValid(state: PlayerState, date: IsoDate, ctx: EngineContext): boolean {
  return isValidDay(activityOn(state, date), date, ctx.calendar, ctx.config);
}

/** Streak to show today: a streak whose last login is older than the previous working day is broken. */
export function currentLoginStreak(state: PlayerState, today: IsoDate, calendar: WorkCalendar): number {
  if (!state.lastLoginWorkday) return 0;
  if (state.lastLoginWorkday === today) return state.loginStreak;
  return state.lastLoginWorkday === previousWorkday(today, calendar) ? state.loginStreak : 0;
}

function clone(state: PlayerState): PlayerState {
  return structuredClone(state);
}

function ok(state: PlayerState, events: GameEvent[]): ActionResult {
  return { ok: true, state, events };
}

function fail(error: string): ActionResult {
  return { ok: false, error };
}

function findPet(state: PlayerState, petId: string): Pet | null {
  return state.pets.find((p) => p.id === petId) ?? null;
}

/** One fed day: +1 to the streak, and a level-up when the streak reaches the level's target (PT-03).
 * The streak starts again from 0 for the next level. Levels never go down (PT-05). */
function giveMeal(pet: Pet, date: IsoDate, ctx: EngineContext, events: GameEvent[]): void {
  pet.status = 'healthy';
  const need = daysToNextLevel(pet.level, ctx.config);
  if (need === null) return;
  pet.streakDays += 1;
  if (pet.streakDays >= need) {
    pet.level += 1;
    pet.streakDays = 0;
    if (isMaxLevel(pet, ctx.config)) pet.foodDate = null; // PT-24: Lv5 never eats again
    events.push({ type: 'level_up', date, pet: snapshot(pet), level: pet.level });
  }
}

/** Reason a pet cannot eat (frozen, away, max level), or null. */
function cannotEatReason(pet: Pet, ctx: EngineContext): string | null {
  if (pet.status === 'frozen') return 'Bé đang đóng băng. Rã băng thì mới nuôi tiếp được.';
  if (!isHome(pet)) return 'Bé đang bỏ nhà đi, chưa cho ăn được.';
  if (isMaxLevel(pet, ctx.config)) return `Bé đã lên Lv${maxLevel(ctx.config)}, không cần ăn nữa.`;
  return null;
}

/** AV-05: when the equipped pet can no longer be the avatar, fall back to the newest pet at home, then the newest frozen. */
function normalizeAvatar(state: PlayerState): void {
  const equipped = state.equippedPetId ? findPet(state, state.equippedPetId) : null;
  if (equipped && canBeAvatar(equipped)) return;
  const home = state.pets.filter(isHome).sort((a, b) => b.seq - a.seq);
  const fallback = home[0] ?? state.pets.filter(canBeAvatar).sort((a, b) => b.seq - a.seq)[0];
  state.equippedPetId = fallback?.id ?? null;
}

function killPet(state: PlayerState, pet: Pet, date: IsoDate, reason: 'second_starvation' | 'not_recalled', ctx: EngineContext, events: GameEvent[]): void {
  pet.status = 'dead';
  pet.diedOn = date;
  pet.away = null;
  state.pets = state.pets.filter((p) => p.id !== pet.id);
  state.memorial.unshift(pet);
  events.push({ type: 'pet_dead', date, pet: snapshot(pet), reason });
}

// ---------------------------------------------------------------------------------------------
// Valid day credit (runs the moment a day reaches validMinutes, and again safely at day close)
// ---------------------------------------------------------------------------------------------

function hatch(state: PlayerState, date: IsoDate, ctx: EngineContext, events: GameEvent[]): void {
  const egg = state.egg;
  if (!egg) return;
  const clover = activeBuff(state.buffs, 'clover', date) !== null;
  const odds = computeOdds(ctx.config, clover);
  const rolled = rollHatch(odds, ctx.config, createRng(`${state.userId}|hatch|${egg.id}`));
  const forced = ctx.forcedHatch ?? null;
  const species = forced?.species ?? rolled.species;
  const variant = forced ? forced.variant : rolled.variant;
  if (clover) {
    state.buffs = consumeBuff(state.buffs, 'clover');
    events.push({ type: 'buff_used', date, buff: 'clover' });
  }
  state.hatchedCount += 1;
  const pet: Pet = {
    id: `${state.userId}-pet${state.hatchedCount}`,
    seq: state.hatchedCount,
    species,
    variant,
    name: forced?.name ?? displayName(species, variant),
    level: 1,
    streakDays: 0,
    status: 'healthy',
    hasRunAway: false,
    away: null,
    foodDate: date,
    lastFedDate: null,
    hatchedOn: date,
    diedOn: null,
    workdaysOwned: 0,
  };
  state.pets.push(pet);
  state.egg = null;
  state.equippedPetId = pet.id; // AV-01
  events.push({
    type: 'hatch', date, pet: snapshot(pet), odds, roll: rolled.roll,
    variantRoll: rolled.variantRoll, clover, forced: forced !== null,
  });
}

/** Idempotent per entity: the egg and each away pet remember the last date they were credited. */
function creditValidDay(state: PlayerState, date: IsoDate, ctx: EngineContext, events: GameEvent[]): void {
  const egg = state.egg;
  if (egg && egg.status === 'incubating' && egg.lastCreditedDate !== date && date >= egg.startedOn) {
    egg.validDays += 1;
    egg.lastCreditedDate = date;
    events.push({ type: 'egg_progress', date, validDays: egg.validDays });
    if (egg.validDays >= ctx.config.hatchDays) hatch(state, date, ctx, events);
  }
  for (const pet of state.pets) {
    if (needsFood(pet, ctx.config)) {
      pet.foodDate = date;
    } else if (pet.status === 'away' && pet.away && pet.away.lastCreditedDate !== date) {
      pet.away.validDays += 1;
      pet.away.lastCreditedDate = date;
      if (pet.away.validDays >= ctx.config.recallValidDays) {
        pet.status = 'healthy';
        pet.away = null;
        pet.foodDate = date;
        events.push({ type: 'pet_returned', date, pet: snapshot(pet) });
      }
    }
  }
  normalizeAvatar(state);
}

// ---------------------------------------------------------------------------------------------
// Player actions
// ---------------------------------------------------------------------------------------------

function applyLogin(state: PlayerState, date: IsoDate, ctx: EngineContext, events: GameEvent[]): void {
  const act = activityOn(state, date);
  state.activity[date] = { ...act, loggedIn: true };
  applyNoelLogin(state, date, ctx, events);
  if (!isWorkday(date, ctx.calendar) || state.lastLoginWorkday === date) return;
  const prev = previousWorkday(date, ctx.calendar);
  state.loginStreak = state.lastLoginWorkday !== null && state.lastLoginWorkday === prev ? state.loginStreak + 1 : 1;
  state.lastLoginWorkday = date;
  if (state.loginStreak >= ctx.config.tarotStreakDays) {
    state.loginStreak = 0; // TR-02
    if (state.ticket) {
      events.push({ type: 'tarot_ticket', date, wasted: true }); // TR-04: max 1 ticket
    } else {
      const rng = createRng(`${state.userId}|ticket|${state.ticketsGranted}`);
      state.ticket = { grantedOn: date, deckOrder: shuffledIndexes(TAROT_CARDS.length, rng) };
      state.ticketsGranted += 1;
      events.push({ type: 'tarot_ticket', date, wasted: false });
    }
  }
}

/** Login only (no minutes needed): enough for the Tarot streak (TR-01). */
export function recordLogin(state: PlayerState, date: IsoDate, ctx: EngineContext): ActionResult {
  const s = clone(state);
  const events: GameEvent[] = [];
  applyLogin(s, date, ctx, events);
  return ok(s, events);
}

/** Adds server-counted active seconds. Crossing validMinutes credits the day immediately (EG-04, EG-05). */
export function addActivity(state: PlayerState, date: IsoDate, seconds: number, ctx: EngineContext): ActionResult {
  const s = clone(state);
  const events: GameEvent[] = [];
  applyLogin(s, date, ctx, events);
  const before = activityOn(s, date);
  const after = addActiveSeconds(before, seconds, ctx.config);
  s.activity[date] = after;
  if (isWorkday(date, ctx.calendar) && !reachedValidMinutes(before, ctx.config) && reachedValidMinutes(after, ctx.config)) {
    events.push({ type: 'day_valid', date });
    creditValidDay(s, date, ctx, events);
  }
  return ok(s, events);
}

export function startEgg(state: PlayerState, date: IsoDate, ctx: EngineContext): ActionResult {
  const blocked = eggBlockReason(state, ctx.config);
  if (blocked) return fail(blocked);
  const s = clone(state);
  const events: GameEvent[] = [];
  s.eggsStarted += 1;
  s.egg = { id: `${s.userId}-egg${s.eggsStarted}`, status: 'incubating', startedOn: date, validDays: 0, lastCreditedDate: null };
  events.push({ type: 'egg_started', date });
  // EG-03: minutes used earlier today still count.
  if (isDayValid(s, date, ctx)) creditValidDay(s, date, ctx, events);
  return ok(s, events);
}

/**
 * Owner gift (REQ-20261210-02): any egg (incubating or spoiled) is thrown away and a new one hatches at once into
 * `forced`. The day count is skipped on purpose; the collection size and "one pet raised at a time" still apply.
 */
export function giftHatch(state: PlayerState, date: IsoDate, ctx: EngineContext, forced: NonNullable<EngineContext['forcedHatch']>): ActionResult {
  if (slotsUsed(state) >= ctx.config.maxPets) return fail(`Bộ sưu tập đã đủ ${ctx.config.maxPets} pet.`);
  const raising = raisingPet(state, ctx.config);
  if (raising) return fail(`Bạn đang nuôi bé ${raising.name}.`);
  const s = clone(state);
  const events: GameEvent[] = [];
  s.eggsStarted += 1;
  s.egg = { id: `${s.userId}-egg${s.eggsStarted}`, status: 'incubating', startedOn: date, validDays: ctx.config.hatchDays, lastCreditedDate: date };
  hatch(s, date, { ...ctx, forcedHatch: forced }, events);
  return ok(s, events);
}

export function clearEgg(state: PlayerState): ActionResult {
  if (state.egg?.status !== 'spoiled') return fail('Không có trứng thối để dọn.');
  const s = clone(state);
  s.egg = null;
  return ok(s, []);
}

export function feedPet(state: PlayerState, petId: string, date: IsoDate, ctx: EngineContext): ActionResult {
  const pet = findPet(state, petId);
  if (!pet) return fail('Không tìm thấy pet.');
  const blocked = cannotEatReason(pet, ctx);
  if (blocked) return fail(blocked);
  if (pet.lastFedDate === date) return fail('Bé đã ăn hôm nay rồi.');
  if (pet.foodDate !== date) {
    return fail(isWorkday(date, ctx.calendar)
      ? `Hôm nay chưa đủ ${ctx.config.validMinutes} phút nên chưa có phần ăn.`
      : 'Hôm nay là ngày nghỉ, bé đang ngủ, không cần ăn.');
  }
  const s = clone(state);
  const events: GameEvent[] = [];
  const p = findPet(s, petId) as Pet;
  p.lastFedDate = date;
  giveMeal(p, date, ctx, events);
  events.push({ type: 'pet_fed', date, pet: snapshot(p), auto: false });
  return ok(s, events);
}

/** 🍖: +1 day to the level streak of the pet being raised; a hungry pet is healthy again at once (PT-09, AC-20).
 * It does not bring back a streak that a missed day already reset. */
export function useMeat(state: PlayerState, petId: string, date: IsoDate, ctx: EngineContext): ActionResult {
  if (!activeBuff(state.buffs, 'meat', date)) return fail('Bạn không có 🍖 Lộc ăn còn hạn.');
  const pet = findPet(state, petId);
  if (!pet) return fail('Không tìm thấy pet.');
  if (pet.status === 'away') return fail(`🍖 không dùng được cho pet đang bỏ nhà. Hãy dùng tool đủ ${ctx.config.validMinutes} phút để gọi bé về.`);
  const blocked = cannotEatReason(pet, ctx);
  if (blocked) return fail(blocked);
  const s = clone(state);
  const events: GameEvent[] = [];
  const p = findPet(s, petId) as Pet;
  giveMeal(p, date, ctx, events);
  s.buffs = consumeBuff(s.buffs, 'meat');
  events.push({ type: 'buff_used', date, buff: 'meat' });
  return ok(s, events);
}

/** PT-20, PT-21: freeze the raised pet (Lv3+, below max, not hungry) so a new egg can be started. A frozen pet does
 * not eat, starve, run away, die or level up, and keeps its streak until it is unfrozen. */
export function freezePet(state: PlayerState, petId: string, date: IsoDate, ctx: EngineContext): ActionResult {
  const pet = findPet(state, petId);
  if (!pet) return fail('Không tìm thấy pet.');
  if (pet.status === 'frozen') return fail('Bé đang đóng băng rồi.');
  if (pet.status === 'away') return fail('Bé đang bỏ nhà đi, chưa đóng băng được.');
  if (pet.status === 'hungry') return fail('Bé đang đói. Cho bé ăn xong rồi mới đóng băng được.');
  if (isMaxLevel(pet, ctx.config)) return fail(`Bé đã lên Lv${maxLevel(ctx.config)}, không cần đóng băng nữa.`);
  if (pet.level < ctx.config.freezeMinLevel) return fail(`Bé cần đạt Lv${ctx.config.freezeMinLevel} mới đóng băng được.`);
  const s = clone(state);
  const p = findPet(s, petId) as Pet;
  p.status = 'frozen';
  p.foodDate = null;
  return ok(s, [{ type: 'pet_frozen', date, pet: snapshot(p) }]);
}

/** PT-23: unfreeze a pet to raise it again, only when no other pet is being raised and no egg is incubating.
 * The pet keeps its level and streak, and eats today if today is already valid. */
export function unfreezePet(state: PlayerState, petId: string, date: IsoDate, ctx: EngineContext): ActionResult {
  const pet = findPet(state, petId);
  if (!pet || pet.status !== 'frozen') return fail('Bé không ở trạng thái đóng băng.');
  const raising = raisingPet(state, ctx.config);
  if (raising) return fail(`Bạn đang nuôi bé ${raising.name}. Mỗi lúc chỉ nuôi 1 bé, hãy đóng băng bé đó trước.`);
  if (state.egg?.status === 'incubating') return fail('Bạn đang ấp trứng. Đợi trứng nở rồi hãy rã băng.');
  const s = clone(state);
  const p = findPet(s, petId) as Pet;
  p.status = 'healthy';
  p.foodDate = isDayValid(s, date, ctx) ? date : null;
  return ok(s, [{ type: 'pet_unfrozen', date, pet: snapshot(p) }]);
}

/** Draws kept in the state (history list); older ones only survive in the collection. */
const MAX_DRAWS_KEPT = 30;

/**
 * Picks the face-down card at `pickedIndex` and reads it for `topic` (owner 2026-12-02). The card's buff is
 * given only `tarotRewardPct` % of the time, otherwise a wish. The roll is seeded by the ticket, so asking again
 * with the same ticket (e.g. a retried request) can never re-roll the outcome.
 */
export function drawTarot(state: PlayerState, pickedIndex: number, topic: TarotTopic, date: IsoDate, ctx: EngineContext): ActionResult {
  const ticket = state.ticket;
  if (!ticket) return fail(`Bạn chưa có lượt bói. Đăng nhập ${ctx.config.tarotStreakDays} ngày làm việc liên tiếp để nhận lượt.`);
  if (!Number.isInteger(pickedIndex) || pickedIndex < 0 || pickedIndex >= ticket.deckOrder.length) return fail('Lá bài không hợp lệ.');
  if (!isTarotTopic(topic)) return fail('Hãy chọn chủ đề muốn bói.');
  const s = clone(state);
  const cardId = ticket.deckOrder[pickedIndex];
  const card = tarotCard(cardId);
  const rng = createRng(`${state.userId}|draw|${ticket.grantedOn}|${state.ticketsGranted}`);
  const lucky = rng() * 100 < ctx.config.tarotRewardPct;
  const wishRoll = rng();
  let refreshed = false;
  let reward: BuffType | null = null;
  let wishId: number | null = null;
  if (lucky) {
    const granted = grantBuff(s.buffs, card.reward, date, ctx.config);
    s.buffs = granted.buffs;
    refreshed = granted.refreshed;
    reward = card.reward;
  } else {
    wishId = Math.floor(wishRoll * TAROT_WISHES.length);
  }
  s.ticket = null;
  s.draws.unshift({ drawnOn: date, grantedOn: ticket.grantedOn, pickedIndex, cardId, topic, reward, wishId });
  s.draws = s.draws.slice(0, MAX_DRAWS_KEPT);
  if (s.collection[cardId] === undefined) s.collection[cardId] = date;
  return ok(s, [{ type: 'tarot_drawn', date, cardId, topic, reward, wishId, refreshed }]);
}

export function renamePet(state: PlayerState, petId: string, rawName: string, ctx: EngineContext): ActionResult {
  const name = rawName.replace(/\s+/g, ' ').trim();
  if (!name) return fail('Tên pet không được để trống.');
  if ([...name].length > ctx.config.petNameMaxLength) return fail(`Tên pet tối đa ${ctx.config.petNameMaxLength} ký tự.`);
  if (containsBlockedWord(name)) return fail('Tên pet có từ không phù hợp, bạn chọn tên khác nhé.');
  if (!findPet(state, petId)) return fail('Không tìm thấy pet.');
  const s = clone(state);
  (findPet(s, petId) as Pet).name = name;
  return ok(s, []);
}

/** Tiny placeholder word filter; TTM should use an admin-managed list. */
const BLOCKED_WORDS = ['đm', 'dm', 'vcl', 'vl', 'cc', 'địt', 'lồn', 'cặc', 'fuck', 'shit'];

export function containsBlockedWord(name: string): boolean {
  const words = name.toLowerCase().split(/[^\p{L}\p{N}]+/u);
  return words.some((w) => BLOCKED_WORDS.includes(w));
}

export function equipPet(state: PlayerState, petId: string): ActionResult {
  const pet = findPet(state, petId);
  if (!pet || !canBeAvatar(pet)) return fail('Chỉ chọn được pet đang ở nhà hoặc đang đóng băng làm avatar.');
  const s = clone(state);
  s.equippedPetId = petId;
  s.useOriginalAvatar = false;
  return ok(s, []);
}

/** Launch popup (REQ-20261202-12): offered once, from `introPopupFromMs` of the SERVER clock, until closed. */
export function shouldShowIntro(state: PlayerState, nowMs: number, config: GameConfig): boolean {
  return nowMs >= config.introPopupFromMs && !state.introSeenOn;
}

/** Closing the popup (either button) counts: it never shows again, on any device. */
export function markIntroSeen(state: PlayerState, date: IsoDate): ActionResult {
  if (state.introSeenOn) return ok(state, []);
  const s = clone(state);
  s.introSeenOn = date;
  return ok(s, []);
}

export function setUseOriginalAvatar(state: PlayerState, value: boolean): ActionResult {
  const s = clone(state);
  s.useOriginalAvatar = value;
  return ok(s, []);
}

// ---------------------------------------------------------------------------------------------
// Day close (00:00 job) and catch-up
// ---------------------------------------------------------------------------------------------

/** Closes one calendar day. Idempotent: a date already closed is ignored (BR-10). */
export function closeDay(state: PlayerState, date: IsoDate, ctx: EngineContext): ActionResult {
  if (date <= state.lastClosedDate) return ok(state, []);
  const s = clone(state);
  const events: GameEvent[] = [];

  if (isWorkday(date, ctx.calendar)) {
    const act = activityOn(s, date);
    const valid = isValidDay(act, date, ctx.calendar, ctx.config);
    if (valid) creditValidDay(s, date, ctx, events);

    // Pets that were already away before today: one more day of the recall window is used up.
    for (const pet of [...s.pets]) {
      if (pet.status !== 'away' || !pet.away) continue;
      pet.away.workdaysElapsed += 1;
      if (pet.away.workdaysElapsed >= ctx.config.recallWindowWorkdays) killPet(s, pet, date, 'not_recalled', ctx, events);
    }

    if (valid) {
      // PT-07: feed automatically whoever was not fed today.
      for (const pet of s.pets) {
        if (isHome(pet) && pet.foodDate === date && pet.lastFedDate !== date) {
          pet.lastFedDate = date;
          giveMeal(pet, date, ctx, events);
          events.push({ type: 'pet_fed', date, pet: snapshot(pet), auto: true });
        }
      }
    } else {
      const egg = s.egg;
      if (egg && egg.status === 'incubating' && date >= egg.startedOn) {
        if (activeBuff(s.buffs, 'shield', date)) {
          s.buffs = consumeBuff(s.buffs, 'shield');
          events.push({ type: 'egg_shielded', date });
          events.push({ type: 'buff_used', date, buff: 'shield' });
        } else {
          egg.status = 'spoiled';
          s.rottenEggs += 1;
          events.push({ type: 'egg_spoiled', date, rottenEggs: s.rottenEggs });
        }
      }
      for (const pet of [...s.pets]) {
        if (!needsFood(pet, ctx.config)) continue; // frozen, away and Lv5 pets skip the day (PT-21, PT-24)
        pet.streakDays = 0; // PT-05: the level streak is broken, the level stays
        if (pet.status === 'healthy') {
          pet.status = 'hungry';
          events.push({ type: 'pet_hungry', date, pet: snapshot(pet) });
        } else if (pet.status === 'hungry') {
          if (pet.hasRunAway) {
            killPet(s, pet, date, 'second_starvation', ctx, events);
          } else {
            pet.status = 'away';
            pet.hasRunAway = true;
            pet.away = { since: date, workdaysElapsed: 0, validDays: 0, lastCreditedDate: null };
            events.push({ type: 'pet_away', date, pet: snapshot(pet) });
          }
        }
      }
    }

    for (const pet of s.pets) if (pet.status !== 'frozen') pet.workdaysOwned += 1;
    if (!act.loggedIn) s.loginStreak = 0;
    breakNoelStreak(s, date, act.loggedIn, ctx);
  }

  if (expireNoel(s, date, ctx)) events.push({ type: 'noel_expired', date });

  const expired = expireBuffs(s.buffs, date);
  s.buffs = expired.buffs;
  for (const b of expired.expired) events.push({ type: 'buff_expired', date, buff: b.type });

  const cutoff = addDays(date, -ACTIVITY_KEEP_DAYS);
  for (const key of Object.keys(s.activity)) if (key < cutoff) delete s.activity[key];

  normalizeAvatar(s);
  s.lastClosedDate = date;
  return ok(s, events);
}

/** Closes every day from the last closed day up to the day before `today` (BR-10, AC-22). */
export function catchUp(state: PlayerState, today: IsoDate, ctx: EngineContext): { state: PlayerState; events: GameEvent[] } {
  let s = state;
  const events: GameEvent[] = [];
  for (let d = addDays(s.lastClosedDate, 1); d < today; d = addDays(d, 1)) {
    const r = closeDay(s, d, ctx);
    if (r.ok) {
      s = r.state;
      events.push(...r.events);
    }
  }
  return { state: s, events };
}
