import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { epicExtraDayToInt } from '@/lib/epic-extra-day';

describe('epic_extra_day — validate number (REQ-20261130-06)', () => {
  it('accepts a non-negative integer; rejects blank, negative, decimal, non-numeric', () => {
    assert.equal(epicExtraDayToInt('5'), 5);
    assert.equal(epicExtraDayToInt('0'), 0);
    assert.equal(epicExtraDayToInt(' 12 '), 12);
    assert.equal(epicExtraDayToInt(undefined), null);
    assert.equal(epicExtraDayToInt(''), null);
    assert.equal(epicExtraDayToInt('NULL'), null);
    assert.equal(epicExtraDayToInt('-2'), null);
    assert.equal(epicExtraDayToInt('1.5'), null);
    assert.equal(epicExtraDayToInt('abc'), null);
  });
});
