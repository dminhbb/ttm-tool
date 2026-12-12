-- Rollback: xoá release notes của build 261210.1616 (REQ-20261210-06).
DELETE FROM change_log WHERE change_date = DATE '2026-12-10' AND version = '261210.1616';
