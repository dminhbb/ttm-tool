-- Down Migration: remove the release note about the install file.
DELETE FROM change_log WHERE change_date = DATE '2026-12-03' AND detail LIKE 'REQ-20261203-10: File cài đặt%';
