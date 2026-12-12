import { calculateTtm, phaseDisplayLabel, type CalculatorPhaseRow, type TtmCalculatorInput, type TtmCalculatorResult } from '@/lib/ttm-calculator';
import { parseCalculatorRequest } from '@/lib/ttm-calculator-request';
import { toCalculatorRequestType } from '@/lib/ttm-calculator-text';
import type { ScoringContext } from '@/lib/scoring/types';

/**
 * MCP tool `calculate_ttm_baseline` (REQ-20261212-03) — baseline các khâu của Epic giả định, cùng kết quả với màn TTM
 * Calculator. Pure: không DB, không clock; caller nạp `ScoringContext` một lần cho cả lô (mcp-server.ts).
 *
 * Đầu vào mỗi bộ: Loại yêu cầu, Requirement level, Start date. Khoan dung với cách viết (viết tắt, không dấu, level là số,
 * ngày `d/m/yyyy`) nhưng giới hạn giá trị lấy từ `parseCalculatorRequest` (dùng chung với màn hình và API).
 */

/** Số bộ đầu vào tối đa mỗi lần gọi (mỗi bộ tốn CPU đếm ngày làm việc). */
export const TTM_BASELINE_MAX_INPUTS = 50;
/** Tiền tố cố định của chuỗi báo lỗi (chủ sản phẩm yêu cầu 2026-12-12). */
export const TTM_BASELINE_NO_RESULT = 'Không có kết quả tính toán.';
/** Các pha trả về, theo thứ tự (R4G và Golive trả riêng). */
const REPORTED_PHASES = ['DESIGN', 'DEV', 'TEST', 'PENTEST'] as const;

type Outcome<T> = { error: string } | { value: T };

export interface TtmBaselineItem {
  cacPha: Array<{ ngayBatDau: string; ngayKetThuc: string; tenPha: string }>;
  loaiYeuCau: string;
  ngayGoliveDuKien: string;
  ngayR4gDuKien: string;
  requirementLevel: number;
  startDate: string;
  thoiGianTtmCntt: number;
}

function isBlank(value: unknown): boolean {
  return value === undefined || value === null || (typeof value === 'string' && value.trim() === '') || (typeof value === 'number' && Number.isNaN(value));
}

/** `d/m/yyyy` (phân cách `/`, `.` hoặc `-`) → `YYYY-MM-DD`; chuỗi khác giữ nguyên để `parseCalculatorRequest` kiểm tra. */
function toIsoDate(value: string): string {
  const match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(value);
  return match ? `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}` : value;
}

/** Kiểm tra và chuẩn hoá một bộ đầu vào thô (từ chatbot) thành đầu vào của TTM Calculator. */
function parseBaselineInput(raw: unknown): Outcome<TtmCalculatorInput> {
  const record = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const missing = [
    isBlank(record.requestType) ? 'Loại yêu cầu' : null,
    isBlank(record.requirementLevel) ? 'Requirement level' : null,
    isBlank(record.startDate) ? 'Start date' : null,
  ].filter((name): name is string => name !== null);
  if (missing.length > 0) return { error: `Thiếu ${missing.join(', ')}.` };

  const requestTypeText = String(record.requestType).trim();
  const parsed = parseCalculatorRequest({
    requestType: toCalculatorRequestType(requestTypeText) ?? requestTypeText,
    requirementLevel: String(record.requirementLevel).trim(),
    startDate: typeof record.startDate === 'string' ? toIsoDate(record.startDate.trim()) : record.startDate,
  });
  return 'error' in parsed ? { error: parsed.error } : { value: parsed.value };
}

/** Lý do một kết quả của Calculator không dùng được (hoặc null). */
function unusableReason(result: TtmCalculatorResult): string | null {
  if (result.misclassifiedEpic) {
    return `Loại Epic ${result.complexity} thuộc nhóm "Phân loại sai Epic" (loại yêu cầu này chỉ có ở Requirement level 3-4).`;
  }
  if (result.totalCnttWorkingDays === null || !result.r4gDate || !result.goliveDate) {
    return `Chưa có bộ ngân sách TTM-CNTT cho loại Epic ${result.complexity}.`;
  }
  return null;
}

function phaseRowOf(result: TtmCalculatorResult, key: (typeof REPORTED_PHASES)[number]): CalculatorPhaseRow | undefined {
  return result.rows.find((row) => row.key === key);
}

/** Gói kết quả của Calculator thành các trường trả cho chatbot. */
function toBaselineItem(input: TtmCalculatorInput, result: TtmCalculatorResult): Outcome<TtmBaselineItem> {
  const reason = unusableReason(result);
  if (reason) return { error: reason };
  const cacPha: TtmBaselineItem['cacPha'] = [];
  for (const key of REPORTED_PHASES) {
    const row = phaseRowOf(result, key);
    if (!row?.fromDate || !row.toDate) {
      return { error: `Pha ${phaseDisplayLabel(key)} không có ngày làm việc nào (ngân sách TTM-CNTT của ${result.complexity} quá nhỏ).` };
    }
    cacPha.push({ tenPha: phaseDisplayLabel(key), ngayBatDau: row.fromDate, ngayKetThuc: row.toDate });
  }
  return {
    value: {
      loaiYeuCau: input.requestType,
      requirementLevel: Number(input.requirementLevel),
      startDate: input.startDate,
      thoiGianTtmCntt: result.totalCnttWorkingDays as number,
      cacPha,
      ngayR4gDuKien: result.r4gDate as string,
      ngayGoliveDuKien: result.goliveDate as string,
    },
  };
}

/**
 * Tính baseline cho cả lô. Trả JSON `{ ketQua, khongTinhDuoc? }` (chỉ gồm các bộ hợp lệ; `khongTinhDuoc` liệt kê bộ bị bỏ,
 * `viTri` tính từ 1) hoặc, khi không bộ nào tính được, chuỗi `Không có kết quả tính toán. {lỗi}`.
 */
export function calculateBaselineBatch(rawInputs: unknown, ctx: ScoringContext): string {
  if (!Array.isArray(rawInputs) || rawInputs.length === 0) return `${TTM_BASELINE_NO_RESULT} Thiếu danh sách thông tin đầu vào (inputs).`;
  if (rawInputs.length > TTM_BASELINE_MAX_INPUTS) return `${TTM_BASELINE_NO_RESULT} Tối đa ${TTM_BASELINE_MAX_INPUTS} bộ thông tin mỗi lần gọi.`;

  const results: TtmBaselineItem[] = [];
  const skipped: Array<{ loi: string; viTri: number }> = [];
  rawInputs.forEach((raw, index) => {
    const parsed = parseBaselineInput(raw);
    const outcome = 'error' in parsed ? parsed : toBaselineItem(parsed.value, calculateTtm(parsed.value, ctx));
    if ('error' in outcome) skipped.push({ viTri: index + 1, loi: outcome.error });
    else results.push(outcome.value);
  });

  if (results.length === 0) {
    const detail = rawInputs.length === 1 ? skipped[0].loi : skipped.map((item) => `Bộ ${item.viTri}: ${item.loi}`).join(' ');
    return `${TTM_BASELINE_NO_RESULT} ${detail}`;
  }
  return JSON.stringify({ ketQua: results, ...(skipped.length > 0 ? { khongTinhDuoc: skipped } : {}) }, null, 2);
}
