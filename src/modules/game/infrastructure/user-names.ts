import 'server-only';
import pool from '@/lib/db';

/** Read-only: users.id of each login, the e-mail part before "@" (case-insensitive). Unknown logins are left out. */
export async function loadUserIdsByLogin(logins: string[]): Promise<Map<string, number>> {
  const wanted = [...new Set(logins.map((l) => l.trim().toLowerCase()).filter((l) => /^[a-z0-9._-]{1,100}$/.test(l)))];
  if (wanted.length === 0) return new Map();
  const r = await pool.query<{ id: number; login: string }>(
    `SELECT id, lower(split_part(email, '@', 1)) AS login FROM users WHERE lower(split_part(email, '@', 1)) = ANY($1::text[]);`,
    [wanted],
  );
  return new Map(r.rows.map((row) => [row.login, row.id]));
}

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
