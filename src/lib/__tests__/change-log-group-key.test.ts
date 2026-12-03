import { test } from 'node:test';
import assert from 'node:assert/strict';
import { changeLogGroupKey } from '@/lib/change-log/types';

test('two builds shipped on the same day get different row keys (REQ-20261203-11)', () => {
  const first = changeLogGroupKey({ date: '2026-12-03', version: '261203.2104', details: ['a'] });
  const second = changeLogGroupKey({ date: '2026-12-03', version: '261203.1707', details: ['b'] });
  assert.notEqual(first, second);
});

test('the same build stamp on two change dates gets different row keys (REQ-20261203-11)', () => {
  const first = changeLogGroupKey({ date: '2026-12-02', version: '261203.2104', details: ['a'] });
  const second = changeLogGroupKey({ date: '2026-12-03', version: '261203.2104', details: ['b'] });
  assert.notEqual(first, second);
});
