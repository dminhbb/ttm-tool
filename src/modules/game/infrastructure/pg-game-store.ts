import 'server-only';
import pool from '@/lib/db';
import type { PoolClient } from 'pg';
import type { FeedItem, FeedPrefs } from '../domain/feed';
import type { PairRecord, PairStatus } from '../domain/pairing';
import type { PlayerState } from '../domain/types';
import type { FeedDraft, GameStore, GameTx, PlayerRecord, RngLogDraft } from '../application/game-store';

interface StateRow { state: PlayerState; lastHeartbeatMs: string | null }
interface FeedRow { id: string; actorUserId: number; type: FeedItem['type']; visibility: FeedItem['visibility']; eventDate: string; payload: FeedItem['payload'] }
interface PairRow {
  id: string; status: PairStatus; requesterId: number; requesterPetId: string; targetId: number; targetPetId: string;
  requestedOn: string; startedOn: string | null; nextBirthOn: string | null; birthsCount: number; endedOn: string | null; endedBy: string | null;
}

const PAIR_COLUMNS = `id::text AS id, status, requester_user_id AS "requesterId", requester_pet_id AS "requesterPetId",
  target_user_id AS "targetId", target_pet_id AS "targetPetId", requested_on::text AS "requestedOn", started_on::text AS "startedOn",
  next_birth_on::text AS "nextBirthOn", births_count AS "birthsCount", ended_on::text AS "endedOn", ended_by AS "endedBy"`;

/** Held for the whole pairing transaction, so two pairing commands never run at the same time. */
const PAIR_LOCK_KEY = 20_261_210;

const toPair = (row: PairRow): PairRecord => ({
  id: row.id, status: row.status, requesterId: String(row.requesterId), requesterPetId: row.requesterPetId,
  targetId: String(row.targetId), targetPetId: row.targetPetId, requestedOn: row.requestedOn, startedOn: row.startedOn,
  nextBirthOn: row.nextBirthOn, birthsCount: row.birthsCount, endedOn: row.endedOn, endedBy: row.endedBy,
});

async function upsertPlayer(db: Pick<PoolClient, 'query'>, userId: string, record: PlayerRecord): Promise<void> {
  await db.query(
    `INSERT INTO game_player_states (user_id, state, last_heartbeat_at, updated_at)
     VALUES ($1, $2::jsonb, $3, now())
     ON CONFLICT (user_id) DO UPDATE SET state = EXCLUDED.state, last_heartbeat_at = EXCLUDED.last_heartbeat_at, updated_at = now();`,
    [Number(userId), JSON.stringify(record.state), record.lastHeartbeatAt === null ? null : new Date(record.lastHeartbeatAt).toISOString()],
  );
}

/** Postgres store over the tables of db/migrations/20261207_game_pet.sql and 20261210_game_pet_pairs.sql (GAME_STORE=db). */
export class PgGameStore implements GameStore {
  readonly kind = 'db' as const;

  async listOpenPairs(): Promise<PairRecord[]> {
    const r = await pool.query<PairRow>(`SELECT ${PAIR_COLUMNS} FROM game_pet_pairs WHERE status <> 'ended' ORDER BY id;`);
    return r.rows.map(toPair);
  }

  async transact<T>(fn: (tx: GameTx) => Promise<T>): Promise<T> {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock($1);', [PAIR_LOCK_KEY]);
      const tx: GameTx = {
        openPairs: async () => (await client.query<PairRow>(`SELECT ${PAIR_COLUMNS} FROM game_pet_pairs WHERE status <> 'ended' ORDER BY id;`)).rows.map(toPair),
        savePair: async (pair) => {
          if (!pair.id) {
            const inserted = await client.query<{ id: string }>(
              `INSERT INTO game_pet_pairs (status, requester_user_id, requester_pet_id, target_user_id, target_pet_id, requested_on)
               VALUES ($1, $2, $3, $4, $5, $6) RETURNING id::text AS id;`,
              [pair.status, Number(pair.requesterId), pair.requesterPetId, Number(pair.targetId), pair.targetPetId, pair.requestedOn],
            );
            return { ...pair, id: inserted.rows[0].id };
          }
          await client.query(
            `UPDATE game_pet_pairs SET status = $2, started_on = $3, next_birth_on = $4, births_count = $5, ended_on = $6, ended_by = $7, updated_at = now()
             WHERE id = $1;`,
            [Number(pair.id), pair.status, pair.startedOn, pair.nextBirthOn, pair.birthsCount, pair.endedOn, pair.endedBy],
          );
          return pair;
        },
        loadPlayer: async (userId) => {
          const found = await client.query<StateRow>(
            `SELECT state, (extract(epoch FROM last_heartbeat_at) * 1000)::bigint::text AS "lastHeartbeatMs" FROM game_player_states WHERE user_id = $1 FOR UPDATE;`,
            [Number(userId)],
          );
          const row = found.rows[0];
          return row ? { state: row.state, lastHeartbeatAt: row.lastHeartbeatMs === null ? null : Number(row.lastHeartbeatMs) } : null;
        },
        savePlayer: (userId, record) => upsertPlayer(client, userId, record),
      };
      const result = await fn(tx);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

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
      await upsertPlayer(client, userId, record);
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
