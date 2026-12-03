import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { arrangeChoices } from '../multi-select-options';
import { VALID_EPIC_COMPLEXITIES_LIST } from '../epic-complexity';
import { EPIC_COMPLEXITY_TYPES } from '../status-alert-rule-types';
import { ALERT_FILTER_SELECT_OPTIONS, matchesAlertFilter } from '../epic-row-verdicts';

const choices = ['Zeta', 'đạt', 'Beta', 'Alpha 10', 'Alpha 2'].map((label) => ({ label, value: label.toUpperCase() }));
const labels = (list: { label: string }[]) => list.map((item) => item.label);

describe('dropdown dùng chung — tìm kiếm, A-Z, pinned items', () => {
  it('không sort: giữ nguyên thứ tự; sort: A-Z kiểu tiếng Việt, số theo giá trị', () => {
    assert.deepEqual(labels(arrangeChoices(choices).others), ['Zeta', 'đạt', 'Beta', 'Alpha 10', 'Alpha 2']);
    assert.deepEqual(labels(arrangeChoices(choices, { sort: true }).others), ['Alpha 2', 'Alpha 10', 'Beta', 'đạt', 'Zeta']);
  });

  it('pinned tách thành nhóm riêng, cũng A-Z, không lặp lại ở nhóm dưới', () => {
    const arranged = arrangeChoices(choices, { sort: true, pinnedValues: ['ZETA', 'BETA', 'KHÔNG CÓ'] });
    assert.deepEqual(labels(arranged.pinned), ['Beta', 'Zeta']);
    assert.deepEqual(labels(arranged.others), ['Alpha 2', 'Alpha 10', 'đạt']);
  });

  it('tìm không phân biệt hoa/thường và dấu, áp cho cả hai nhóm', () => {
    const arranged = arrangeChoices(choices, { query: 'dat', pinnedValues: ['ZETA'] });
    assert.deepEqual([labels(arranged.pinned), labels(arranged.others)], [[], ['đạt']]);
  });
});

describe('"Loại Epic" dropdown — pinned = 9 tổ hợp hợp lệ, others = 5 "Phân loại sai Epic", mỗi nhóm A-Z', () => {
  const epicChoices = EPIC_COMPLEXITY_TYPES.map((code) => ({ label: code, value: code }));
  const arranged = arrangeChoices(epicChoices, { sort: true, pinnedValues: VALID_EPIC_COMPLEXITIES_LIST });
  const az = (list: string[]) => [...list].sort((a, b) => a.localeCompare(b, 'vi', { numeric: true, sensitivity: 'base' }));

  it('pinned là đủ 9 tổ hợp hợp lệ (A-Z), others là 5 tổ hợp "Phân loại sai Epic" (A-Z)', () => {
    assert.deepEqual(labels(arranged.pinned), az([...VALID_EPIC_COMPLEXITIES_LIST]));
    assert.deepEqual(labels(arranged.others), az(['DV-Lv12', 'GPNT-Lv12', 'HTM-Lv12', 'QT-Lv12', 'SP-Lv12']));
    // 14 = 9 + 5, không trùng lặp giữa hai nhóm.
    assert.equal(arranged.pinned.length + arranged.others.length, EPIC_COMPLEXITY_TYPES.length);
    assert.equal(new Set([...arranged.pinned, ...arranged.others].map((c) => c.value)).size, EPIC_COMPLEXITY_TYPES.length);
  });
});

describe('"Nhận xét" — giá trị Start sớm', () => {
  it('có trong danh sách và lọc đúng Epic mang khuyến nghị REC_EARLY_START', () => {
    assert.ok(ALERT_FILTER_SELECT_OPTIONS.some((option) => option.value === 'EARLY_START' && option.label === 'Start sớm'));
    const row = (badges: string[]) => ({ scoringBadges: badges }) as unknown as Parameters<typeof matchesAlertFilter>[0];
    assert.equal(matchesAlertFilter(row(['REC_EARLY_START']), 'EARLY_START'), true);
    assert.equal(matchesAlertFilter(row(['CNTT_FAIL']), 'EARLY_START'), false);
  });
});
