import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { calculateBaselineBatch, TTM_BASELINE_MAX_INPUTS } from '../ttm-baseline-mcp';
import { makeContext, POLICIES } from '../scoring/__tests__/fixtures';

// Mẫu của TTM Calculator: ngày nghỉ 24/11/2026, CT-Lv12 = 15 ngày làm việc.
const ctx = makeContext({ holidays: { holidays: new Set(['2026-11-24']), workdays: new Set() } });
// Thêm ngân sách Lv34 để thử loại / level khác.
const ctxMore = makeContext({
  holidays: ctx.holidays,
  ttmPolicies: [...POLICIES,
    { epicComplexityType: 'CT-Lv34', fromTtmField: 'START_DATE', isActive: true, toTtmField: 'R4G_DATE', ttmType: 'TTM_CNTT', workingDays: 25 },
    { epicComplexityType: 'TNM-Lv34', fromTtmField: 'START_DATE', isActive: true, toTtmField: 'R4G_DATE', ttmType: 'TTM_CNTT', workingDays: 40 }],
});
const FAIL = 'Không có kết quả tính toán. ';
const sample = { requestType: 'Cải tiến', requirementLevel: '2', startDate: '2026-11-11' };

const parse = (text: string) => JSON.parse(text) as { ketQua: Array<Record<string, unknown>>; khongTinhDuoc?: Array<{ viTri: number; loi: string }> };

describe('MCP calculate_ttm_baseline — kết quả hợp lệ', () => {
  it('trả đúng các mốc của TTM Calculator', () => {
    const { ketQua, khongTinhDuoc } = parse(calculateBaselineBatch([sample], ctx));
    assert.equal(khongTinhDuoc, undefined);
    assert.deepEqual(ketQua, [{
      loaiYeuCau: 'Cải tiến',
      requirementLevel: 2,
      startDate: '2026-11-11',
      thoiGianTtmCntt: 15,
      cacPha: [
        { tenPha: 'DESIGN', ngayBatDau: '2026-11-11', ngayKetThuc: '2026-11-13' },
        { tenPha: 'DEV', ngayBatDau: '2026-11-16', ngayKetThuc: '2026-11-19' },
        { tenPha: 'TEST', ngayBatDau: '2026-11-20', ngayKetThuc: '2026-11-26' },
        { tenPha: 'Pentest & Change', ngayBatDau: '2026-11-27', ngayKetThuc: '2026-12-01' },
      ],
      ngayR4gDuKien: '2026-12-02',
      ngayGoliveDuKien: '2026-12-09',
    }]);
  });

  it('nhận viết tắt / không dấu, level dạng số, ngày d/m/yyyy', () => {
    const { ketQua } = parse(calculateBaselineBatch([
      { requestType: 'cai tien', requirementLevel: 2, startDate: '11/11/2026' },
      { requestType: 'CT', requirementLevel: ' 2 ', startDate: '2026-11-11' },
    ], ctx));
    assert.equal(ketQua.length, 2);
    for (const item of ketQua) {
      assert.equal(item.loaiYeuCau, 'Cải tiến');
      assert.equal(item.startDate, '2026-11-11');
      assert.equal(item.ngayR4gDuKien, '2026-12-02');
    }
    assert.equal(parse(calculateBaselineBatch([{ requestType: 'tnm', requirementLevel: 3, startDate: '2026-11-11' }], ctxMore)).ketQua[0].loaiYeuCau, 'Tính năng mới');
  });
});

