import type { FeedItem, FeedPrefs } from '../domain/feed';
import type { PlayerState } from '../domain/types';
import type { FeedDraft, GameStore, PlayerRecord, RngLogDraft } from '../application/game-store';

const RNG_LOG_LIMIT = 500;

/** In-process store for local development (decision 3c: no migration yet). Data is lost on restart. */
export class MemoryGameStore implements GameStore {
  readonly kind = 'memory' as const;
  private readonly players = new Map<string, PlayerRecord>();
  private readonly prefs = new Map<string, FeedPrefs>();
  private feed: FeedItem[] = [];
  private seq = 1;
  readonly rngLog: RngLogDraft[] = [];

  async mutatePlayer<T>(userId: string, fn: (current: PlayerRecord | null) => { record: PlayerRecord; result: T }): Promise<T> {
    // Synchronous between read and write, so no other request can interleave in one Node process.
    const current = this.players.get(userId);
    const { record, result } = fn(current ? structuredClone(current) : null);
    this.players.set(userId, structuredClone(record));
    return result;
  }

  async getPlayers(userIds: string[]): Promise<Map<string, PlayerState>> {
    const out = new Map<string, PlayerState>();
    for (const id of userIds) {
      const r = this.players.get(id);
      if (r) out.set(id, structuredClone(r.state));
    }
    return out;
  }

  async listPlayers(limit: number): Promise<Map<string, PlayerState>> {
    const out = new Map<string, PlayerState>();
    for (const [id, r] of [...this.players.entries()].reverse().slice(0, limit)) out.set(id, structuredClone(r.state));
    return out;
  }

  async deletePlayer(userId: string): Promise<void> {
    this.players.delete(userId);
    this.prefs.delete(userId);
    this.feed = this.feed.filter((f) => f.actorId !== userId);
  }

  async appendFeed(drafts: FeedDraft[]): Promise<void> {
    for (const d of drafts) {
      this.feed.push({ ...d, id: `f${this.seq}`, seq: this.seq });
      this.seq += 1;
    }
  }

  async listFeedFor(viewerId: string, sinceDate: string, limit: number): Promise<FeedItem[]> {
    return this.feed
      .filter((f) => f.date >= sinceDate && (f.visibility === 'public' || f.actorId === viewerId))
      .sort((a, b) => b.seq - a.seq)
      .slice(0, limit)
      .map((f) => structuredClone(f));
  }

  async getPrefs(userId: string): Promise<FeedPrefs | null> {
    const p = this.prefs.get(userId);
    return p ? structuredClone(p) : null;
  }

  async savePrefs(userId: string, prefs: FeedPrefs): Promise<void> {
    this.prefs.set(userId, structuredClone(prefs));
  }

  async appendRngLog(entries: RngLogDraft[]): Promise<void> {
    this.rngLog.unshift(...entries);
    this.rngLog.length = Math.min(this.rngLog.length, RNG_LOG_LIMIT);
  }
}
