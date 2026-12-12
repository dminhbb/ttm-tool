import 'server-only';
import pool from './tmp-db.js';
const cols = await pool.query(
  `SELECT column_name FROM information_schema.columns WHERE table_name='shout_box_messages' AND column_name IN ('username','mentions','recalled_at') ORDER BY column_name;`
);
console.log('columns:', cols.rows.map(r=>r.column_name).join(','));
const tbl = await pool.query(`SELECT to_regclass('public.shout_box_mention_flags') AS t;`);
console.log('flags table:', tbl.rows[0].t);
await pool.end();
