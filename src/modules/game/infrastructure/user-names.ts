import 'server-only';
import pool from '@/lib/db';

/** Read-only: display names for the feed (`users.full_name`, falls back to the e-mail user part). */
export async function loadUserNames(ids: number[]): Promise<Map<number, string>> {
  const valid = [...new Set(ids.filter(Number.isInteger))];
  if (valid.length === 0) return new Map();
  const r = await pool.query<{ id: number; name: string }>(
    `SELECT id, COALESCE(NULLIF(trim(full_name), ''), split_part(email, '@', 1)) AS name FROM users WHERE id = ANY($1::int[]);`,
    [valid],
  );
  return new Map(r.rows.map((row) => [row.id, row.name]));
}
