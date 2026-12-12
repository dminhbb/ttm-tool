# MCP tool `calculate_ttm_baseline` — design (REQ-20261212-03)

Owner approval: 2026-12-12 (chat).

## Intent
A chatbot using the MCP server must be able to ask "when are the phases of an Epic with this Loại yêu cầu / Requirement
level / Start date?" and get the SAME numbers as the TTM Calculator screen (`/ttm-calculator`), for one or many inputs.

## Goals
- New MCP tool `calculate_ttm_baseline`, input `inputs`: array (1..50) of `{requestType, requirementLevel, startDate}`.
- Output JSON per valid input: `loaiYeuCau`, `requirementLevel`, `startDate`, `thoiGianTtmCntt` (working days),
  `cacPha` = 4 items `{tenPha, ngayBatDau, ngayKetThuc}` for DESIGN, DEV, TEST, Pentest & Change, `ngayR4gDuKien`,
  `ngayGoliveDuKien`. Dates `YYYY-MM-DD`.
- Invalid / incomplete input → text `Không có kết quả tính toán. {lỗi cụ thể}`.
- Batch: results only for valid inputs; when some inputs are invalid and some valid, an extra `khongTinhDuoc`
  array (`viTri`, `loi`) lists the dropped ones. When none is valid the plain text above is returned.

## Non-goals
No new screen, no schema change, no stored data, no new scoring rule, no accepting Created date / idea-approved date.

## Constraints / decisions (my calls, flagged to the owner)
- Reuse `calculateTtm` + `loadScoringContext` (context loaded ONCE per call for the whole batch). Result equals the
  Calculator screen, so Pentest & Change ends the working day before R4G (not the real-Epic baseline).
- Tolerant input: request type via `toCalculatorRequestType` (abbreviations, no diacritics), level 1–4 (string or number),
  date `YYYY-MM-DD` or `d/m/yyyy`; year limits of `parseCalculatorRequest` (2000–2100) apply.
- Also errors: misclassified Epic (`misclassifiedEpic`), no Bộ ngân sách / no phases (`rows` empty), phase without date.
- Gate: `MCP_TOOL_FEATURES.calculate_ttm_baseline = ttm_calculator` (screen "TTM Calculator"); no role gate.
- MCP server version 1.4.0 → 1.5.0 and the `instructions` text mentions the tool.

## Approaches
1. **One tool with an `inputs` array (chosen)** — one round trip, one config load.
2. One call per Epic — simpler schema but N round trips and N config loads; rejected.
3. REST endpoint only — not what was asked (MCP service).

## Left to the builder
Pure formatting/validation in `src/lib/ttm-baseline-mcp.ts` (no DB) + unit tests; handler in `mcp-server.ts`.
