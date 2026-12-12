-- Down Migration: remove the release notes of build 261204.1007 (04/12/2026).
DELETE FROM change_log WHERE change_date = DATE '2026-12-04' AND version = '261204.1007';
