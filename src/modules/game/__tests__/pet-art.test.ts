import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { artVariantIds, eggSvg, petSvg } from '@/components/game/pet-art-svg';
import { SPECIES, VARIANTS } from '../domain/species';

describe('pet artwork (from "Bộ pet 12 con giáp_ nhiều loại, 5 level.html")', () => {
  it('has a drawing for exactly the variants of the domain catalogue', () => {
    for (const s of SPECIES) {
      assert.deepEqual(artVariantIds(s.id).sort(), VARIANTS[s.id].map((v) => v.id).sort(), s.id);
    }
  });

  it('renders every variant at every level and crop without undefined/NaN values', () => {
    for (const s of SPECIES) {
      for (const v of VARIANTS[s.id]) {
        for (let level = 1; level <= 5; level += 1) {
          for (const crop of [false, true]) {
            const svg = petSvg({ species: s.id, variant: v.id, level, crop });
            assert.ok(svg.startsWith('<svg') && svg.endsWith('</svg>'), `${s.id}:${v.id}:${level}`);
            assert.ok(!/undefined|NaN/.test(svg), `${s.id}:${v.id}:${level} has undefined/NaN`);
          }
        }
      }
    }
  });

  it('adds the level 5 halo and uses deterministic ids', () => {
    const a = petSvg({ species: 'dragon', variant: 'bang', level: 5 });
    assert.match(a, /class="aura"/);
    assert.equal(a, petSvg({ species: 'dragon', variant: 'bang', level: 5 }));
    assert.doesNotMatch(petSvg({ species: 'dragon', variant: 'bang', level: 4 }), /class="aura"/);
  });

  it('draws eggs with cracks and the spoiled look', () => {
    assert.equal((eggSvg({ cracks: 5 }).match(/stroke="#9a7a52"/g) ?? []).length, 5);
    assert.match(eggSvg({ cracks: 0, spoiled: true }), /class="stink"/);
  });
});
