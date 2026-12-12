import type { IsoDate } from './dates';
import type { TarotTopic } from './tarot-readings';

export type Species =
  | 'snake' | 'pig' | 'dog' | 'dragon'
  | 'rat' | 'ox' | 'tiger' | 'cat' | 'horse' | 'goat' | 'monkey' | 'rooster';

/** Variant id inside a species, see `VARIANTS` in species.ts (e.g. 'homang', 'tamthe'). */
export type Variant = string;

export type BuffType = 'meat' | 'shield' | 'clover';

/** Christmas accessories (REQ-20261209-01). A pet wears each kind at most once and they all vanish after the event. */
export type NoelItem = 'scarf' | 'hat' | 'sleigh';

export interface NoelTicket {
  grantedOn: IsoDate;
}

/** A won accessory that the owner still has to put on one of the pets that does not wear it yet. */
export interface NoelPrize {
  item: NoelItem;
  wonOn: IsoDate;
}

export interface NoelDraw {
  drawnOn: IsoDate;
  /** null when the draw gave "Chúc bạn may mắn lần sau" (no accessory). */
  item: NoelItem | null;
  /** attached: worn by `petId`; skipped: every pet already wore it, so the prize was dropped; missed: no prize. */
  outcome: 'attached' | 'skipped' | 'missed';
  petId: string | null;
}

/** Christmas programme of one player (REQ-20261209-01). Missing in states saved before the programme. */
export interface NoelState {
  /** Consecutive working-day logins inside the event window (same rules as the Tarot streak). */
  streak: number;
  lastLoginWorkday: IsoDate | null;
  ticketsGranted: number;
  ticket: NoelTicket | null;
  prize: NoelPrize | null;
  /** Newest first. */
  draws: NoelDraw[];
  /** The one gift ticket of the first login inside the event was handed out (owner 2026-12-09). Missing = not yet. */
  welcomeGiven?: boolean;
  /** Draws made so far (every outcome counts). Missing = 0. */
  drawsMade?: number;
}

export interface Buff {
  type: BuffType;
  grantedOn: IsoDate;
  /** Last date on which the buff still works (granted + 7 calendar days). */
  expiresOn: IsoDate;
}

export interface DayActivity {
  loggedIn: boolean;
  /** Server-counted active seconds, capped at dailyCapMinutes. */
  activeSeconds: number;
}

export type EggStatus = 'incubating' | 'spoiled';

export interface Egg {
  id: string;
  status: EggStatus;
  startedOn: IsoDate;
  validDays: number;
  lastCreditedDate: IsoDate | null;
}

/** `frozen`: put on hold by the owner (Lv3+) to raise a new egg. It skips every daily rule (REQ-20261203-10). */
export type PetStatus = 'healthy' | 'hungry' | 'away' | 'frozen' | 'dead';

export interface AwayInfo {
  since: IsoDate;
  /** Working days closed since the pet ran away. */
  workdaysElapsed: number;
  /** Valid days reached during the recall window. */
  validDays: number;
  lastCreditedDate: IsoDate | null;
}

export interface Pet {
  id: string;
  /** Hatch order for this player, used for "newest pet". */
  seq: number;
  species: Species;
  variant: Variant;
  name: string;
  /** Levels never go down (PT-05). */
  level: number;
  /** Consecutive fed working days towards the next level. A missed working day resets it to 0. */
  streakDays: number;
  status: PetStatus;
  /** PT-15: once true, the next 2-day starvation kills the pet instead of making it run away. */
  hasRunAway: boolean;
  away: AwayInfo | null;
  /** Date whose food portion this pet can eat (set when that day becomes valid). */
  foodDate: IsoDate | null;
  lastFedDate: IsoDate | null;
  hatchedOn: IsoDate;
  diedOn: IsoDate | null;
  workdaysOwned: number;
  /** Christmas accessories being worn (REQ-20261209-01). Missing on pets saved before the programme. */
  noelItems?: NoelItem[];
}

export interface TarotTicket {
  grantedOn: IsoDate;
  /** Server-shuffled order of the 22 face-down cards (card ids). */
  deckOrder: number[];
}

