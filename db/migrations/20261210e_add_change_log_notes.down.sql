-- Rollback: xoá release notes của build 261210.0843 (REQ-20261210-01).
DELETE FROM change_log WHERE change_date = DATE '2026-12-10' AND version = '261210.0843';
