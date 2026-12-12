-- Rollback: xoá release notes của build 261210.1416 (REQ-20261210-02, REQ-20261210-03).
DELETE FROM change_log WHERE change_date = DATE '2026-12-10' AND version = '261210.1416';
