import type { IsoDate } from './dates';
import type { NoelItem, Species, Variant } from './types';

/**
 * A one-off gift from the product owner to one account (REQ-20261210-02). Applied once, at the account's first
 * login from `fromMs` (SERVER time), then remembered in `PlayerState.ownerGiftsClaimed`. Not shown anywhere in the game.
 */
export interface OwnerGift {
  /** Stored in the player state once given. Never reuse or rename an id that has shipped. */
  id: string;
  /** Login: the e-mail part before "@". */
  username: string;
  fromMs: number;
  /** Throws away any egg and hatches this pet at once (the egg rules are skipped, but never while a pet is being raised). */
  hatch?: { species: Species; variant: Variant; name?: string };
  /** Makes sure the player holds 1 Noel draw ticket (still max 1). The draw result stays random. */
  noelTicket?: boolean;
}

/** Christmas programme (REQ-20261209-01): a login streak gives draw tickets, pets can be paired for a monthly baby. */
export interface NoelConfig {
  /** First and last day of the programme (Vietnam dates, both inclusive). Items vanish when `endOn` closes. */
  startOn: IsoDate;
  endOn: IsoDate;
  /** Working-day logins in a row that give one draw ticket (same rule as Tarot). */
  streakDays: number;
  /** One free ticket at the player's first login inside the event (owner 2026-12-09). */
  welcomeTicket: boolean;
  /** Chance in percent of "Chúc bạn may mắn lần sau" (no accessory). `missPct` + every `odds` value = 100. */
  missPct: number;
  /** Chance of each accessory in percent. */
  odds: Record<NoelItem, number>;
  /**
   * Fixed results set by the owner (2026-12-09): the player whose login (e-mail part before "@") is `username` gets
   * `item` on their `drawNumber`-th draw instead of a roll. Not shown anywhere in the game.
   */
  forcedDraws: Array<{ username: string; drawNumber: number; item: NoelItem }>;
  /** Calendar days a pair must stay together for each baby. */
  birthIntervalDays: number;
  /** "What's new" popup is offered from this SERVER time on (epoch ms) until `endOn`, once per player (REQ-20261209-02). */
  popupFromMs: number;
}

/** Every tunable number of the game (BRD `brd/17-game-pet.md` §13). Phase 1 keeps it in code. */
export interface GameConfig {
  validMinutes: number;
  dailyCapMinutes: number;
  heartbeatSeconds: number;
  activityWindowSeconds: number;
  hatchDays: number;
  /** Collection size: every living pet counts (raising, away, frozen, max level). REQ-20261203-10. */
  maxPets: number;
  /** Consecutive fed working days needed to go from level N to N+1 (index 0 = Lv1 → Lv2). REQ-20261203-10. */
  levelUpDays: number[];
  /** Lowest level at which the raised pet can be frozen to make room for a new egg. */
  freezeMinLevel: number;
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
  noel: NoelConfig;
  ownerGifts: OwnerGift[];
}

export const DEFAULT_CONFIG: GameConfig = {
  // Owner 2026-12-10 (REQ-20261210-03): a valid day needs 5 minutes of real use (was 10).
  validMinutes: 5,
  dailyCapMinutes: 60,
  heartbeatSeconds: 30,
  activityWindowSeconds: 60,
  hatchDays: 3,
  maxPets: 5,
  levelUpDays: [3, 5, 7, 9],
  freezeMinLevel: 3,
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
  // Owner 2026-12-09: Noel 2026 runs 10/12 to 25/12; a free ticket at the first login, then 1 per 2 working-day logins in a
  // row; 32% "better luck next time", 32% hat, 32% scarf, 4% sleigh; a baby every 30 days.
  noel: {
    startOn: '2026-12-10',
    endOn: '2026-12-25',
    streakDays: 2,
    welcomeTicket: true,
    missPct: 32,
    odds: { hat: 32, scarf: 32, sleigh: 4 },
    forcedDraws: [{ username: 'dunglq1', drawNumber: 2, item: 'sleigh' }],
    birthIntervalDays: 30,
    // Owner 2026-12-09: announce the update to whoever signs in from 06:00 10/12/2026 Vietnam time (UTC+7).
    popupFromMs: Date.UTC(2026, 11, 9, 23, 0, 0),
  },
  // Owner 2026-12-10 (REQ-20261210-02): maiptp and linhtm10 have no pet yet. At the next login their egg is replaced by
  // one that hatches at once (maiptp: "Trâu điên", a Trâu đen renamed; linhtm10: Khỉ đột), and from 10:30 10/12/2026
  // Vietnam time (UTC+7) their next login gives 1 Noel draw ticket.
  ownerGifts: [
    { id: '20261210-maiptp-hatch', username: 'maiptp', fromMs: 0, hatch: { species: 'ox', variant: 'den', name: 'Trâu điên' } },
    { id: '20261210-linhtm10-hatch', username: 'linhtm10', fromMs: 0, hatch: { species: 'monkey', variant: 'dot' } },
    { id: '20261210-maiptp-noel', username: 'maiptp', fromMs: Date.UTC(2026, 11, 10, 3, 30, 0), noelTicket: true },
    { id: '20261210-linhtm10-noel', username: 'linhtm10', fromMs: Date.UTC(2026, 11, 10, 3, 30, 0), noelTicket: true },
  ],
};

export function maxLevel(config: GameConfig): number {
  return config.levelUpDays.length + 1;
}

/** Consecutive fed days needed to leave `level`, or null at max level. */
export function daysToNextLevel(level: number, config: GameConfig): number | null {
  return config.levelUpDays[level - 1] ?? null;
}
