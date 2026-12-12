-- Rollback: xoá release notes của build 261211.1548 (REQ-20261211-03, QLDALÔ).
DELETE FROM change_log WHERE change_date = DATE '2026-12-11' AND version = '261211.1548';
