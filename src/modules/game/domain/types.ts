import type { IsoDate } from './dates';
import type { TarotTopic } from './tarot-readings';

export type Species =
  | 'snake' | 'pig' | 'dog' | 'dragon'
  | 'rat' | 'ox' | 'tiger' | 'cat' | 'horse' | 'goat' | 'monkey' | 'rooster';

/** Variant id inside a species, see `VARIANTS` in species.ts (e.g. 'homang', 'tamthe'). */
export type Variant = string;

export type BuffType = 'meat' | 'shield' | 'clover';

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

export type PetStatus = 'healthy' | 'hungry' | 'away' | 'dead';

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
  meals: number;
  maxLevel: number;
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
  /** Living pets, including pets that ran away (they still take a slot). */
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
  | { type: 'pet_dead'; date: IsoDate; pet: PetSnapshot; reason: 'second_starvation' | 'not_recalled' }
  | { type: 'tarot_ticket'; date: IsoDate; wasted: boolean }
  | { type: 'tarot_drawn'; date: IsoDate; cardId: number; topic: TarotTopic; reward: BuffType | null; wishId: number | null; refreshed: boolean }
  | { type: 'buff_used'; date: IsoDate; buff: BuffType }
  | { type: 'buff_expired'; date: IsoDate; buff: BuffType };

export type ActionResult =
  | { ok: true; state: PlayerState; events: GameEvent[] }
  | { ok: false; error: string };
