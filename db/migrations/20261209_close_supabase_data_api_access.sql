-- Migration: close the Supabase Data API access to schema public (REQ-20261203-10).
--
-- Supabase grants anon / authenticated full rights (SELECT … TRUNCATE) on every object created in public,
-- and row level security was off, so anyone holding the project's anon/publishable key could read
-- password hashes and sessions or change data through /rest/v1. The app never uses that API: it connects
-- with plain Postgres (src/lib/db.ts, scripts/migrate-db.js) as the role that OWNS these tables, which
-- is not affected by the revokes below and bypasses row level security (RLS is not FORCEd).
--
-- Does nothing on a database without the anon and authenticated roles (local / company Postgres):
-- enabling RLS there would hide every row from an application role that does not own the tables.
-- service_role (secret key) is left as it is. Safe to run again.
DO $$
DECLARE
  tbl regclass;
  leftovers text;
BEGIN
  IF (SELECT count(*) FROM pg_roles WHERE rolname IN ('anon', 'authenticated')) < 2 THEN
    RAISE NOTICE 'No anon/authenticated roles (not a Supabase database): nothing to do.';
    RETURN;
  END IF;

  -- ALTER TABLE takes an exclusive lock: give up (and roll everything back) rather than leave the app's
  -- queries queueing behind a migration that is itself waiting. Run it again at a quieter moment.
  PERFORM set_config('lock_timeout', '5s', true);

  -- 1. RLS with no policy = no row is visible or writable to any role that is neither the owner nor BYPASSRLS.
  FOR tbl IN
    SELECT c.oid::regclass FROM pg_class c
    WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p') AND NOT c.relrowsecurity
    ORDER BY c.relname
  LOOP
    EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', tbl);
  END LOOP;

  -- 2. Existing objects. "ALL TABLES" also covers views, materialized views and foreign tables.
  REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC, anon, authenticated;
  REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC, anon, authenticated;
  REVOKE ALL ON ALL ROUTINES IN SCHEMA public FROM PUBLIC, anon, authenticated;

  -- 3. Objects created later by the role running this migration (the role every migration runs as).
  ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM anon, authenticated;
  -- EXECUTE for PUBLIC is Postgres' built-in default: a per-schema REVOKE cannot remove it, only this
  -- database-wide one can (it covers functions this role creates in any schema of this database).
  ALTER DEFAULT PRIVILEGES REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

  -- 4. Fail (and roll back) if anything is still reachable, e.g. an object owned by another role, for
  -- which the REVOKEs above only print a warning. The foreign-key privilege is left out of the lists:
  -- db-import-order.test.ts reads that keyword as a foreign key declaration.
  SELECT string_agg(item, ', ') INTO leftovers
  FROM (
    SELECT c.relname || ' (' || r.rolname || ')' AS item
    FROM pg_class c CROSS JOIN pg_roles r
    WHERE c.relnamespace = 'public'::regnamespace AND r.rolname IN ('anon', 'authenticated')
      AND CASE
            WHEN c.relkind IN ('r', 'p', 'v', 'm', 'f') THEN
              has_table_privilege(r.oid, c.oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, TRIGGER')
              OR has_any_column_privilege(r.oid, c.oid, 'SELECT, INSERT, UPDATE')
            WHEN c.relkind = 'S' THEN has_sequence_privilege(r.oid, c.oid, 'USAGE, SELECT, UPDATE')
            ELSE false
          END
    UNION ALL
    SELECT p.oid::regprocedure::text || ' (' || r.rolname || ')'
    FROM pg_proc p CROSS JOIN pg_roles r
    WHERE p.pronamespace = 'public'::regnamespace AND r.rolname IN ('anon', 'authenticated')
      AND has_function_privilege(r.oid, p.oid, 'EXECUTE')
  ) AS still_open;

  IF leftovers IS NOT NULL THEN
    RAISE EXCEPTION 'anon/authenticated can still reach objects in public: %', left(leftovers, 1000);
  END IF;
END
$$;
