import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resolveScreenKeyFromPath, SCREEN_NAMES, TRACKED_SCREEN_KEYS } from '../visit-counter-types';

describe('visit-counter screen keys — "Góc Pet" tracked like the other screens (REQ-20261203-04)', () => {
  it('registers game_pet in the screen registry used by /visit-stats', () => {
    assert.ok(TRACKED_SCREEN_KEYS.includes('game_pet'));
    assert.equal(SCREEN_NAMES.game_pet, 'Góc Pet');
  });

  it('resolves /goc-pet to the game_pet screen key (query/trailing-slash tolerated)', () => {
    assert.equal(resolveScreenKeyFromPath('/goc-pet'), 'game_pet');
    assert.equal(resolveScreenKeyFromPath('/goc-pet/'), 'game_pet');
    assert.equal(resolveScreenKeyFromPath('/goc-pet?tab=zoo'), 'game_pet');
    assert.equal(resolveScreenKeyFromPath('goc-pet'), 'game_pet');
  });

  it('does not mistake look-alike paths for Góc Pet', () => {
    assert.equal(resolveScreenKeyFromPath('/goc-pet/other'), null);
    assert.equal(resolveScreenKeyFromPath('/goc'), null);
    assert.equal(resolveScreenKeyFromPath('/pet'), null);
    assert.equal(resolveScreenKeyFromPath('/ttm-dashboard-2'), 'ttm_dashboard_2');
  });
});