describe('MCP calculate_ttm_baseline — lỗi đầu vào', () => {
  it('thiếu thông tin bắt buộc → chuỗi lỗi, không ném lỗi', () => {
    assert.equal(calculateBaselineBatch([{ requirementLevel: '2', startDate: '2026-11-11' }], ctx), `${FAIL}Thiếu Loại yêu cầu.`);
    assert.equal(calculateBaselineBatch([{ requestType: 'Cải tiến', startDate: '2026-11-11' }], ctx), `${FAIL}Thiếu Requirement level.`);
    assert.equal(calculateBaselineBatch([{ requestType: 'Cải tiến', requirementLevel: '2', startDate: '' }], ctx), `${FAIL}Thiếu Start date.`);
    assert.equal(calculateBaselineBatch([{ requestType: null, requirementLevel: null, startDate: null }], ctx), `${FAIL}Thiếu Loại yêu cầu, Requirement level, Start date.`);
  });

  it('giá trị sai: loại lạ, level 5, ngày không tồn tại, năm ngoài 2000–2100', () => {
    assert.equal(calculateBaselineBatch([{ ...sample, requestType: 'abc' }], ctx), `${FAIL}Loại yêu cầu không hợp lệ.`);
    assert.equal(calculateBaselineBatch([{ ...sample, requirementLevel: '5' }], ctx), `${FAIL}Requirement level phải là 1, 2, 3 hoặc 4.`);
    assert.equal(calculateBaselineBatch([{ ...sample, startDate: '31/02/2026' }], ctx), `${FAIL}Start date không hợp lệ.`);
    assert.equal(calculateBaselineBatch([{ ...sample, startDate: '1999-01-04' }], ctx), `${FAIL}Start date không hợp lệ.`);
    assert.equal(calculateBaselineBatch([{ ...sample, startDate: 'ngày mai' }], ctx), `${FAIL}Start date không hợp lệ.`);
  });

  it('không có danh sách / rỗng / quá 50 / phần tử không phải object', () => {
    assert.equal(calculateBaselineBatch(undefined, ctx), `${FAIL}Thiếu danh sách thông tin đầu vào (inputs).`);
    assert.equal(calculateBaselineBatch([], ctx), `${FAIL}Thiếu danh sách thông tin đầu vào (inputs).`);
    assert.equal(calculateBaselineBatch(Array.from({ length: TTM_BASELINE_MAX_INPUTS + 1 }, () => sample), ctx), `${FAIL}Tối đa ${TTM_BASELINE_MAX_INPUTS} bộ thông tin mỗi lần gọi.`);
    assert.equal(calculateBaselineBatch(['x'], ctx), `${FAIL}Thiếu Loại yêu cầu, Requirement level, Start date.`);
  });

  it('Phân loại sai Epic (Sản phẩm Level 2) bị từ chối, nêu lý do', () => {
    const text = calculateBaselineBatch([{ requestType: 'Sản phẩm', requirementLevel: '2', startDate: '2026-11-11' }], ctx);
    assert.ok(text.startsWith(`${FAIL}`), text);
    assert.ok(text.includes('SP-Lv12') && text.includes('Phân loại sai Epic'), text);
  });

  it('loại Epic chưa có bộ ngân sách TTM-CNTT bị từ chối, nêu lý do', () => {
    const text = calculateBaselineBatch([sample], makeContext({ ttmPolicies: [] }));
    assert.ok(text.startsWith(`${FAIL}`), text);
    assert.ok(text.includes('CT-Lv12') && text.includes('ngân sách'), text);
  });
});

describe('MCP calculate_ttm_baseline — nhiều bộ đầu vào', () => {
  it('giữ kết quả của bộ hợp lệ, liệt kê bộ lỗi (viTri tính từ 1)', () => {
    const out = parse(calculateBaselineBatch([sample, { ...sample, requirementLevel: '9' }, { ...sample, requestType: 'Cải tiến', requirementLevel: '3' }], ctxMore));
    assert.equal(out.ketQua.length, 2);
    assert.deepEqual(out.khongTinhDuoc, [{ viTri: 2, loi: 'Requirement level phải là 1, 2, 3 hoặc 4.' }]);
  });

  it('tất cả đều lỗi → chuỗi lỗi có số thứ tự từng bộ', () => {
    const text = calculateBaselineBatch([{ ...sample, requestType: 'x' }, { ...sample, startDate: '' }], ctx);
    assert.equal(text, `${FAIL}Bộ 1: Loại yêu cầu không hợp lệ. Bộ 2: Thiếu Start date.`);
  });
});
