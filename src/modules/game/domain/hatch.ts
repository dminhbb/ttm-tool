import type { GameConfig } from './config';
import type { Rng } from './rng';
import type { OddsRow, Species, Variant } from './types';

const ROUND = 1e6;
const round = (n: number) => Math.round(n * ROUND) / ROUND;

/** Hatch odds per species in percent. With 🍀 the snake share drops, the dragon share rises and the
 * difference is spread evenly over the other species, so the total stays 100 (BRD 4.1.3). */
export function computeOdds(config: GameConfig, clover: boolean): OddsRow[] {
  const entries = Object.entries(config.hatchOdds) as Array<[Species, number]>;
  if (!clover) return entries.map(([species, pct]) => ({ species, pct }));
  const { snakeDelta, dragonDelta } = config.clover;
  const others = entries.filter(([s]) => s !== 'snake' && s !== 'dragon');
  const spread = -(snakeDelta + dragonDelta) / others.length;
  return entries.map(([species, pct]) => {
    if (species === 'snake') return { species, pct: round(pct + snakeDelta) };
    if (species === 'dragon') return { species, pct: round(pct + dragonDelta) };
    return { species, pct: round(pct + spread) };
  });
}

/** Variant odds in percent of ALL hatches, given the species share in force. */
export function variantOdds(config: GameConfig, species: Species, speciesPct: number): Array<{ variant: Variant; pct: number }> {
  const weights = Object.entries(config.variantOdds[species]);
  const total = weights.reduce((s, [, w]) => s + w, 0);
  return weights.map(([variant, w]) => ({ variant, pct: round((w / total) * speciesPct) }));
}

export function totalPct(rows: Array<{ pct: number }>): number {
  return round(rows.reduce((sum, r) => sum + r.pct, 0));
}

/** Picks an item from weighted rows using r in [0, 1). */
export function pickWeighted<T>(rows: Array<{ item: T; weight: number }>, r: number): T {
  const total = rows.reduce((s, row) => s + row.weight, 0);
  let x = r * total;
  for (const row of rows) {
    if (x < row.weight) return row.item;
    x -= row.weight;
  }
  return rows[rows.length - 1].item;
}

export interface HatchRoll {
  species: Species;
  variant: Variant;
  roll: number;
  variantRoll: number;
}

/** Two-step roll (EG-12): species first, then the variant inside that species. */
export function rollHatch(odds: OddsRow[], config: GameConfig, rng: Rng): HatchRoll {
  const roll = rng();
  const species = pickWeighted(odds.map((o) => ({ item: o.species, weight: o.pct })), roll);
  const variantRoll = rng();
  const variant = pickWeighted(
    Object.entries(config.variantOdds[species]).map(([item, weight]) => ({ item, weight })),
    variantRoll,
  );
  return { species, variant, roll, variantRoll };
}
