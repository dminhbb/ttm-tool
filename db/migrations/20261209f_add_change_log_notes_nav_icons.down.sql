-- Down Migration: remove the release note of the larger level-1 menu icons.
DELETE FROM change_log WHERE change_date = DATE '2026-12-03' AND detail = 'REQ-20261203-12: Phóng to icon menu cấp 1';
