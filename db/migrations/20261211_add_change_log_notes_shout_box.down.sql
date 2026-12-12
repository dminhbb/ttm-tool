-- Rollback: xoá release notes của build 261211.1144 (REQ-20261211-01, Shout box).
DELETE FROM change_log WHERE change_date = DATE '2026-12-11' AND version = '261211.1144';
