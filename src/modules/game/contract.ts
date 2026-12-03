/**
 * HTTP contract of `/api/game/*` (REQ-20261201-01). Types only plus small pure helpers, safe to import from
 * client components. Domain types are re-exported so the UI never reaches into `domain/` directly.
 */
import type { IsoDate } from './domain/dates';
import type { FeedItem, FeedPrefs, PublicFeedType } from './domain/feed';
import type { TarotTopic } from './domain/tarot-readings';
import type { Buff, BuffType, Egg, Pet, Species, TarotDraw, Variant } from './domain/types';

export type { IsoDate, FeedItem, FeedPrefs, PublicFeedType, Egg, Pet, Species, Variant, Buff, BuffType, TarotDraw, TarotTopic };

/** What the client needs to draw a toast or the hatch show. Private by nature: only sent to the owner. */
export type GameUiEvent =
  | { type: 'day_valid' }
  | { type: 'egg_started' }
  | { type: 'egg_spoiled'; rottenEggs: number }
  | { type: 'egg_shielded' }
  | { type: 'hatch'; pet: PetView }
  | { type: 'level_up'; pet: PetView; level: number }
  | { type: 'pet_hungry'; pet: PetView }
  | { type: 'pet_away'; pet: PetView }
  | { type: 'pet_returned'; pet: PetView }
  | { type: 'pet_dead'; pet: PetView; reason: 'second_starvation' | 'not_recalled' }
  | { type: 'tarot_ticket' }
  | { type: 'buff_expired'; buff: BuffType };

export interface PetView {
  id: string;
  name: string;
  species: Species;
  variant: Variant;
  level: number;
}

/** GET /api/game/state, POST /api/game/heartbeat, POST /api/game/actions */
export interface GameStateResponse {
  /** users.id of the player. */
  userId: number;
  today: IsoDate;
  isWorkday: boolean;
  minutesToday: number;
  validToday: boolean;
  egg: Egg | null;
  /** Living pets, including away ones (they still take a slot). */
  pets: Pet[];
  memorial: Pet[];
  rottenEggs: number;
  equippedPetId: string | null;
  useOriginalAvatar: boolean;
  unreadFeed: number;
  /** Active buffs from Tarot (🍖 🛡️ 🍀), each with its expiry date. */
  buffs: Buff[];
  tarot: TarotView;
  /** Launch popup (REQ-20261202-12): true once the server clock passed the launch time and the player has not closed it. */
  showIntro: boolean;
  events: GameUiEvent[];
  /** Only in local development with the in-memory store: the simulator panel is available. */
  devTools: boolean;
}

/** Tarot part of the state. The deck order stays on the server: the client only knows how many cards lie face down. */
export interface TarotView {
  /** Consecutive working-day logins so far (0..streakDays-1 while collecting). */
  streak: number;
  streakDays: number;
  ticket: { grantedOn: IsoDate; cards: number } | null;
  /** Newest first, at most 10. */
  draws: TarotDraw[];
  /** card id -> first drawn date. */
  collection: Record<number, IsoDate>;
}

export type GameAction =
  | { action: 'startEgg' }
  | { action: 'restartEgg' }
  | { action: 'feed'; petId: string }
  | { action: 'rename'; petId: string; name: string }
  | { action: 'equip'; petId: string }
  | { action: 'useOriginalAvatar'; value: boolean }
  | { action: 'drawTarot'; position: number; topic: TarotTopic }
  | { action: 'useMeat'; petId: string }
  | { action: 'dismissIntro' };

/** GET /api/game/zoo: every colleague's pets that are at home, for the shared lawn. */
export interface ZooResident {
  petId: string;
  name: string;
  species: Species;
  variant: Variant;
  level: number;
  mood: 'happy' | 'hungry';
  ownerId: number;
  ownerName: string;
  mine: boolean;
}

export interface GameZooResponse {
  residents: ZooResident[];
}

/** GET /api/game/avatars?ids=1,2,3 */
export type AvatarView =
  | { userId: number; kind: 'pet'; species: Species; variant: Variant; level: number; mood: 'happy' | 'hungry'; legendary: boolean; petName: string }
  | { userId: number; kind: 'original'; away: boolean };

export interface FeedEntryView extends FeedItem {
  actorName: string;
}

/** GET /api/game/feed */
export interface GameFeedResponse {
  items: FeedEntryView[];
  prefs: FeedPrefs;
  hiddenUsers: Array<{ id: number; name: string }>;
}

/** POST /api/game/feed */
export type GameFeedCommand =
  | { op: 'markSeen' }
  | { op: 'toggleType'; type: PublicFeedType }
  | { op: 'toggleUser'; userId: number };

/** POST /api/game/dev (local development only) */
export type GameDevCommand =
  | { op: 'minutes'; minutes: number }
  | { op: 'endDay' }
  | { op: 'skipTomorrow' }
  | { op: 'almostHatch' }
  | { op: 'tarotTicket' }
  | { op: 'reset' };
