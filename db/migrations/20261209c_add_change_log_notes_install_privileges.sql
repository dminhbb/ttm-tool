-- Release note of REQ-20261203-10, follow-up: the install file closes the Supabase access itself.
-- Safe to run again.
INSERT INTO change_log (version, change_date, detail)
SELECT '261203.2104', DATE '2026-12-03', 'REQ-20261203-10: File cài đặt CSDL mới tự siết quyền truy cập trên Supabase'
WHERE NOT EXISTS (
  SELECT 1 FROM change_log WHERE change_date = DATE '2026-12-03' AND detail LIKE 'REQ-20261203-10: File cài đặt%'
);
