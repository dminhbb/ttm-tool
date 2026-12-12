-- Rollback: xoá release notes của build 261212.1910 (REQ-20261212-03, MCP calculate_ttm_baseline).
DELETE FROM change_log WHERE change_date = DATE '2026-12-12' AND version = '261212.1910';
