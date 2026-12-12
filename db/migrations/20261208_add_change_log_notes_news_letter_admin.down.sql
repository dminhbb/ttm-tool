-- Down Migration: remove the release note of REQ-20261208.
DELETE FROM change_log WHERE change_date = DATE '2026-12-08' AND detail LIKE 'REQ-20261208:%';
