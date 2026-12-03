import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DEFAULT_CONFIG } from '../domain/config';
import { computeOdds, rollHatch, totalPct, variantOdds } from '../domain/hatch';
import { createRng } from '../domain/rng';
import { SPECIES, VARIANTS, allArtKeys } from '../domain/species';
import type { Species } from '../domain/types';

describe('hatch odds (EG-11..EG-13)', () => {
  it('base odds sum to 100 and snake is the most common at 40%', () => {
    const odds = computeOdds(DEFAULT_CONFIG, false);
    assert.equal(totalPct(odds), 100);
    assert.equal(odds.length, 12);
    assert.equal(DEFAULT_CONFIG.hatchOdds.snake, 40);
    assert.equal(Math.max(...odds.map((o) => o.pct)), 40);
  });

  it('every species has a variant table that matches its artwork list, and variants sum to the species share', () => {
    for (const s of SPECIES) {
      const ids = VARIANTS[s.id].map((v) => v.id).sort();
      assert.deepEqual(Object.keys(DEFAULT_CONFIG.variantOdds[s.id]).sort(), ids, s.id);
      const pct = DEFAULT_CONFIG.hatchOdds[s.id];
      assert.equal(totalPct(variantOdds(DEFAULT_CONFIG, s.id, pct)), pct, s.id);
    }
  });

  it('AC-19: 🍀 gives snake 30%, dragon 5%, +0.8 to each other species, total still 100', () => {
    const odds = computeOdds(DEFAULT_CONFIG, true);
    const pct = (s: Species) => odds.find((o) => o.species === s)?.pct;
    assert.equal(pct('snake'), 30);
    assert.equal(pct('dragon'), 5);
    assert.equal(pct('pig'), 15.8);
    assert.equal(pct('dog'), 10.8);
    assert.equal(pct('cat'), 4.8);
    assert.equal(totalPct(odds), 100);
  });

  it('AC-11: 10,000 seeded rolls stay within ±1 point of the table, for species and snake variants', () => {
    const odds = computeOdds(DEFAULT_CONFIG, false);
    const rng = createRng('ac-11');
    const counts = new Map<string, number>();
    const n = 10_000;
    for (let i = 0; i < n; i += 1) {
      const r = rollHatch(odds, DEFAULT_CONFIG, rng);
      counts.set(r.species, (counts.get(r.species) ?? 0) + 1);
      counts.set(`${r.species}:${r.variant}`, (counts.get(`${r.species}:${r.variant}`) ?? 0) + 1);
    }
    for (const o of odds) {
      const observed = ((counts.get(o.species) ?? 0) / n) * 100;
      assert.ok(Math.abs(observed - o.pct) <= 1, `${o.species}: ${observed}% vs ${o.pct}%`);
    }
    for (const v of variantOdds(DEFAULT_CONFIG, 'snake', 40)) {
      const observed = ((counts.get(`snake:${v.variant}`) ?? 0) / n) * 100;
      assert.ok(Math.abs(observed - v.pct) <= 1, `${v.variant}: ${observed}% vs ${v.pct}%`);
    }
  });

  it('only rolls variants that exist for the species', () => {
    const odds = computeOdds(DEFAULT_CONFIG, false);
    const rng = createRng('variants');
    for (let i = 0; i < 2000; i += 1) {
      const r = rollHatch(odds, DEFAULT_CONFIG, rng);
      assert.ok(VARIANTS[r.species].some((v) => v.id === r.variant), `${r.species}:${r.variant}`);
    }
  });

  it('is reproducible with the same seed', () => {
    const odds = computeOdds(DEFAULT_CONFIG, false);
    const roll = (seed: string) => { const rng = createRng(seed); return Array.from({ length: 20 }, () => rollHatch(odds, DEFAULT_CONFIG, rng)); };
    assert.deepEqual(roll('x'), roll('x'));
  });

  it('has artwork keys for all 53 variants', () => {
    assert.equal(allArtKeys().length, 53);
  });
});
