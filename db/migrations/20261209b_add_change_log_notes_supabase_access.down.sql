-- Down Migration: remove the release note of REQ-20261203-10.
DELETE FROM change_log WHERE change_date = DATE '2026-12-03' AND detail LIKE 'REQ-20261203-10:%';
