-- Down Migration: restore Supabase's stock grants on schema public and switch row level security off
-- (REQ-20261203-10).
--
-- WARNING: this RE-OPENS the exposure — password hashes, sessions and every table become readable and
-- writable with the anon/publishable key again if the Data API is on. Turn the Data API off first.
-- Does nothing on a database without the anon and authenticated roles. RLS stays on for a table that
-- has since been given a policy. Run the file by hand; it does not edit schema_migrations.
DO $$
DECLARE
  tbl regclass;
BEGIN
  IF (SELECT count(*) FROM pg_roles WHERE rolname IN ('anon', 'authenticated')) < 2 THEN
    RAISE NOTICE 'No anon/authenticated roles (not a Supabase database): nothing to do.';
    RETURN;
  END IF;

  PERFORM set_config('lock_timeout', '5s', true);

  FOR tbl IN
    SELECT c.oid::regclass FROM pg_class c
    WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p') AND c.relrowsecurity
      AND NOT EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid = c.oid)
    ORDER BY c.relname
  LOOP
    EXECUTE format('ALTER TABLE %s DISABLE ROW LEVEL SECURITY', tbl);
  END LOOP;

  GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated;
  GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;
  GRANT EXECUTE ON ALL ROUTINES IN SCHEMA public TO PUBLIC, anon, authenticated;

  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon, authenticated;
  ALTER DEFAULT PRIVILEGES GRANT EXECUTE ON FUNCTIONS TO PUBLIC;
END
$$;
