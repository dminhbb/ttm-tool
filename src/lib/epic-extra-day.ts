/**
 * "Epic extra day(s)" (REQ-20261130-06) — issues.epic_extra_day, do crawl tool cung cấp (CSV Epic_Extra_Day).
 * Số ngày LÀM VIỆC được cộng thêm vào NGÀY KẾT THÚC THỰC TẾ (r4g_date / e2e end) rồi mới so với Target cũ,
 * trong đánh giá pass/fail TTM-CNTT (QLDA) & TTM-E2E — dùng để ghi nhận thời gian làm thêm vượt hạn. NULL/0 =
 * không nới thời hạn (hành vi như cũ). Không dời Target hiển thị.
 */

/**
 * Parse + validate giá trị crawl thành số nguyên không âm: empty/blank → null; giá trị không phải số
 * nguyên không âm (e.g. "abc", "-2", "1.5") → null, để một cell lỗi không bao giờ làm hỏng scoring.
 */
export function epicExtraDayToInt(value: string | undefined): number | null {
  if (!value) return null;
  const n = Number(value.trim());
  return Number.isInteger(n) && n >= 0 ? n : null;
}
