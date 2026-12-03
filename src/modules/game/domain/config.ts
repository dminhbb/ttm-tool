import type { Species } from './types';

/** Every tunable number of the game (BRD `brd/17-game-pet.md` §13). Phase 1 keeps it in code. */
export interface GameConfig {
  validMinutes: number;
  dailyCapMinutes: number;
  heartbeatSeconds: number;
  activityWindowSeconds: number;
  hatchDays: number;
  maxPets: number;
  /** Meals needed to reach level 1, 2, 3 ... (first entry is always 0). */
  levelThresholds: number[];
  recallWindowWorkdays: number;
  recallValidDays: number;
  tarotStreakDays: number;
  /** Chance in percent that a Tarot draw gives a buff; otherwise a wish (owner 2026-12-02: 50%). */
  tarotRewardPct: number;
  buffDurationDays: number;
  clover: { snakeDelta: number; dragonDelta: number };
  /** Hatch odds per species in percent, sum 100. Secret from players (v0.3): admin config and RNG log only. */
  hatchOdds: Record<Species, number>;
  /** Relative weights of the variants inside each species (common → rare). */
  variantOdds: Record<Species, Record<string, number>>;
  feedRetentionDays: number;
  petNameMaxLength: number;
  /** Launch popup is offered from this SERVER time on (epoch ms). Owner 2026-12-02: 10:43 02/12/2026 (VN). */
  introPopupFromMs: number;
}

export const DEFAULT_CONFIG: GameConfig = {
  validMinutes: 10,
  dailyCapMinutes: 60,
  heartbeatSeconds: 30,
  activityWindowSeconds: 60,
  hatchDays: 5,
  maxPets: 3,
  levelThresholds: [0, 3, 10, 21, 40],
  recallWindowWorkdays: 3,
  recallValidDays: 2,
  tarotStreakDays: 3,
  tarotRewardPct: 50,
  buffDurationDays: 7,
  clover: { snakeDelta: -10, dragonDelta: 2 },
  hatchOdds: {
    snake: 40, pig: 15, dog: 10, dragon: 3,
    rat: 4, ox: 4, tiger: 4, cat: 4, horse: 4, goat: 4, monkey: 4, rooster: 4,
  },
  variantOdds: {
    rat: { xam: 40, bach: 25, cong: 25, hamster: 10 },
    ox: { den: 40, nghe: 30, trang: 20, botot: 10 },
    tiger: { vang: 45, siberia: 25, trang: 20, den: 10 },
    cat: { cam: 35, xamanh: 25, den: 25, tamthe: 15 },
    dragon: { do: 40, vang: 30, thanhlong: 20, bang: 10 },
    snake: { chuong: 10, homang: 8, capnong: 8, capnia: 6, rao: 4, luc: 4 },
    horse: { nau: 40, bach: 25, pony: 20, van: 15 },
    goat: { trang: 40, den: 25, cuu: 20, nui: 15 },
    monkey: { vang: 30, con: 25, dauc: 20, duoiuoi: 15, dot: 10 },
    rooster: { mai: 35, trong: 30, con: 25, ac: 10 },
    dog: { co: 35, shiba: 20, corgi: 20, husky: 15, dalmatian: 10 },
    pig: { nha: 30, hong: 25, den: 20, mongcai: 15, rung: 10 },
  },
  feedRetentionDays: 90,
  petNameMaxLength: 20,
  // 2026-12-02 10:43 Vietnam time (UTC+7). Owner 2026-12-02 22:45: moved from 00:01 03/12 to show at once for acceptance.
  introPopupFromMs: Date.UTC(2026, 11, 2, 3, 43, 0),
};

export function maxLevel(config: GameConfig): number {
  return config.levelThresholds.length;
}
