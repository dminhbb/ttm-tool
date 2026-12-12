-- Rollback: xoá release notes của build 261212.1848 (REQ-20261212-01, sửa QLDALÔ).
DELETE FROM change_log WHERE change_date = DATE '2026-12-12' AND version = '261212.1848';
