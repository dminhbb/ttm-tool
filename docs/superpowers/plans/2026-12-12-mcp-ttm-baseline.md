# MCP tool `calculate_ttm_baseline` Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** an MCP tool that returns the TTM Calculator baselines (phases, R4G, Golive) for one or many Epic inputs.

**Architecture:** a pure module `src/lib/ttm-baseline-mcp.ts` parses/validates raw inputs and shapes `calculateTtm`'s
result; the MCP handler loads the ScoringContext once and calls it for the whole batch.

**Tech Stack:** TypeScript, zod, `@modelcontextprotocol/sdk`, node:test.

**Spec:** `docs/superpowers/specs/2026-12-12-mcp-ttm-baseline-design.md`

## Global Constraints
- JSON keys: `loaiYeuCau`, `requirementLevel`, `startDate`, `thoiGianTtmCntt`, `cacPha[{tenPha,ngayBatDau,ngayKetThuc}]`, `ngayR4gDuKien`, `ngayGoliveDuKien`; wrapper `{ketQua, khongTinhDuoc?[{viTri,loi}]}`.
- Failure text starts with exactly `Không có kết quả tính toán. `; dates `YYYY-MM-DD`; batch max 50.
- Phase names: DESIGN, DEV, TEST, Pentest & Change (`phaseDisplayLabel`).

## Review Focus
- Missing / null / empty field → text error, not a protocol error. 51 inputs → text error. Level as number 2 works.
- Input `"tnm"`, `"cai tien"`, date `11/11/2026` accepted. Date `31/02/2026`, year 1999 refused.
- "Phân loại sai Epic" (Sản phẩm Lv2) and a type without Bộ ngân sách refused with a specific reason.
- Mixed batch: valid results kept, invalid listed in `khongTinhDuoc` with 1-based `viTri`.

### Task 1: pure module + tests
**Files:** Create `src/lib/ttm-baseline-mcp.ts`, `src/lib/__tests__/ttm-baseline-mcp.test.ts`.
**Interfaces — Produces:** `TTM_BASELINE_MAX_INPUTS = 50`; `calculateBaselineBatch(rawInputs: unknown, ctx: ScoringContext): string`
(returns the JSON text or the failure text).
- [ ] Write failing tests (sample Epic: Cải tiến, 2, 2026-11-11, holiday 2026-11-24 → total 15; DESIGN 11-11..11-13, DEV 11-16..11-19, TEST 11-20..11-26, Pentest & Change 11-27..12-01, R4G 12-02, Golive 12-09) plus every Review Focus line.
- [ ] Implement with `toCalculatorRequestType`, `parseCalculatorRequest`, `calculateTtm`, `phaseDisplayLabel`.
- [ ] `npm test` passes.

### Task 2: register the tool
**Files:** Modify `src/lib/feature-access.ts` (`MCP_TOOL_FEATURES.calculate_ttm_baseline` → `ttm_calculator`, screen "TTM Calculator"), `src/lib/mcp-server.ts` (handler, version 1.5.0, instructions), `src/lib/__tests__/feature-access.test.ts`.
- [ ] Test that the tool is denied only when `ttm_calculator` is denied; implement; `tsc` + `eslint` clean.

### Task 3: docs and bookkeeping
**Files:** `public/docs/product-guide.html` (16.3 table; `npm run build` syncs `product-guide-content.ts`), `brd/15-mcp-sso-and-reports.md`, `docs/kb/features/ttm-calculator.md`, `daily_change_log.md`, `docs/traceability/TRACEABILITY.md` (REQ-20261212-03), `version.json`, change_log migration.