export interface TarotDraw {
  drawnOn: IsoDate;
  grantedOn: IsoDate;
  pickedIndex: number;
  cardId: number;
  /** Topic the player asked about before drawing (owner 2026-12-02). */
  topic: TarotTopic;
  /** null: this draw gave a wish instead of a buff (50/50, config.tarotRewardPct). */
  reward: BuffType | null;
  /** Index in TAROT_WISHES when `reward` is null. */
  wishId: number | null;
}

export interface PlayerState {
  userId: string;
  createdOn: IsoDate;
  activity: Record<IsoDate, DayActivity>;
  loginStreak: number;
  lastLoginWorkday: IsoDate | null;
  ticketsGranted: number;
  ticket: TarotTicket | null;
  draws: TarotDraw[];
  /** card id -> first drawn date */
  collection: Record<number, IsoDate>;
  buffs: Buff[];
  egg: Egg | null;
  /** The collection: every living pet, including frozen pets and pets that ran away. */
  pets: Pet[];
  memorial: Pet[];
  rottenEggs: number;
  eggsStarted: number;
  hatchedCount: number;
  equippedPetId: string | null;
  useOriginalAvatar: boolean;
  lastClosedDate: IsoDate;
  /** Date the player closed the launch popup (REQ-20261202-12); shown once only. Missing in older states. */
  introSeenOn?: IsoDate | null;
  /** Christmas programme (REQ-20261209-01). Missing in older states: read it with `noelOf` in noel.ts. */
  noel?: NoelState;
  /** Date the player closed the Noel "what's new" popup (REQ-20261209-02); shown once only. Missing in older states. */
  noelPopupSeenOn?: IsoDate | null;
  /** Ids of the owner gifts already given (`config.ownerGifts`, REQ-20261210-02). Missing in older states. */
  ownerGiftsClaimed?: string[];
}

export interface PetSnapshot {
  id: string;
  name: string;
  species: Species;
  variant: Variant;
  level: number;
}

export interface OddsRow {
  species: Species;
  pct: number;
}

export type GameEvent =
  | { type: 'day_valid'; date: IsoDate }
  | { type: 'egg_started'; date: IsoDate }
  | { type: 'egg_progress'; date: IsoDate; validDays: number }
  | { type: 'egg_shielded'; date: IsoDate }
  | { type: 'egg_spoiled'; date: IsoDate; rottenEggs: number }
  | { type: 'hatch'; date: IsoDate; pet: PetSnapshot; odds: OddsRow[]; roll: number; variantRoll: number; clover: boolean; forced: boolean }
  | { type: 'pet_fed'; date: IsoDate; pet: PetSnapshot; auto: boolean }
  | { type: 'level_up'; date: IsoDate; pet: PetSnapshot; level: number }
  | { type: 'pet_hungry'; date: IsoDate; pet: PetSnapshot }
  | { type: 'pet_away'; date: IsoDate; pet: PetSnapshot }
  | { type: 'pet_returned'; date: IsoDate; pet: PetSnapshot }
  | { type: 'pet_frozen'; date: IsoDate; pet: PetSnapshot }
  | { type: 'pet_unfrozen'; date: IsoDate; pet: PetSnapshot }
  | { type: 'pet_dead'; date: IsoDate; pet: PetSnapshot; reason: 'second_starvation' | 'not_recalled' }
  | { type: 'tarot_ticket'; date: IsoDate; wasted: boolean }
  | { type: 'tarot_drawn'; date: IsoDate; cardId: number; topic: TarotTopic; reward: BuffType | null; wishId: number | null; refreshed: boolean }
  | { type: 'buff_used'; date: IsoDate; buff: BuffType }
  | { type: 'buff_expired'; date: IsoDate; buff: BuffType }
  | { type: 'noel_ticket'; date: IsoDate; wasted: boolean }
  | { type: 'noel_drawn'; date: IsoDate; item: NoelItem | null; outcome: 'pending' | 'skipped' | 'missed' }
  | { type: 'noel_attached'; date: IsoDate; item: NoelItem; pet: PetSnapshot }
  | { type: 'noel_expired'; date: IsoDate }
  /** A pair's monthly baby. `gifted`: the baby went to the partner's collection. */
  | { type: 'pet_born'; date: IsoDate; pet: PetSnapshot; gifted: boolean }
  | { type: 'pair_birth_skipped'; date: IsoDate };

export type ActionResult =
  | { ok: true; state: PlayerState; events: GameEvent[] }
  | { ok: false; error: string };
