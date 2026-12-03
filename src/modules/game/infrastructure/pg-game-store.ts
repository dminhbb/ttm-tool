import 'server-only';
import pool from '@/lib/db';
import type { FeedItem, FeedPrefs } from '../domain/feed';
import type { PlayerState } from '../domain/types';
import type { FeedDraft, GameStore, PlayerRecord, RngLogDraft } from '../application/game-store';

interface StateRow { state: PlayerState; lastHeartbeatMs: string | null }
interface FeedRow { id: string; actorUserId: number; type: FeedItem['type']; visibility: FeedItem['visibility']; eventDate: string; payload: FeedItem['payload'] }

/** Postgres store over the tables of db/migrations/20261207_game_pet.sql (GAME_STORE=db). */
export class PgGameStore implements GameStore {
  readonly kind = 'db' as const;

  async mutatePlayer<T>(userId: string, fn: (current: PlayerRecord | null) => { record: PlayerRecord; result: T }): Promise<T> {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const found = await client.query<StateRow>(
        `SELECT state, (extract(epoch FROM last_heartbeat_at) * 1000)::bigint::text AS "lastHeartbeatMs" FROM game_player_states WHERE user_id = $1 FOR UPDATE;`,
        [Number(userId)],
      );
      const row = found.rows[0];
      const current: PlayerRecord | null = row
        ? { state: row.state, lastHeartbeatAt: row.lastHeartbeatMs === null ? null : Number(row.lastHeartbeatMs) }
        : null;
      const { record, result } = fn(current);
      await client.query(
        `INSERT INTO game_player_states (user_id, state, last_heartbeat_at, updated_at)
         VALUES ($1, $2::jsonb, $3, now())
         ON CONFLICT (user_id) DO UPDATE SET state = EXCLUDED.state, last_heartbeat_at = EXCLUDED.last_heartbeat_at, updated_at = now();`,
        [Number(userId), JSON.stringify(record.state), record.lastHeartbeatAt === null ? null : new Date(record.lastHeartbeatAt).toISOString()],
      );
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async getPlayers(userIds: string[]): Promise<Map<string, PlayerState>> {
    const ids = userIds.map(Number).filter(Number.isInteger);
    if (ids.length === 0) return new Map();
    const r = await pool.query<{ userId: number; state: PlayerState }>(
      `SELECT user_id AS "userId", state FROM game_player_states WHERE user_id = ANY($1::int[]);`, [ids],
    );
    return new Map(r.rows.map((row) => [String(row.userId), row.state]));
  }

  async listPlayers(limit: number): Promise<Map<string, PlayerState>> {
    const r = await pool.query<{ userId: number; state: PlayerState }>(
      `SELECT user_id AS "userId", state FROM game_player_states ORDER BY updated_at DESC LIMIT $1;`, [limit],
    );
    return new Map(r.rows.map((row) => [String(row.userId), row.state]));
  }

  async deletePlayer(userId: string): Promise<void> {
    await pool.query('DELETE FROM game_player_states WHERE user_id = $1;', [Number(userId)]);
  }

  async appendFeed(drafts: FeedDraft[]): Promise<void> {
    for (const d of drafts) {
      await pool.query(
        `INSERT INTO game_feed (actor_user_id, type, visibility, event_date, payload) VALUES ($1, $2, $3, $4, $5::jsonb);`,
        [Number(d.actorId), d.type, d.visibility, d.date, JSON.stringify(d.payload)],
      );
    }
  }

  async listFeedFor(viewerId: string, sinceDate: string, limit: number): Promise<FeedItem[]> {
    const r = await pool.query<FeedRow>(
      `SELECT id::text AS id, actor_user_id AS "actorUserId", type, visibility, event_date::text AS "eventDate", payload
       FROM game_feed
       WHERE event_date >= $2 AND (visibility = 'public' OR actor_user_id = $1)
       ORDER BY id DESC LIMIT $3;`,
      [Number(viewerId), sinceDate, limit],
    );
    return r.rows.map((row) => ({
      id: `f${row.id}`, seq: Number(row.id), date: row.eventDate, type: row.type, actorId: String(row.actorUserId),
      visibility: row.visibility, payload: row.payload,
    }));
  }

  async getPrefs(userId: string): Promise<FeedPrefs | null> {
    const r = await pool.query<{ prefs: FeedPrefs }>('SELECT prefs FROM game_feed_prefs WHERE user_id = $1;', [Number(userId)]);
    return r.rows[0]?.prefs ?? null;
  }

  async savePrefs(userId: string, prefs: FeedPrefs): Promise<void> {
    await pool.query(
      `INSERT INTO game_feed_prefs (user_id, prefs, updated_at) VALUES ($1, $2::jsonb, now())
       ON CONFLICT (user_id) DO UPDATE SET prefs = EXCLUDED.prefs, updated_at = now();`,
      [Number(userId), JSON.stringify(prefs)],
    );
  }

  async appendRngLog(entries: RngLogDraft[]): Promise<void> {
    for (const e of entries) {
      await pool.query(
        `INSERT INTO game_rng_log (user_id, event_date, odds, roll, variant_roll, result, clover, forced)
         VALUES ($1, $2, $3::jsonb, $4, $5, $6, $7, $8);`,
        [Number(e.userId), e.date, JSON.stringify(e.odds), e.roll, e.variantRoll, e.result, e.clover, e.forced],
      );
    }
  }
}
