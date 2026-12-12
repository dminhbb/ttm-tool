import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { computeDateRowSpans, escapeLike, splitByKeyword, type ChangeLogGroup } from '../change-log/types';

const group = (date: string, version: string): ChangeLogGroup => ({ date, version, details: ['x'] });

describe('computeDateRowSpans (REQ-20261203, merge cell cột Ngày)', () => {
  it('một ngày nhiều build: row đầu span qua các build cùng ngày, các row sau không phải đầu', () => {
    // Ngày 03/12 có 3 build, 02/12 có 1, 01/12 có 2 — liền nhau theo sort date DESC, version DESC.
    const rows = computeDateRowSpans([
      group('2026-12-03', '261203.2209'),
      group('2026-12-03', '261203.2310'),
      group('2026-12-03', '261204.0803'),
      group('2026-12-02', '261202.1200'),
      group('2026-12-01', '261201.1000'),
      group('2026-12-01', '261201.1100'),
    ]);
    assert.deepEqual(rows.map((r) => [r.group.date, r.rowSpan, r.isFirstOfDate]), [
      ['2026-12-03', 3, true],
      ['2026-12-03', 3, false],
      ['2026-12-03', 3, false],
      ['2026-12-02', 1, true],
      ['2026-12-01', 2, true],
      ['2026-12-01', 2, false],
    ]);
  });

  it('bảng rỗng trả về rỗng', () => {
    assert.deepEqual(computeDateRowSpans([]), []);
  });

  it('mỗi ngày chỉ một build thì mọi row đều là first-of-date', () => {
    const rows = computeDateRowSpans([group('2026-12-03', '261203.1000'), group('2026-12-02', '261202.1000')]);
    assert.ok(rows.every((r) => r.isFirstOfDate));
    assert.deepEqual(rows.map((r) => r.rowSpan), [1, 1]);
  });
});

describe('escapeLike (tìm kiếm change log — keyword là literal, không phải wildcard)', () => {
  it('escape %, _, backslash', () => {
    assert.equal(escapeLike('50%'), '50\\%');
    assert.equal(escapeLike('a_b'), 'a\\_b');
    assert.equal(escapeLike('a\\b'), 'a\\\\b');
  });

  it('chuỗi thường không đổi', () => {
    assert.equal(escapeLike('CTNB/YCPT'), 'CTNB/YCPT');
    assert.equal(escapeLike(''), '');
  });
});

describe('splitByKeyword (highlight từ khóa trong kết quả tìm kiếm change log)', () => {
  it('keyword rỗng → một segment thường', () => {
    assert.deepEqual(splitByKeyword('abc', ''), [{ text: 'abc', highlight: false }]);
  });

  it('mark các đoạn trùng keyword (không phân biệt hoa thường)', () => {
    assert.deepEqual(splitByKeyword('Game Center: Góc Pet', 'góc'), [
      { text: 'Game Center: ', highlight: false },
      { text: 'Góc', highlight: true },
      { text: ' Pet', highlight: false },
    ]);
  });

  it('keyword xuất hiện nhiều lần đều được mark', () => {
    assert.deepEqual(splitByKeyword('CTNB và CTNB mới', 'CTNB'), [
      { text: 'CTNB', highlight: true },
      { text: ' và ', highlight: false },
      { text: 'CTNB', highlight: true },
      { text: ' mới', highlight: false },
    ]);
  });

  it('keyword là regex metachar được xử lý literal', () => {
    assert.deepEqual(splitByKeyword('Version 261204.1007', '.'), [
      { text: 'Version 261204', highlight: false },
      { text: '.', highlight: true },
      { text: '1007', highlight: false },
    ]);
  });

  it('không có từ khóa trong text → một segment thường', () => {
    assert.deepEqual(splitByKeyword('abc', 'xyz'), [{ text: 'abc', highlight: false }]);
  });
});
