import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DEFAULT_FEED_PREFS, appendEvents, pruneFeed, unreadCount, visibleFeed } from '../domain/feed';
import type { GameEvent, PetSnapshot } from '../domain/types';
import { MON } from './helpers';

const snake: PetSnapshot = { id: 'p1', name: 'Rắn hổ mang', species: 'snake', variant: 'homang', level: 1 };
const hatch: GameEvent = { type: 'hatch', date: MON, pet: snake, odds: [], roll: 0.1, variantRoll: 0.2, clover: false, forced: false };
const privates: GameEvent[] = [
  { type: 'egg_spoiled', date: MON, rottenEggs: 1 },
  { type: 'pet_hungry', date: MON, pet: snake },
  { type: 'pet_away', date: MON, pet: snake },
  { type: 'pet_dead', date: MON, pet: snake, reason: 'not_recalled' },
];

describe('feed visibility (NT-01..NT-07)', () => {
  it('AC-05: a hatch creates exactly one public entry with the troll line', () => {
    const { feed } = appendEvents([], 1, 'b', [hatch, { type: 'egg_progress', date: MON, validDays: 3 }]);
    assert.equal(feed.length, 1);
    assert.equal(feed[0].visibility, 'public');
    assert.match(feed[0].payload.troll ?? '', /họp khẩn/);
  });

  it('spoiled eggs, hunger, running away and death are never shown to others', () => {
    const { feed } = appendEvents([], 1, 'b', privates);
    assert.equal(feed.length, 4);
    assert.ok(feed.every((f) => f.visibility === 'private'));
    assert.equal(visibleFeed(feed, 'a', DEFAULT_FEED_PREFS).length, 0);
    assert.equal(visibleFeed(feed, 'b', DEFAULT_FEED_PREFS).length, 4);
  });

  it('NT-05 (REQ-20261203-10): every level-up (Lv2 to Lv5) is public, under the stored type id "legend"', () => {
    const ups: GameEvent[] = [2, 3, 4, 5].map((level) => ({ type: 'level_up', date: MON, pet: { ...snake, level }, level }));
    const { feed } = appendEvents([], 1, 'b', ups);
    assert.deepEqual(feed.map((f) => f.type), ['legend', 'legend', 'legend', 'legend']);
    assert.ok(feed.every((f) => f.visibility === 'public'));
    assert.equal(visibleFeed(feed, 'a', DEFAULT_FEED_PREFS).length, 4);
  });

  it('AC-23: hiding a person or muting a type removes their public posts for the viewer only', () => {
    const { feed } = appendEvents([], 1, 'b', [hatch]);
    assert.equal(visibleFeed(feed, 'a', { ...DEFAULT_FEED_PREFS, hiddenUserIds: ['b'] }).length, 0);
    assert.equal(visibleFeed(feed, 'a', { ...DEFAULT_FEED_PREFS, mutedTypes: ['hatch'] }).length, 0);
    assert.equal(visibleFeed(feed, 'b', { ...DEFAULT_FEED_PREFS, mutedTypes: ['hatch'] }).length, 1, 'own posts stay visible');
    assert.equal(visibleFeed(feed, 'c', DEFAULT_FEED_PREFS).length, 1);
  });

  it('counts unread entries and prunes old ones', () => {
    const { feed } = appendEvents([], 1, 'b', [hatch, hatch]);
    assert.equal(unreadCount(feed, 'a', DEFAULT_FEED_PREFS), 2);
    assert.equal(unreadCount(feed, 'a', { ...DEFAULT_FEED_PREFS, lastSeenSeq: 1 }), 1);
    assert.equal(unreadCount(feed, 'b', DEFAULT_FEED_PREFS), 0, 'own public posts are not "new"');
    assert.equal(pruneFeed(feed, '2027-06-01', 90).length, 0);
  });
});
