import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildRateWindowStart,
  cooldownRemainingMs,
  extractMentions,
  isValidShoutBoxContent,
  rateLimitExceeded,
  recallExpired,
  sanitizeShoutBoxContent,
  SHOUT_BOX_COOLDOWN_MS,
  SHOUT_BOX_MAX_LENGTH,
  SHOUT_BOX_RATE_PER_MINUTE,
  SHOUT_BOX_RECALL_WINDOW_MS,
} from '../shout-box';

describe('Shout box — content safety (owner 2026-12-11, REQ-20261211-01)', () => {
  it('strips control characters and trims, capped at 100 — keeps Vietnamese and emoji', () => {
    assert.equal(sanitizeShoutBoxContent('  Xin chào mọi người 👋  '), 'Xin chào mọi người 👋');
    assert.equal(sanitizeShoutBoxContent('a\nb\tc'), 'abc');
    assert.equal(sanitizeShoutBoxContent('éàảãạ'), 'éàảãạ'); // diacritics kept
    assert.equal(sanitizeShoutBoxContent('A'.repeat(150)).length, SHOUT_BOX_MAX_LENGTH);
    assert.equal(sanitizeShoutBoxContent('<script>alert(1)</script>'), '<script>alert(1)</script>'); // tags allowed as text; React escapes on render
  });

  it('accepts only 1..100 non-blank characters', () => {
    for (const ok of ['x', 'Xin chào', ' '.repeat(1) + 'a', 'A'.repeat(SHOUT_BOX_MAX_LENGTH)]) assert.equal(isValidShoutBoxContent(ok), true, ok);
    for (const bad of ['', '   ', '\n\t', 'A'.repeat(SHOUT_BOX_MAX_LENGTH + 1)]) assert.equal(isValidShoutBoxContent(bad), false, JSON.stringify(bad));
  });
});

describe('Shout box — anti-spam (server is the source of truth)', () => {
  it('cooldown: 0 once 5 s have passed, positive while still waiting', () => {
    const now = 1_700_000_000_000;
    assert.equal(cooldownRemainingMs(now - 6_000, now), 0);
    assert.equal(cooldownRemainingMs(now - 5_000, now), 0);
    assert.equal(cooldownRemainingMs(now - 3_000, now), SHOUT_BOX_COOLDOWN_MS - 3_000);
    assert.equal(cooldownRemainingMs(now, now), SHOUT_BOX_COOLDOWN_MS);
  });

  it('rate limit: 2 in the window is fine, 3 (the cap) trips it', () => {
    assert.equal(rateLimitExceeded(0), false);
    assert.equal(rateLimitExceeded(2), false);
    assert.equal(rateLimitExceeded(SHOUT_BOX_RATE_PER_MINUTE), true);
    assert.equal(rateLimitExceeded(5), true);
  });

  it('buildRateWindowStart opens a 60 s rolling window', () => {
    const now = 1_700_000_000_000;
    assert.equal(buildRateWindowStart(now), now - 60_000);
  });
});

describe('QLDALÔ — mentions (REQ-20261211-02)', () => {
  it('extracts distinct @usernames, lowercased, in first-appearance order', () => {
    assert.deepEqual(extractMentions('nhờ @minhnd7 và @CONGHA xem giúp'), ['minhnd7', 'congha']);
    assert.deepEqual(extractMentions('lặp lại @abc @abc @abc'), ['abc']);
  });

  it('does not treat an email local-part as a mention unless it starts at the @', () => {
    assert.deepEqual(extractMentions('địa chỉ abc@mbbank.com.vn'), []); // no leading @ for abc
    assert.deepEqual(extractMentions('tag @abc cùng lúc email x@y'), ['abc']);
  });

  it('ignores tokens with no / invalid username characters and empty input', () => {
    assert.deepEqual(extractMentions(''), []);
    assert.deepEqual(extractMentions('chỉ @ nhưng không có tên'), []);
    assert.deepEqual(extractMentions('@123 .@'), ['123']); // digits are valid username chars; a lone trailing @ with no name is not
  });

  it('a token longer than 100 chars is capped to its 100-char prefix', () => {
    // MENTION_RE matches {1,100} of a longer run, so @ + 150 a's yields the 100-char username.
    assert.deepEqual(extractMentions(`@${'a'.repeat(150)}`), [`${'a'.repeat(100)}`]);
  });
});

describe('QLDALÔ — recall window (REQ-20261211-02)', () => {
  it('recall is allowed up to 24 h, refused once past it', () => {
    const now = 1_700_000_000_000;
    const created = now - SHOUT_BOX_RECALL_WINDOW_MS;
    assert.equal(recallExpired(created, now), false); // exactly 24 h → still within window
    assert.equal(recallExpired(created - 1, now), true); // 24 h + 1 ms ago → expired
    assert.equal(recallExpired(now - 1, now), false); // 1 ms ago → fine
    assert.equal(recallExpired(now - SHOUT_BOX_RECALL_WINDOW_MS - 60_000, now), true); // past 24 h → expired
  });
});
