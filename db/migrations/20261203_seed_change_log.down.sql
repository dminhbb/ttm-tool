-- Roll back the seed inserted by 20261203_seed_change_log.sql (rows for the dates it seeded).
DELETE FROM change_log WHERE change_date IN ('2026-12-03', '2026-12-02', '2026-12-01', '2026-11-30', '2026-11-27');
