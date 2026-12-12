import type { FeedItem, FeedPrefs } from '../domain/feed';
import type { PairRecord } from '../domain/pairing';
import type { OddsRow, PlayerState } from '../domain/types';

export interface PlayerRecord {
  state: PlayerState;
  /** Epoch ms of the last heartbeat that earned time (BR-06: shared by all tabs and devices). */
  lastHeartbeatAt: number | null;
}

export type FeedDraft = Omit<FeedItem, 'id' | 'seq'>;

export interface RngLogDraft {
  userId: string;
  date: string;
  odds: OddsRow[];
  roll: number;
  variantRoll: number;
  result: string;
  clover: boolean;
  forced: boolean;
}

/**
 * Everything a pairing command may touch, all in one transaction (REQ-20261209-01). Players loaded here stay locked
 * until the transaction ends, and every write is rolled back if the callback throws.
 */
export interface GameTx {
  /** Every pending and active pair. */
  openPairs(): Promise<PairRecord[]>;
  /** Inserts the pair when `id` is '' (the returned copy has its new id), otherwise updates it. */
  savePair(pair: PairRecord): Promise<PairRecord>;
  loadPlayer(userId: string): Promise<PlayerRecord | null>;
  savePlayer(userId: string, record: PlayerRecord): Promise<void>;
}

/** Persistence seam of the game. `memory` for local development (no migration), `db` once
 * `db/migrations/20261207_game_pet.sql` and `20261210_game_pet_pairs.sql` are applied. */
export interface GameStore {
  readonly kind: 'memory' | 'db';
  /** Pending and active pairs (REQ-20261209-01), without locking anything. */
  listOpenPairs(): Promise<PairRecord[]>;
  /** Runs `fn` as the only pairing transaction at a time (pairs and the players they touch change together). */
  transact<T>(fn: (tx: GameTx) => Promise<T>): Promise<T>;
  /** Runs `fn` on one player's record atomically (one writer per user at a time). */
  mutatePlayer<T>(userId: string, fn: (current: PlayerRecord | null) => { record: PlayerRecord; result: T }): Promise<T>;
  getPlayers(userIds: string[]): Promise<Map<string, PlayerState>>;
  /** Most recently active players first (Sở thú). */
  listPlayers(limit: number): Promise<Map<string, PlayerState>>;
  deletePlayer(userId: string): Promise<void>;
  appendFeed(drafts: FeedDraft[]): Promise<void>;
  /** Newest first: every public entry plus the viewer's own private ones, not older than `sinceDate`. */
  listFeedFor(viewerId: string, sinceDate: string, limit: number): Promise<FeedItem[]>;
  getPrefs(userId: string): Promise<FeedPrefs | null>;
  savePrefs(userId: string, prefs: FeedPrefs): Promise<void>;
  appendRngLog(entries: RngLogDraft[]): Promise<void>;
}
