/**
 * HTTP contract of `/api/game/*` (REQ-20261201-01). Types only plus small pure helpers, safe to import from
 * client components. Domain types are re-exported so the UI never reaches into `domain/` directly.
 */
import type { IsoDate } from './domain/dates';
import type { FeedItem, FeedPrefs, PublicFeedType } from './domain/feed';
import type { TarotTopic } from './domain/tarot-readings';
import type { Buff, BuffType, Egg, NoelDraw, NoelItem, Pet, Species, TarotDraw, Variant } from './domain/types';

export type { IsoDate, FeedItem, FeedPrefs, PublicFeedType, Egg, Pet, Species, Variant, Buff, BuffType, TarotDraw, TarotTopic, NoelItem, NoelDraw };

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
  | { type: 'pet_frozen'; pet: PetView }
  | { type: 'pet_unfrozen'; pet: PetView }
  | { type: 'pet_dead'; pet: PetView; reason: 'second_starvation' | 'not_recalled' }
  | { type: 'tarot_ticket' }
  | { type: 'buff_expired'; buff: BuffType }
  | { type: 'noel_ticket' }
  | { type: 'noel_drawn'; item: NoelItem | null; outcome: 'pending' | 'skipped' | 'missed' }
  | { type: 'noel_expired' }
  | { type: 'pet_born'; pet: PetView; gifted: boolean }
  | { type: 'pair_birth_skipped' };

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
  /** The collection (max 5): living pets, including away and frozen ones. At most one is being raised (REQ-20261203-10). */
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
  /** Christmas programme (REQ-20261209-01). */
  noel: NoelView;
  /** Noel "what's new" popup (REQ-20261209-02): from 06:00 10/12/2026 server time, once per player, never with `showIntro`. */
  showNoelPopup: boolean;
  /** Pairing requests other players sent to this player and that wait for an answer. */
  incomingPairRequests: number;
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

/** Christmas programme part of the state: login streak, draw ticket, the prize waiting for a pet, recent draws. */
export interface NoelView {
  /** Today (server clock) is inside the event window: draws and pairing requests are possible, the Zoo wears its Christmas look. */
  open: boolean;
  startOn: IsoDate;
  endOn: IsoDate;
  streak: number;
  streakDays: number;
  ticket: { grantedOn: IsoDate } | null;
  prize: { item: NoelItem; wonOn: IsoDate } | null;
  /** Newest first, at most 10. */
  draws: NoelDraw[];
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
  | { action: 'freeze'; petId: string }
  | { action: 'unfreeze'; petId: string }
  | { action: 'dismissIntro' }
  | { action: 'drawNoel' }
  | { action: 'attachNoel'; petId: string }
  | { action: 'dismissNoelPopup' };

/** GET /api/game/zoo: every colleague's pets that are at home or frozen, for the shared lawn. */
export interface ZooResident {
  petId: string;
  name: string;
  species: Species;
  variant: Variant;
  level: number;
  mood: 'happy' | 'hungry';
  /** Frozen pets stand still on the lawn with a 🧊 (PT-22). */
  frozen: boolean;
  ownerId: number;
  ownerName: string;
  mine: boolean;
  /** Christmas accessories being worn (REQ-20261209-01). */
  noelItems: NoelItem[];
  /** Id of the active pair this pet is in (the pair walks hand in hand), or null. */
  pairId: string | null;
  /** The partner's pet id for an active pair. */
  partnerPetId: string | null;
  /** The pet or its partner owns the sleigh: both ride it. */
  rideSleigh: boolean;
  /** In a pending request or an active pair: cannot be asked for a new pairing. */
  pairBusy: boolean;
}

/** One side of a pairing, as shown to the viewer. */
export interface PairSideView {
  userId: number;
  ownerName: string;
  petId: string;
  petName: string;
  species: Species;
  variant: Variant;
  level: number;
  mine: boolean;
}

export interface PairView {
  id: string;
  status: 'pending' | 'active';
  /** incoming: someone asks the viewer; outgoing: the viewer asked; active: paired. */
  role: 'incoming' | 'outgoing' | 'active';
  mine: PairSideView;
  partner: PairSideView;
  requestedOn: IsoDate;
  startedOn: IsoDate | null;
  /** Date the next baby is due (active pairs). */
  nextBirthOn: IsoDate | null;
  births: number;
}

/** GET/POST /api/game/pairs: the pairs of the signed-in player. */
export interface GamePairsResponse {
  /** New requests are possible (the Christmas event is open). */
  open: boolean;
  pairs: PairView[];
}

/** POST /api/game/pairs. `end` declines a request, cancels an own request or ends an active pair. */
export type GamePairCommand =
  | { op: 'request'; petId: string; targetUserId: number; targetPetId: string }
  | { op: 'accept'; pairId: string }
  | { op: 'end'; pairId: string };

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
  | { op: 'almostLevel3' }
  | { op: 'tarotTicket' }
  | { op: 'noelTicket' }
  | { op: 'reset' };
