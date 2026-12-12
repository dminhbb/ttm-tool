import type { NoelItem } from '@/modules/game/contract';

/**
 * Christmas accessories drawn on a pet (REQ-20261209-01): Santa hat, red-and-white scarf, sleigh with a reindeer.
 * The shapes use only class names (`gp-noel-*`); their colours live in game.css as --gp-noel-* variables, so no colour
 * literal is typed here and the look follows the game palette.
 *
 * Coordinates are the pet's own 200x200 drawing space (the caller puts the result inside the same scaled group as the
 * pet, so the gear grows and shrinks with the level). `neckY` and `haloY` are the per-species values of pet-art-svg.ts:
 * where the neck is and where the top of the head is.
 */
export interface NoelGearSvg {
  /** Drawn before the pet: the sleigh behind it. */
  back: string;
  /** Drawn after the pet and its own accessories: the front rim of the sleigh, the scarf, then the hat. */
  front: string;
}

function sleighBack(): string {
  return '<g class="gp-noel-sleigh">'
    + '<path class="gp-noel-runner" d="M24 193 Q18 180 34 178 L168 178"/>'
    + '<path class="gp-noel-red gp-noel-line" d="M32 146 L168 146 Q176 160 178 174 L22 174 Q24 160 32 146Z"/>'
    + '<path class="gp-noel-gold-fill" d="M30 150 L170 150 L172 156 L28 156Z"/>'
    + '</g>';
}

function sleighFront(): string {
  return '<g class="gp-noel-sleigh">'
    + '<path class="gp-noel-red-dark gp-noel-line" d="M24 166 L176 166 L180 182 Q100 192 20 182Z"/>'
    + '<path class="gp-noel-gold-fill" d="M24 166 L176 166 L177 171 L23 171Z"/>'
    + '<path class="gp-noel-rope" d="M172 172 Q180 170 184 174"/>'
    + '<text class="gp-noel-deer" x="148" y="170" font-size="34" aria-hidden="true">\u{1F98C}</text>'
    + '</g>';
}

function scarfSvg(neckY: number): string {
  const n = neckY;
  const top = (x: number): number => {
    const t = (x - 58) / 84;
    return n - 6 + 40 * t * (1 - t);
  };
  const stripes = [70, 88, 106, 124].map((x) => {
    const y = top(x);
    return `<path class="gp-noel-white" d="M${x} ${y.toFixed(1)} L${x + 7} ${y.toFixed(1)} L${x + 6} ${(y + 14).toFixed(1)} L${x - 1} ${(y + 14).toFixed(1)}Z"/>`;
  }).join('');
  return '<g class="gp-noel-scarf">'
    + `<path class="gp-noel-red gp-noel-line" d="M58 ${n - 6} Q100 ${n + 14} 142 ${n - 6} L140 ${n + 8} Q100 ${n + 28} 60 ${n + 8}Z"/>`
    + stripes
    + `<path class="gp-noel-red gp-noel-line" d="M114 ${n + 14} L130 ${n + 40} L114 ${n + 44} L106 ${n + 18}Z"/>`
    + `<path class="gp-noel-white" d="M110 ${n + 28} L127 ${n + 33} L125 ${n + 38} L109 ${n + 33}Z"/>`
    + '</g>';
}

function hatSvg(haloY: number): string {
  const b = haloY + 30;
  return `<g class="gp-noel-hat" transform="rotate(-10 100 ${b})">`
    + `<path class="gp-noel-red gp-noel-line" d="M66 ${b - 12} C68 ${b - 52} 104 ${b - 62} 128 ${b - 40} C136 ${b - 32} 138 ${b - 22} 138 ${b - 12}Z"/>`
    + `<circle class="gp-noel-white gp-noel-line" cx="132" cy="${b - 44}" r="9"/>`
    + `<rect class="gp-noel-white gp-noel-line" x="58" y="${b - 18}" width="88" height="16" rx="8"/>`
    + '</g>';
}

const SVG_OPEN = '<svg viewBox="0 0 320 90" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">';

/**
 * One long sleigh for a pair that walks hand in hand (the partner rides along, REQ-20261209-01). `back` goes behind the
 * two pets, `front` (the rim and the reindeer) in front of them, so the pets sit inside it.
 */
export function pairSleighSvg(): { back: string; front: string } {
  return {
    back: `${SVG_OPEN}<g class="gp-noel-sleigh">`
      + '<path class="gp-noel-runner" d="M8 84 Q2 70 18 68 L250 68"/>'
      + '<path class="gp-noel-red gp-noel-line" d="M16 30 L252 30 Q262 46 264 62 L10 62 Q12 46 16 30Z"/>'
      + '</g></svg>',
    front: `${SVG_OPEN}<g class="gp-noel-sleigh">`
      + '<path class="gp-noel-red-dark gp-noel-line" d="M8 50 L264 50 L270 74 Q140 86 2 74Z"/>'
      + '<path class="gp-noel-gold-fill" d="M8 50 L264 50 L265 56 L7 56Z"/>'
      + '<path class="gp-noel-rope" d="M268 62 Q278 60 284 66"/>'
      + '<text class="gp-noel-deer" x="266" y="78" font-size="42" aria-hidden="true">\u{1F98C}</text>'
      + '</g></svg>',
  };
}

/** The pieces for the accessories being worn (any subset of the three). */
export function noelGearSvg(items: readonly NoelItem[], neckY: number, haloY: number): NoelGearSvg {
  const has = (item: NoelItem) => items.includes(item);
  return {
    back: has('sleigh') ? sleighBack() : '',
    front: (has('sleigh') ? sleighFront() : '') + (has('scarf') ? scarfSvg(neckY) : '') + (has('hat') ? hatSvg(haloY) : ''),
  };
}
