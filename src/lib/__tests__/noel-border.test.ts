import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  NOEL_BORDER_SCRIPT,
  NOEL_CLASS,
  NOEL_END_DATE,
  NOEL_START_DATE,
} from '../noel-border';

describe('noel-border', () => {
  it('giữ ngày bắt đầu trước ngày kết thúc', () => {
    assert.ok(NOEL_START_DATE < NOEL_END_DATE);
  });

  it('script sinh ra chứa đúng cửa sổ thời gian và tên class', () => {
    assert.ok(NOEL_BORDER_SCRIPT.includes(NOEL_START_DATE));
    assert.ok(NOEL_BORDER_SCRIPT.includes(NOEL_END_DATE));
    assert.ok(NOEL_BORDER_SCRIPT.includes(NOEL_CLASS));
  });

  it('script thêm class noel-border vào document.documentElement', () => {
    assert.ok(NOEL_BORDER_SCRIPT.includes(`classList.add('${NOEL_CLASS}')`));
    assert.ok(NOEL_BORDER_SCRIPT.includes(`classList.remove('${NOEL_CLASS}')`));
  });
});
