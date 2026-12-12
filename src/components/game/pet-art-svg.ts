/**
 * Pet artwork ported 1:1 from "Bộ pet 12 con giáp_ nhiều loại, 5 level.html" (owner-approved style, 2026-12-01):
 * 12 species, 53 variants, 5 levels (bow/scarf → ID card → glasses + tie → halo). The SVG is built only from
 * constants (no user input), so it is safe to inject as markup. Ids are deterministic (no counter), so a pet
 * renders identically on server and client.
 */
import type { NoelItem, Species } from '@/modules/game/contract';
import { noelGearSvg } from './noel-art-svg';

const SCALE = [0.58, 0.72, 0.84, 0.94, 1];

/** Colours and switches of one variant (field names kept from the source file). */
interface Look {
  m: string; d: string; b?: string;
  ear?: string; tail?: string; eye?: string; ham?: boolean; patch?: string; deco?: 'scarf'; decoCol?: string; bow?: string;
  mz?: string; horn?: string; horn5?: string; hoof?: string; eyeBg?: boolean; hornMax?: number; socks?: boolean;
  stripe?: string; earIn?: string; nose?: string; fluff?: boolean; calico?: boolean; whisker?: string;
  mane?: string; zebra?: boolean; blaze?: boolean; beard?: string; hornBig?: boolean; sheep?: boolean; face?: string; hoofCol?: string;
  kind?: string; pad?: string; wing?: string; t1?: string; t2?: string;
  stub?: boolean; longTail?: boolean; husky?: boolean; spots?: boolean; cheek?: boolean; brow?: boolean; earC?: string;
  sn?: string; ei?: string; nos?: string; mouth?: string; boar?: boolean;
  pattern?: 'diamond' | 'plain' | 'stripes'; rattle?: boolean; hood?: string; sw?: number; tip?: string;
}

interface Acc { neckY: number; cardY: number; eyeY: number; dx: number; gr: number; haloY: number; haloRx: number; bowX?: number; bowY?: number; noL2?: boolean }
interface Drawn { inner: string; defs: string }
type Draw = (level: number, v: Look, id: string) => Drawn;
type Num = number | string;

function ST(col: string, w = 2.6): string { return `stroke="${col}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`; }
function E(cx: Num, cy: Num, rx: Num, ry: Num, fill: string, st = '', extra = ''): string { return `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}"${st ? ` ${st}` : ''}${extra ? ` ${extra}` : ''}/>`; }
function C(cx: Num, cy: Num, r: Num, fill: string, st = '', extra = ''): string { return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"${st ? ` ${st}` : ''}${extra ? ` ${extra}` : ''}/>`; }
function P(d: string, fill: string, st = '', extra = ''): string { return `<path d="${d}" fill="${fill}"${st ? ` ${st}` : ''}${extra ? ` ${extra}` : ''}/>`; }
function L(d: string, col: string, w: number): string { return `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`; }
const mirror = (x: number) => 200 - x;
const clipDef = (id: string, key: string, shape: string) => `<clipPath id="${id}${key}">${shape}</clipPath>`;
const inClip = (id: string, key: string, content: string) => `<g clip-path="url(#${id}${key})">${content}</g>`;
const er = (level: number, base: number) => (level <= 2 ? base + 1.5 : base);

function eyes(cx: number, y: number, dx: number, r: number, o: { bg?: boolean; col?: string; pupil?: boolean } = {}): string {
  let out = '';
  for (const s of [-1, 1]) {
    const x = cx + s * dx;
    if (o.bg) out += E(x, y, r * 1.45, r * 1.55, '#fff', 'stroke="#2f2440" stroke-width="1.6"');
    if (o.col) {
      out += E(x, y, r, r * 1.15, o.col);
      out += o.pupil ? E(x, y, r * 0.45, r * 1.1, '#2f2440') : E(x, y, r * 0.7, r * 0.85, '#2f2440');
    } else {
      out += E(x, y, r, r * 1.15, '#2f2440');
    }
    out += C(x - r * 0.3, y - r * 0.4, r * 0.38, '#fff') + C(x + r * 0.35, y + r * 0.35, r * 0.18, '#fff');
  }
  return out;
}
function blush(cx: number, y: number, dx: number, col = '#ff7a9c'): string {
  return [-1, 1].map((s) => E(cx + s * (dx + 10), y + 13, 8, 5, col, '', 'opacity=".5"')).join('');
}
function star(x: number, y: number, s: number, delay: number): string {
  return `<path class="tw" style="animation-delay:${delay}s" d="M${x} ${y - s} Q${x} ${y} ${x + s} ${y} Q${x} ${y} ${x} ${y + s} Q${x} ${y} ${x - s} ${y} Q${x} ${y} ${x} ${y - s}Z" fill="#fff3a6" stroke="#ffc928" stroke-width=".8"/>`;
}
function bow(x: number, y: number, col: string): string {
  return P(`M${x} ${y} L${x - 16} ${y - 10} L${x - 16} ${y + 10}Z M${x} ${y} L${x + 16} ${y - 10} L${x + 16} ${y + 10}Z`, col, 'stroke="#00000033" stroke-width="2" stroke-linejoin="round"')
    + C(x, y, 5, col, 'stroke="#00000033" stroke-width="1.5"');
}
function scarf(n: number, col: string): string {
  return P(`M62 ${n - 4} Q100 ${n + 12} 138 ${n - 4} L136 ${n + 7} Q100 ${n + 24} 64 ${n + 7}Z`, col, 'stroke="#00000033" stroke-width="2"')
    + P(`M116 ${n + 12} L128 ${n + 34} L114 ${n + 32} L108 ${n + 16}Z`, col, 'stroke="#00000033" stroke-width="2"');
}
interface BodyOpts { m: string; d: string; b?: string; f?: string | null; hoof?: string; fx?: number[]; fy?: number; frx?: number; fry?: number; cy?: number; rx?: number; ry?: number }
function body(o: BodyOpts): string {
  const st = ST(o.d);
  let s = '';
  const fx = o.fx ?? [76, 124]; const fy = o.fy ?? 180; const frx = o.frx ?? 15; const fry = o.fry ?? 9;
  for (const x of fx) {
    s += E(x, fy, frx, fry, o.f || o.m, st);
    if (o.hoof) s += E(x, fy + 4, frx - 3, fry - 5, o.hoof);
  }
  const cy = o.cy ?? 152; const rx = o.rx ?? 46; const ry = o.ry ?? 33;
  s += E(100, cy, rx, ry, o.m, st);
  if (o.b) s += E(100, cy + 11, rx * 0.64, ry * 0.52, o.b, '', 'opacity=".75"');
  return s;
}

function accessories(level: number, c: Acc, v: Look): string {
  let s = '';
  const n = c.neckY;
  if (level === 2 && !c.noL2) {
    if (v.deco === 'scarf') s += scarf(n, v.decoCol ?? '#3b82f6');
    else s += bow(c.bowX ?? 80, c.bowY ?? 58, v.bow ?? '#e5484d');
  }
  if (level >= 3) s += `<path d="M94 ${n - 2} L116 ${c.cardY} M108 ${n} L116 ${c.cardY}" stroke="#3b82f6" stroke-width="2.6" fill="none" stroke-linecap="round"/>`;
  if (level >= 4) {
    s += `<path d="M95 ${n} L105 ${n} L103 ${n + 7} L97 ${n + 7}Z" fill="#c93a40"/>`
      + `<path d="M97 ${n + 7} L103 ${n + 7} L108 ${n + 27} L100 ${n + 34} L92 ${n + 27}Z" fill="#e5484d"/>`
      + `<path d="M100 ${n + 9} L100 ${n + 30}" stroke="#ff8f93" stroke-width="2" stroke-linecap="round"/>`;
  }
  if (level >= 3) {
    const cx = 116; const cy = c.cardY;
    s += `<rect x="${cx - 9}" y="${cy}" width="18" height="23" rx="4" fill="#fff" stroke="#3b82f6" stroke-width="2"/>`
      + `<circle cx="${cx}" cy="${cy + 8}" r="4" fill="#9bb6ff"/><rect x="${cx - 5}" y="${cy + 15}" width="10" height="2.6" rx="1.3" fill="#9bb6ff"/>`;
  }
  if (level >= 4) {
    const r = c.gr;
    s += `<g fill="#b4dcff" fill-opacity=".28" stroke="#3b2f4a" stroke-width="2.6"><circle cx="${100 - c.dx}" cy="${c.eyeY}" r="${r}"/><circle cx="${100 + c.dx}" cy="${c.eyeY}" r="${r}"/></g>`
      + `<path d="M${100 - c.dx + r} ${c.eyeY} L${100 + c.dx - r} ${c.eyeY}" stroke="#3b2f4a" stroke-width="2.6"/>`;
  }
  if (level === 5) {
    s += `<ellipse cx="100" cy="${c.haloY}" rx="${c.haloRx}" ry="7" fill="none" stroke="#ffc928" stroke-width="4.5"/>`
      + `<ellipse cx="100" cy="${c.haloY - 1.5}" rx="${c.haloRx - 4}" ry="3.5" fill="none" stroke="#fff3a6" stroke-width="1.6" opacity=".9"/>`;
  }
  return s;
}

// ---------------------------------------------------------------------------------------- species
const drawMouse: Draw = (level, v) => {
  const st = ST(v.d); let s = ''; const ham = !!v.ham;
  if (ham) s += C(144, 166, 6, v.m, st);
  else { const t = 'M146 168 Q182 176 178 140 Q176 124 164 122'; s += L(t, v.d, 8.5) + L(t, v.tail ?? v.m, 5); }
  s += body({ m: v.m, d: v.d, b: v.b, rx: ham ? 46 : 40, ry: ham ? 34 : 31 });
  const ex = ham ? 66 : 62; const ey = ham ? 62 : 58; const rr = ham ? 15 : 22;
  for (const x of [ex, mirror(ex)]) s += C(x, ey, rr, v.m, st) + C(x, ey, rr * 0.62, v.ear ?? v.m);
  s += E(100, 98, ham ? 52 : 46, ham ? 42 : 40, v.m, st);
  if (ham) s += E(62, 112, 17, 14, v.b ?? v.m) + E(138, 112, 17, 14, v.b ?? v.m) + E(100, 68, 15, 9, v.patch ?? v.m);
  s += E(100, 113, 17, 12, v.b ?? v.m, '', 'opacity=".9"');
  s += blush(100, 92, 20);
  s += C(100, 107, 4.5, '#ff8fa3');
  s += L('M100 111 L100 115 M100 115 Q95 120 91 117 M100 115 Q105 120 109 117', v.d, 2.2);
  s += `<rect x="95.5" y="118" width="4.5" height="6.5" rx="1.2" fill="#fff" stroke="${v.d}" stroke-width="1.2"/><rect x="100" y="118" width="4.5" height="6.5" rx="1.2" fill="#fff" stroke="${v.d}" stroke-width="1.2"/>`;
  s += L('M76 110 L50 104 M76 114 L48 116 M77 118 L52 127 M124 110 L150 104 M124 114 L152 116 M123 118 L148 127', v.d, 1.8);
  s += eyes(100, 92, 20, er(level, 7), { col: v.eye });
  return { inner: s, defs: '' };
};

const drawOx: Draw = (level, v) => {
  const st = ST(v.d); let s = '';
  let k = [0.4, 0.62, 0.8, 0.92, 1][level - 1];
  if (v.hornMax) k = Math.min(k, v.hornMax);
  const t = 'M146 160 Q170 162 166 178';
  s += L(t, v.d, 8) + L(t, v.m, 4.5) + E(166, 182, 6, 8, v.d);
  s += body({ m: v.m, d: v.d, b: v.b, hoof: v.hoof, f: v.socks ? '#fff' : null });
  for (const sg of [-1, 1]) {
    const X = (x: number) => (sg < 0 ? x : mirror(x));
    const tipX = 62 - 38 * k; const tipY = 74 - 46 * k;
    s += P(`M${X(84)} 64 Q${X(62 - 18 * k)} ${60 - 6 * k} ${X(tipX)} ${tipY} Q${X(60 - 22 * k)} ${72 - 14 * k} ${X(60)} 78Z`, v.horn ?? '#eee', st);
  }
  for (const sg of [-1, 1]) {
    const x = sg < 0 ? 54 : 146; const rot = sg < 0 ? -18 : 18;
    s += E(x, 88, 17, 9, v.m, st, `transform="rotate(${rot} ${x} 88)"`) + E(x, 88, 10, 5, v.ear ?? v.m, '', `transform="rotate(${rot} ${x} 88)"`);
  }
  s += E(100, 96, 48, 42, v.m, st);
  s += blush(100, 90, 24);
  s += E(100, 117, 29, 17, v.mz ?? v.m, st);
  s += E(90, 115, 3, 4.6, v.d) + E(110, 115, 3, 4.6, v.d);
  s += L('M95 126 Q100 131 105 126', v.d, 2.4);
  s += eyes(100, 90, 24, er(level, 7.5), { bg: v.eyeBg });
  return { inner: s, defs: '' };
};

const drawTiger: Draw = (level, v) => {
  const st = ST(v.d); let s = ''; const sc = v.stripe ?? v.d; const mz = v.mz ?? v.m;
  const t = 'M146 166 Q184 168 176 128';
  s += L(t, v.d, 15) + L(t, v.m, 10) + L('M168 142 L177 144 M172 154 L181 154', sc, 3.5) + C(176, 128, 6.5, sc);
  s += body({ m: v.m, d: v.d, b: v.b });
  s += L('M56 150 L69 154 M54 164 L68 166 M144 150 L131 154 M146 164 L132 166', sc, 4.5);
  for (const x of [64, 136]) s += C(x, 60, 15, v.m, st) + C(x, 62, 8, v.earIn ?? v.m);
  s += E(100, 98, 50, 44, v.m, st);
  if (v.fluff) s += P('M54 96 L38 100 L52 106 L40 114 L56 116 L58 100Z', mz, st) + P('M146 96 L162 100 L148 106 L160 114 L144 116 L142 100Z', mz, st);
  s += L('M100 54 L100 72 M86 57 L91 70 M114 57 L109 70', sc, 4.5);
  s += L('M52 90 L65 94 M51 102 L65 102 M148 90 L135 94 M149 102 L135 102', sc, 4.5);
  s += blush(100, 92, 22, '#ff8fa3');
  s += E(100, 116, 26, 17, mz, st);
  s += P('M93 106 Q100 103 107 106 Q104 114 100 115 Q96 114 93 106Z', v.nose ?? '#ff8fa3', `stroke="${v.d}" stroke-width="1.6" stroke-linejoin="round"`);
  s += L('M100 115 L100 119 M100 119 Q93 125 88 120 M100 119 Q107 125 112 120', v.d, 2.2);
  s += eyes(100, 92, 22, er(level, 7.5), { col: v.eye, pupil: !!v.eye });
  return { inner: s, defs: '' };
};

const drawCat: Draw = (level, v, id) => {
  const st = ST(v.d); let s = ''; let defs = ''; const earIn = v.earIn ?? v.m;
  const t = 'M144 168 Q184 178 178 138 Q176 122 162 126';
  s += L(t, v.d, 13) + L(t, v.calico ? '#3d3a4a' : v.m, 9);
  s += body({ m: v.m, d: v.d, b: v.b, rx: 42, ry: 32 });
  s += P('M58 78 L55 40 L90 60Z', v.calico ? '#f2a04a' : v.m, st) + P('M142 78 L145 40 L110 60Z', v.calico ? '#3d3a4a' : v.m, st);
  s += P('M64 68 L62 49 L80 60Z', earIn) + P('M136 68 L138 49 L120 60Z', earIn);
  s += E(100, 98, 48, 42, v.m);
  if (v.calico) {
    defs += clipDef(id, 'h', '<ellipse cx="100" cy="98" rx="48" ry="42"/>');
    s += inClip(id, 'h', E(66, 78, 28, 24, '#f2a04a') + E(138, 84, 26, 24, '#3d3a4a'));
  }
  s += E(100, 98, 48, 42, 'none', st);
  if (v.stripe) {
    s += L('M100 58 L100 70 M88 60 L91 70 M112 60 L109 70', v.stripe, 4);
    s += L('M54 92 L64 95 M54 103 L64 102 M146 92 L136 95 M146 103 L136 102', v.stripe, 3.5);
  }
  s += blush(100, 94, 22, '#ff8fa3');
  s += E(100, 116, 17, 11, v.mz ?? v.m, '', 'opacity=".95"');
  s += P('M96 109 L104 109 L100 114Z', '#ff8fa3', `stroke="${v.d}" stroke-width="1.4" stroke-linejoin="round"`);
  s += L('M100 114 L100 118 M100 118 Q94 123 89 119 M100 118 Q106 123 111 119', v.d, 2.2);
  s += L('M76 112 L48 106 M76 117 L46 118 M77 121 L50 130 M124 112 L152 106 M124 117 L154 118 M123 121 L150 130', v.whisker ?? v.d, 1.8);
  s += eyes(100, 94, 22, er(level, 8), { col: v.eye, pupil: true });
  return { inner: s, defs };
};

const drawHorse: Draw = (level, v, id) => {
  const st = ST(v.d); let s = ''; let defs = ''; const mane = v.mane ?? v.d; const ear = v.ear ?? v.m;
  s += P('M144 156 Q190 146 182 186 Q166 176 158 180 Q150 172 144 168Z', mane, st);
  s += body({ m: v.m, d: v.d, b: v.b, hoof: v.hoof ?? '#4a3a3a' });
  if (v.zebra) {
    defs += clipDef(id, 'b', '<ellipse cx="100" cy="152" rx="46" ry="33"/>');
    s += inClip(id, 'b', L('M60 130 L74 176 M80 124 L92 182 M102 122 L108 184 M124 124 L128 182 M144 130 L146 176', mane, 6));
  }
  s += P('M70 62 L65 32 L90 54Z', v.m, st) + P('M130 62 L135 32 L110 54Z', v.m, st);
  s += P('M72 54 L69 40 L82 52Z', ear) + P('M128 54 L131 40 L118 52Z', ear);
  s += P('M64 66 Q34 86 44 128 Q62 110 72 92Z', mane, st) + P('M136 66 Q166 86 156 128 Q138 110 128 92Z', mane, st);
  s += E(100, 92, 42, 40, v.m);
  if (v.zebra) {
    defs += clipDef(id, 'h', '<ellipse cx="100" cy="92" rx="42" ry="40"/>');
    s += inClip(id, 'h', L('M58 70 L74 78 M56 88 L72 92 M62 104 L76 104 M142 70 L126 78 M144 88 L128 92 M138 104 L124 104 M100 52 L100 70', mane, 5));
  }
  s += E(100, 92, 42, 40, 'none', st);
  if (v.blaze) s += E(100, 78, 6, 20, '#fff', '', 'opacity=".9"');
  s += blush(100, 90, 21);
  s += E(100, 120, 27, 20, v.mz ?? v.m, st);
  s += E(91, 122, 3.2, 4.5, v.d) + E(109, 122, 3.2, 4.5, v.d);
  s += L('M94 132 Q100 136 106 132', v.d, 2.4);
  s += P('M80 54 Q100 42 120 54 Q114 78 100 72 Q86 78 80 54Z', mane, st);
  s += eyes(100, 90, 21, er(level, 7.5));
  return { inner: s, defs };
};

function wool(cx: number, cy: number, rx: number, ry: number, n: number, r: number, fill: string, st: string): string {
  let o = '';
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * Math.PI * 2;
    o += C((cx + rx * Math.cos(a)).toFixed(1), (cy + ry * Math.sin(a)).toFixed(1), r, fill, st);
  }
  return o;
}

function drawSheep(level: number, v: Look): Drawn {
  const st = ST(v.d); const face = v.face ?? '#4e3f4d'; let s = '';
  s += E(76, 182, 14, 8, face, st) + E(124, 182, 14, 8, face, st);
  s += wool(100, 152, 40, 26, 11, 16, v.m, st) + E(100, 152, 42, 28, v.m);
  for (const sg of [-1, 1]) { const x = sg < 0 ? 52 : 148; s += E(x, 92, 17, 8, face, st, `transform="rotate(${sg < 0 ? 12 : -12} ${x} 92)"`); }
  s += wool(100, 94, 44, 40, 12, 15, v.m, st) + E(100, 94, 48, 42, v.m);
  s += E(100, 106, 34, 34, face, st);
  s += C(100, 56, 14, v.m, st) + C(84, 62, 11, v.m, st) + C(116, 62, 11, v.m, st);
  s += blush(100, 94, 21);
  s += E(100, 118, 14, 9, v.mz ?? face);
  s += E(95, 116, 2.2, 3, v.d) + E(105, 116, 2.2, 3, v.d);
  s += L('M95 124 Q100 129 105 124', '#2a2030', 2.4);
  s += eyes(100, 98, 21, er(level, 7), { bg: true });
  return { inner: s, defs: '' };
}

const drawGoat: Draw = (level, v) => {
  if (v.sheep) return drawSheep(level, v);
  const st = ST(v.d); let s = '';
  s += L('M146 152 Q158 148 156 160', v.d, 7) + L('M146 152 Q158 148 156 160', v.m, 4);
  s += body({ m: v.m, d: v.d, b: v.b, hoof: v.hoofCol ?? '#4a3a3a' });
  const k = [0.5, 0.7, 0.85, 0.95, 1][level - 1];
  for (const sg of [-1, 1]) {
    const X = (x: number) => (sg < 0 ? x : mirror(x));
    const h = (v.hornBig ? 1.25 : 1) * k;
    const tx = 50 - 12 * h; const ty = 40 - 4 * h;
    s += P(`M${X(84)} 62 Q${X(80)} ${62 - 46 * h} ${X(tx)} ${ty} Q${X(64)} ${56 - 22 * h} ${X(66)} 72Z`, v.horn ?? '#eee', st);
  }
  for (const sg of [-1, 1]) {
    const x = sg < 0 ? 52 : 148; const rot = sg < 0 ? 14 : -14;
    s += E(x, 92, 18, 8.5, v.m, st, `transform="rotate(${rot} ${x} 92)"`) + E(x, 92, 11, 4.5, v.ear ?? v.m, '', `transform="rotate(${rot} ${x} 92)"`);
  }
  s += E(100, 96, 44, 42, v.m, st);
  s += blush(100, 90, 21);
  s += E(100, 117, 22, 15, v.mz ?? v.m, st);
  s += E(93, 114, 2.6, 3.6, v.d) + E(107, 114, 2.6, 3.6, v.d);
  s += P('M92 128 Q100 158 108 128Z', v.beard ?? v.m, st);
  s += L('M94 123 Q100 128 106 123', v.d, 2.4);
  s += eyes(100, 90, 21, er(level, 7.5), { bg: v.eyeBg });
  return { inner: s, defs: '' };
};

const drawMonkey: Draw = (level, v) => {
  const st = ST(v.d); let s = ''; const k = v.kind; const face = v.face ?? v.m; const mz = v.mz ?? face; const mane = v.mane ?? v.m;
  if (k === 'baby' || k === 'macaque' || k === 'baboon') { const t = 'M144 168 Q186 172 180 136 Q178 118 164 124'; s += L(t, v.d, 12) + L(t, v.m, 8); }
  const armW = k === 'gorilla' ? 13 : (k === 'orang' ? 12 : 10);
  s += E(52, 154, armW, 18, v.m, st, 'transform="rotate(12 52 154)"') + E(148, 154, armW, 18, v.m, st, 'transform="rotate(-12 148 154)"');
  s += body({ m: v.m, d: v.d, b: v.b, cy: 152, rx: k === 'gorilla' ? 52 : (k === 'orang' ? 50 : 44), ry: 34 });
  if (k === 'baboon' || k === 'orang') {
    const pts: string[] = [];
    for (let i = 0; i < 16; i += 1) {
      const a1 = (i / 16) * Math.PI * 2; const a2 = ((i + 0.5) / 16) * Math.PI * 2; const r2 = k === 'orang' ? 60 : 62;
      pts.push(`${(100 + 44 * Math.cos(a1)).toFixed(1)} ${(92 + 40 * Math.sin(a1)).toFixed(1)}`);
      pts.push(`${(100 + r2 * Math.cos(a2)).toFixed(1)} ${(92 + (r2 - 6) * Math.sin(a2)).toFixed(1)}`);
    }
    s += P(`M${pts.join(' L')}Z`, mane, st);
  }
  const earR = k === 'gorilla' ? 9 : (k === 'orang' ? 8 : 14);
  for (const x of [54, 146]) s += C(x, 96, earR, v.m, st) + C(x, 96, earR * 0.58, face);
  s += E(100, 92, k === 'gorilla' ? 48 : 44, 40, v.m, st);
  if (k === 'gorilla') s += E(100, 58, 22, 14, v.m, st) + E(100, 56, 14, 8, v.m);
  if (k === 'macaque') s += P('M62 70 Q80 48 100 56 Q120 48 138 70 Q120 62 100 66 Q80 62 62 70Z', mane, st);
  s += E(100, k === 'orang' ? 100 : 102, k === 'gorilla' ? 30 : (k === 'orang' ? 34 : 33), k === 'orang' ? 30 : 28, face);
  if (k === 'orang') s += E(62, 104, 11, 15, v.pad ?? face, st) + E(138, 104, 11, 15, v.pad ?? face, st) + E(100, 100, 34, 30, face);
  if (k === 'baboon') s += E(100, 121, 25, 20, mz, st) + L('M80 118 L67 124 M120 118 L133 124', '#6aa7ff', 4.5) + E(100, 110, 9, 7, '#ff6b7a', st);
  else if (k === 'gorilla') s += E(100, 114, 22, 15, mz) + E(93, 111, 4, 3, '#1a1722') + E(107, 111, 4, 3, '#1a1722') + P('M62 80 Q100 68 138 80 L134 90 Q100 80 66 90Z', v.d);
  else s += E(100, 113, 18, 13, mz) + C(95, 109, 1.8, v.d) + C(105, 109, 1.8, v.d);
  s += blush(100, 92, 16, '#ff7a9c');
  s += L(k === 'baboon' ? 'M92 130 Q100 134 108 130' : 'M92 119 Q100 125 108 119', v.d, 2.4);
  s += eyes(100, 94, 16, er(level, k === 'baby' ? 8.5 : (k === 'gorilla' ? 6 : 7)), { bg: v.eyeBg });
  return { inner: s, defs: '' };
};

const drawChicken: Draw = (level, v) => {
  const st = ST(v.d); let s = ''; const k = v.kind; const wing = v.wing ?? v.m;
  if (k === 'rooster') s += P('M142 118 Q188 90 178 34 Q150 70 142 100Z', v.t1 ?? wing, st) + P('M146 132 Q198 122 196 72 Q162 98 148 118Z', v.t2 ?? wing, st);
  else if (k === 'hen') s += P('M144 124 Q174 110 172 84 Q150 98 142 110Z', v.t1 ?? wing, st);
  else if (k === 'chick') s += P('M146 128 Q166 120 164 104 Q150 112 144 118Z', wing, st);
  if (k === 'silkie') s += wool(100, 110, 54, 52, 16, 10, v.m, st);
  s += L('M86 154 L86 184 M78 186 L94 186', '#ffb020', 4.5) + L('M114 154 L114 184 M106 186 L122 186', '#ffb020', 4.5);
  s += E(100, 110, 52, 50, v.m, st);
  s += E(100, 136, 32, 26, v.b ?? v.m, '', 'opacity=".8"');
  s += E(52, 128, 15, 24, wing, st, 'transform="rotate(18 52 128)"') + E(148, 128, 15, 24, wing, st, 'transform="rotate(-18 148 128)"');
  if (k === 'rooster') s += P('M80 66 Q76 46 88 52 Q92 36 102 48 Q112 38 116 54 Q128 52 120 68Z', '#ff4d5a', 'stroke="#c92a3a" stroke-width="2.2" stroke-linejoin="round"');
  else if (k === 'hen') s += P('M90 64 Q90 52 98 56 Q102 48 108 58 Q116 58 112 66Z', '#ff4d5a', 'stroke="#c92a3a" stroke-width="2" stroke-linejoin="round"');
  else if (k === 'chick') s += L('M100 62 Q96 50 90 52 M100 62 Q100 48 100 44 M100 62 Q106 50 112 52', v.d, 3.2);
  else s += C(100, 56, 11, '#b36bd6', st) + C(87, 63, 8, '#b36bd6', st) + C(113, 63, 8, '#b36bd6', st) + E(100, 98, 36, 28, '#3b3548');
  s += blush(100, 90, 22, k === 'silkie' ? '#ff9fb4' : '#ff7a9c');
  s += P('M90 102 L110 102 L100 117Z', k === 'silkie' ? '#6a5a6a' : '#ffb020', 'stroke="#c47a0a" stroke-width="2" stroke-linejoin="round"');
  if (k === 'rooster' || k === 'hen') s += E(100, 125, 6, 8.5, '#ff4d5a', 'stroke="#c92a3a" stroke-width="1.6"');
  s += eyes(100, 90, 22, er(level, 7.5), { bg: k === 'silkie' });
  return { inner: s, defs: '' };
};

const drawDog: Draw = (level, v, id) => {
  const st = ST(v.d); let s = ''; let defs = ''; const mz = v.mz ?? v.m; const earIn = v.earIn ?? v.m; const ec = v.earC ?? v.m;
  const t = 'M146 156 Q178 150 170 124 Q166 112 154 118';
  if (v.stub) s += C(146, 160, 7, v.m, st);
  else if (v.longTail) { const t2 = 'M146 164 Q180 168 184 138'; s += L(t2, v.d, 12) + L(t2, v.m, 8); }
  else s += L(t, v.d, 13) + L(t, v.m, 9);
  s += body({ m: v.m, d: v.d, b: v.b });
  if (v.ear === 'erect') {
    s += P('M60 78 Q52 44 62 38 Q82 46 92 62Z', ec, st) + P('M140 78 Q148 44 138 38 Q118 46 108 62Z', ec, st);
    s += P('M64 66 Q60 50 66 46 Q76 52 82 62Z', earIn) + P('M136 66 Q140 50 134 46 Q124 52 118 62Z', earIn);
  } else if (v.ear === 'big') {
    s += P('M56 80 Q44 34 58 28 Q84 38 94 62Z', ec, st) + P('M144 80 Q156 34 142 28 Q116 38 106 62Z', ec, st);
    s += P('M62 68 Q56 46 62 42 Q76 50 84 62Z', earIn) + P('M138 68 Q144 46 138 42 Q124 50 116 62Z', earIn);
  } else {
    s += P('M62 62 Q36 64 38 102 Q60 100 72 84Z', ec, st) + P('M138 62 Q164 64 162 102 Q140 100 128 84Z', ec, st);
  }
  s += E(100, 98, 48, 42, v.m);
  if (v.husky) s += P('M100 60 Q84 78 66 100 Q62 118 84 130 Q100 136 116 130 Q138 118 134 100 Q116 78 100 60Z', '#fff');
  if (v.blaze) s += P('M94 56 L106 56 L110 100 L90 100Z', '#fff');
  if (v.spots) {
    defs += clipDef(id, 'h', '<ellipse cx="100" cy="98" rx="48" ry="42"/>');
    s += inClip(id, 'h', C(66, 76, 7, '#2f2c3a') + C(128, 70, 9, '#2f2c3a') + C(138, 104, 6, '#2f2c3a') + C(60, 108, 5, '#2f2c3a') + C(104, 62, 4.5, '#2f2c3a'));
  }
  s += E(100, 98, 48, 42, 'none', st);
  if (v.cheek) s += E(70, 112, 20, 15, mz) + E(130, 112, 20, 15, mz);
  if (v.brow) s += C(80, 78, 3.4, mz) + C(120, 78, 3.4, mz);
  s += blush(100, 94, 22, '#ff8fa3');
  s += E(100, 116, 24, 16, mz, '', 'opacity=".95"');
  s += E(100, 108, 8.5, 5.8, '#2b2530') + E(98, 106.5, 2.2, 1.4, '#fff', '', 'opacity=".7"');
  s += L('M100 113 L100 118 M100 118 Q93 124 88 119 M100 118 Q107 124 112 119', v.d, 2.2);
  s += P('M95 122 Q100 136 105 122Z', '#ff7a9c', 'stroke="#c2476b" stroke-width="1.6" stroke-linejoin="round"');
  s += eyes(100, 94, 22, er(level, 7.5), { col: v.eye, pupil: !!v.eye });
  return { inner: s, defs };
};

const drawPig: Draw = (level, v, id) => {
  const st = ST(v.d); let s = ''; let defs = ''; const ei = v.ei ?? v.m; const ec = v.earC ?? v.m;
  s += L('M146 150 Q164 146 158 134 Q154 126 147 132', v.d, 3.5);
  s += body({ m: v.m, d: v.d, b: v.b, cy: 152, rx: 48, ry: 33 });
  if (v.patch) {
    defs += clipDef(id, 'b', '<ellipse cx="100" cy="152" rx="48" ry="33"/>');
    s += inClip(id, 'b', E(138, 156, 32, 30, v.patch)) + E(100, 152, 48, 33, 'none', st);
  }
  if (v.mane) for (let i = 0; i < 7; i += 1) { const x = 56 + i * 15; s += P(`M${x} 64 L${x + 7} ${44 - (i % 2) * 6} L${x + 14} 64Z`, v.mane, st); }
  if (v.ear === 'fold') {
    s += P('M58 72 Q46 36 86 54 Q68 60 58 72Z', v.m, st) + P('M64 66 Q60 50 78 57 Q70 60 64 66Z', ei);
    s += P('M142 72 Q154 36 114 54 Q132 60 142 72Z', v.m, st) + P('M136 66 Q140 50 122 57 Q130 60 136 66Z', ei);
  } else if (v.ear === 'droop') {
    s += P('M62 64 Q36 66 38 102 Q60 100 72 82Z', ec, st) + P('M138 64 Q164 66 162 102 Q140 100 128 82Z', ec, st);
  } else {
    s += P('M62 68 L54 42 L88 56Z', ec, st) + P('M138 68 L146 42 L112 56Z', ec, st);
    s += P('M62 60 L58 48 L74 56Z', ei) + P('M138 60 L142 48 L126 56Z', ei);
  }
  s += E(100, 100, 52, 46, v.m);
  if (v.patch) {
    defs += clipDef(id, 'h', '<ellipse cx="100" cy="100" rx="52" ry="46"/>');
    s += inClip(id, 'h', P('M40 40 L160 40 L160 88 Q130 80 100 90 Q70 80 40 88Z', v.patch));
  }
  s += E(100, 100, 52, 46, 'none', st);
  s += E(78, 68, 13, 7, '#fff', '', 'transform="rotate(-25 78 68)" opacity=".35"');
  s += blush(100, 94, 24);
  s += E(100, 113, v.boar ? 22 : 19, v.boar ? 15 : 13, v.sn ?? v.m, st);
  s += E(93, 113, 2.8, 4.2, v.nos ?? '#c2476b') + E(107, 113, 2.8, 4.2, v.nos ?? '#c2476b');
  if (v.boar) s += P('M84 124 Q78 112 84 102 Q92 112 94 122Z', '#fff8e8', st) + P('M116 124 Q122 112 116 102 Q108 112 106 122Z', '#fff8e8', st);
  s += L('M94 130 Q100 135 106 130', v.mouth ?? '#8a3350', 2.6);
  s += eyes(100, 94, 24, er(level, v.boar ? 6.5 : 7.5), { bg: v.eyeBg });
  return { inner: s, defs };
};

function drawDragon(level: number, v: Look): Drawn {
  const st = ST(v.d); let s = '';
  const gold = level === 5 ? (v.horn5 ?? v.horn ?? '#ffd25a') : (v.horn ?? '#ffd25a');
  const tail = 'M136 162 Q174 172 168 142 Q165 128 152 132';
  s += L(tail, v.d, 16) + L(tail, v.m, 11);
  if (level >= 2) s += P('M152 132 L142 118 L162 122Z', gold, `stroke="${v.d}" stroke-width="2" stroke-linejoin="round"`);
  s += body({ m: v.m, d: v.d, b: v.b, fx: [80, 120], fy: 181, frx: 14, fry: 8, cy: 150, rx: 40, ry: 33 });
  s += E(62, 150, 8, 12, v.m, st, 'transform="rotate(20 62 150)"') + E(138, 150, 8, 12, v.m, st, 'transform="rotate(-20 138 150)"');
  const h = [4, 10, 14, 18, 22][level - 1];
  s += P(`M74 66 L64 ${60 - h} L86 60Z`, gold, st) + P(`M126 66 L136 ${60 - h} L114 60Z`, gold, st);
  if (level >= 4) s += P('M62 90 L42 94 L62 106Z', gold, st) + P('M138 90 L158 94 L138 106Z', gold, st);
  s += C(100, 92, 40, v.m, st);
  if (level >= 2) s += P('M90 56 L94 45 L98 55Z M98 54 L102 41 L106 54Z M106 55 L110 45 L114 56Z', gold, `stroke="${v.d}" stroke-width="1.8" stroke-linejoin="round"`);
  s += E(80, 68, 11, 6, '#fff', '', 'transform="rotate(-25 80 68)" opacity=".35"');
  s += blush(100, 88, 18);
  s += E(100, 108, 22, 14, v.mz ?? v.m, st);
  s += E(92, 106, 2.5, 3.5, v.d) + E(108, 106, 2.5, 3.5, v.d);
  s += eyes(100, 88, 18, er(level, 7.5));
  s += L('M93 119 Q100 125 107 119', '#8a3340', 2.6);
  if (level >= 3) {
    const far = level >= 4 ? 34 : 52;
    s += L(`M78 112 Q60 120 ${far} 108`, gold, 3.2) + L(`M122 112 Q140 120 ${200 - far} 108`, gold, 3.2);
  }
  if (level === 5) s += '<g class="float"><circle cx="152" cy="68" r="9" fill="#fff6c2" stroke="#ffb800" stroke-width="2.5"/><circle cx="149" cy="65" r="3" fill="#fff" opacity=".9"/></g>';
  return { inner: s, defs: '' };
}

function drawSnake(level: number, v: Look, id: string): Drawn {
  const show = level >= 2; let defs = ''; let fill = v.m; let s = ''; const st = ST(v.d); const belly = v.b ?? v.m;
  if (v.pattern === 'stripes' && show && v.sw && v.stripe) {
    defs = `<pattern id="${id}p" width="${v.sw}" height="12" patternUnits="userSpaceOnUse"><rect width="${v.sw}" height="12" fill="${v.m}"/><rect width="${v.sw / 2}" height="12" fill="${v.stripe}"/></pattern>`;
    fill = `url(#${id}p)`;
  }
  const tail = 'M146 166 Q178 172 172 146 Q169 134 158 138';
  s += L(tail, v.d, 17) + L(tail, v.m, 12);
  if (show && v.tip) s += C(158, 138, 6.5, v.tip);
  if (show && v.rattle) {
    const rs = 'stroke="#a8793f" stroke-width="1.8"';
    s += E(159, 136, 8, 6, '#f0dfb6', rs) + E(161, 126, 6.5, 5, '#f0dfb6', rs) + E(162, 118, 5, 4, '#f0dfb6', rs);
  }
  for (const [cy, rx, ry] of [[162, 58, 20], [142, 48, 19], [124, 38, 16]]) s += E(100, cy, rx, ry, fill, st) + E(100, cy + ry * 0.42, rx * 0.68, ry * 0.38, belly, '', 'opacity=".75"');
  if (v.pattern === 'diamond' && show) {
    for (const [x, y] of [[70, 160], [100, 165], [130, 160], [80, 142], [120, 142], [100, 124]]) s += P(`M${x} ${y - 6} L${x + 6} ${y} L${x} ${y + 6} L${x - 6} ${y}Z`, v.d, '', 'opacity=".55"');
  }
  if (v.hood && show) s += E(100, 100, 58, 42, v.hood, st);
  s += E(100, 92, 40, 35, v.m, st) + E(100, 106, 27, 15, belly, '', 'opacity=".8"');
  s += E(80, 72, 11, 6, '#fff', '', 'transform="rotate(-25 80 72)" opacity=".35"');
  s += blush(100, 92, 16);
  s += eyes(100, 90, 16, er(level, 7.5));
  s += L('M100 112 L100 121 M100 121 L95 126 M100 121 L105 126', '#ff4d6d', 2.5);
  s += L('M92 105 Q100 113 108 105', '#5b2a3a', 2.6);
  return { inner: s, defs };
}

// ---------------------------------------------------------------------------------------- catalogue
interface SpeciesArt { draw: Draw; acc: Acc; looks: Record<string, Look> }

const ART_A: Pick<Record<Species, SpeciesArt>, 'rat' | 'ox' | 'tiger' | 'cat'> = {
  rat: {
    draw: drawMouse, acc: { neckY: 140, cardY: 156, eyeY: 92, dx: 20, gr: 12, haloY: 28, haloRx: 22, bowX: 84, bowY: 58 },
    looks: {
      bach: { m: '#ffffff', d: '#bdb6d4', b: '#f6f3fc', ear: '#ffc2d1', tail: '#ffb3c6', eye: '#e0405a' },
      xam: { m: '#a7adbd', d: '#656b82', b: '#d9dce6', ear: '#ffb3c6', tail: '#e7a9b8' },
      hamster: { ham: true, m: '#ffcf86', d: '#c98a3a', b: '#fff3da', ear: '#ffb3a6', patch: '#e8934a' },
      cong: { m: '#8f6e56', d: '#54402f', b: '#cfb79c', ear: '#e7a98f', tail: '#d9a28e', deco: 'scarf', decoCol: '#e5934a' },
    },
  },
  ox: {
    draw: drawOx, acc: { neckY: 140, cardY: 156, eyeY: 90, dx: 24, gr: 13, haloY: 40, haloRx: 22, bowX: 82, bowY: 58 },
    looks: {
      den: { m: '#5f5c78', d: '#2f2c3f', b: '#77738f', mz: '#8a869e', horn: '#ece4d2', ear: '#c98a9a', hoof: '#2a2733', eyeBg: true },
      nghe: { hornMax: 0.5, m: '#d9a066', d: '#9a6532', b: '#efc794', mz: '#f2d3a8', horn: '#f6e8c8', ear: '#ffb59a', hoof: '#8a5a2a' },
      trang: { m: '#fbf7f2', d: '#c3b8aa', b: '#ffffff', mz: '#ffcfc8', horn: '#e9d9b8', ear: '#ffc2cc', hoof: '#b8a898' },
      botot: { socks: true, m: '#6b4a35', d: '#3a2518', b: '#8a6448', mz: '#a58161', horn: '#f3e6b8', ear: '#d9a58a', hoof: '#3a2518', deco: 'scarf', decoCol: '#e5484d' },
    },
  },
  tiger: {
    draw: drawTiger, acc: { neckY: 140, cardY: 156, eyeY: 92, dx: 22, gr: 12, haloY: 36, haloRx: 20, bowX: 80, bowY: 56 },
    looks: {
      vang: { m: '#ffab3d', d: '#c06a14', b: '#fff1d6', mz: '#fff1d6', stripe: '#4a2a14', earIn: '#fff1d6' },
      trang: { m: '#f7f4f0', d: '#b8b1c8', b: '#ffffff', mz: '#ffffff', stripe: '#6a7a9a', earIn: '#ffd0dc', eye: '#4aa8ff', nose: '#ffb3c6' },
      den: { m: '#4b4760', d: '#1f1c28', b: '#6e6a85', mz: '#a39db8', stripe: '#25212f', earIn: '#9a7aa8', eye: '#ffd54a', deco: 'scarf', decoCol: '#8d6aff' },
      siberia: { fluff: true, m: '#ffc977', d: '#c98a3c', b: '#ffffff', mz: '#ffffff', stripe: '#5a3720', earIn: '#ffffff' },
    },
  },
  cat: {
    draw: drawCat, acc: { neckY: 138, cardY: 156, eyeY: 94, dx: 22, gr: 12, haloY: 32, haloRx: 18, bowX: 82, bowY: 56 },
    looks: {
      cam: { m: '#ffa94d', d: '#c4701c', b: '#fff0dc', mz: '#fff0dc', stripe: '#e0802a', earIn: '#ffc2cc', eye: '#a6e05c' },
      den: { m: '#3f3b4d', d: '#1e1b28', b: '#5c5870', mz: '#6a657e', earIn: '#7a5a8a', eye: '#ffd54a', whisker: '#c9c4e0', deco: 'scarf', decoCol: '#a06bff' },
      tamthe: { calico: true, m: '#ffffff', d: '#b8b1c0', b: '#ffffff', mz: '#ffffff', earIn: '#ffc2cc', eye: '#8ad65a' },
      xamanh: { m: '#9aa3b8', d: '#5c647a', b: '#dfe3ee', mz: '#dfe3ee', stripe: '#7d86a0', earIn: '#ffb3c6', eye: '#ffb74a' },
    },
  },
};

const ART_B: Pick<Record<Species, SpeciesArt>, 'dragon' | 'snake' | 'horse' | 'goat'> = {
  dragon: {
    draw: drawDragon, acc: { neckY: 130, cardY: 148, eyeY: 88, dx: 18, gr: 12, haloY: 30, haloRx: 18, noL2: true },
    looks: {
      do: { m: '#ff7b6b', d: '#d4524a', b: '#ffe3a8', mz: '#ffb0a3', horn: '#ffd25a', horn5: '#ffb800' },
      vang: { m: '#ffc83d', d: '#c98a10', b: '#fff3c4', mz: '#ffe08a', horn: '#ff9a3d', horn5: '#ff7a1a' },
      thanhlong: { m: '#4fd1a5', d: '#1f9a74', b: '#e0fff1', mz: '#9bf0cf', horn: '#ffe08a', horn5: '#ffc928' },
      bang: { m: '#9fd8ff', d: '#4a8fc9', b: '#f2fbff', mz: '#d4efff', horn: '#e6f6ff', horn5: '#bfe8ff' },
    },
  },
  snake: {
    draw: drawSnake, acc: { neckY: 127, cardY: 146, eyeY: 90, dx: 16, gr: 11, haloY: 50, haloRx: 24, noL2: true },
    looks: {
      chuong: { m: '#d9b57c', d: '#a8793f', b: '#f6e7c4', pattern: 'diamond', rattle: true },
      homang: { m: '#a9a05a', d: '#6f6a33', b: '#ecdfa0', pattern: 'plain', hood: '#8b8444' },
      capnong: { m: '#ffd43b', d: '#3a2f2a', b: '#fff0a8', pattern: 'stripes', stripe: '#2b2530', sw: 20 },
      capnia: { m: '#f4f1fa', d: '#2b2530', b: '#ffffff', pattern: 'stripes', stripe: '#2b2530', sw: 24 },
      rao: { m: '#c9a05a', d: '#7e5a2b', b: '#f2dcae', pattern: 'plain' },
      luc: { m: '#6fdc7a', d: '#2f9a4a', b: '#d8f8cf', pattern: 'plain', tip: '#ff5470' },
    },
  },
  horse: {
    draw: drawHorse, acc: { neckY: 142, cardY: 158, eyeY: 90, dx: 21, gr: 12, haloY: 25, haloRx: 18, bowX: 80, bowY: 60 },
    looks: {
      nau: { m: '#b0703a', d: '#6e4220', b: '#cf9a66', mz: '#d19a66', mane: '#3a2418', ear: '#e8b08a', blaze: true },
      bach: { m: '#fbf9ff', d: '#b8b1d0', b: '#ffffff', mz: '#ffe0e6', mane: '#cfc8ea', ear: '#ffd0dc', hoof: '#b8b1d0' },
      van: { zebra: true, m: '#fbf9ff', d: '#2b2530', b: '#ffffff', mz: '#6a6478', mane: '#2b2530', ear: '#ffb3c6', hoof: '#2b2530' },
      pony: { m: '#ffd58a', d: '#cf9b4a', b: '#fff0d0', mz: '#fff0d0', mane: '#ff8fb8', ear: '#ffb3c6', bow: '#7a5cff' },
    },
  },
  goat: {
    draw: drawGoat, acc: { neckY: 140, cardY: 156, eyeY: 90, dx: 21, gr: 12, haloY: 40, haloRx: 18, bowX: 80, bowY: 58 },
    looks: {
      trang: { m: '#fbf9ff', d: '#b9b2cc', b: '#ffffff', mz: '#f0e6e8', beard: '#ffffff', horn: '#e9dfc4', ear: '#ffc2cc' },
      nui: { hornBig: true, m: '#a8896b', d: '#6a4f38', b: '#cdb394', mz: '#d6bfa4', beard: '#7a5f48', horn: '#d8cfae', ear: '#e0b79e', deco: 'scarf', decoCol: '#3b82f6' },
      den: { m: '#46404f', d: '#231f2b', b: '#625b70', mz: '#7a7390', beard: '#2f2a38', horn: '#d9d1bf', ear: '#b57a90', eyeBg: true },
      cuu: { sheep: true, m: '#fffdfa', d: '#bdb4cc', face: '#4e3f4d', mz: '#6b5a69' },
    },
  },
};

const ART_C: Pick<Record<Species, SpeciesArt>, 'monkey' | 'rooster' | 'dog' | 'pig'> = {
  monkey: {
    draw: drawMonkey, acc: { neckY: 134, cardY: 152, eyeY: 94, dx: 16, gr: 11, haloY: 36, haloRx: 22, bowX: 80, bowY: 58 },
    looks: {
      con: { kind: 'baby', m: '#d9a36a', d: '#8a5a30', b: '#f0c9a0', face: '#ffe6cf', mz: '#ffd0b0' },
      vang: { kind: 'macaque', m: '#c78a3a', d: '#7a4f22', b: '#e8c38a', face: '#ffc0b0', mz: '#ffb09f', mane: '#9a6a2a' },
      dot: { kind: 'gorilla', m: '#4a4756', d: '#25222e', b: '#6a6478', face: '#37333f', mz: '#6a6478', eyeBg: true, deco: 'scarf', decoCol: '#e5484d' },
      dauc: { kind: 'baboon', m: '#9b8b6a', d: '#5e5238', b: '#cdbf9a', face: '#6e6a7a', mz: '#6e6a7a', mane: '#cdbf9a', deco: 'scarf', decoCol: '#2f8df0' },
      duoiuoi: { kind: 'orang', m: '#e0732e', d: '#9a4414', b: '#f0a060', face: '#d9a07a', mz: '#e9b896', pad: '#c98a63', mane: '#e0732e' },
    },
  },
  rooster: {
    draw: drawChicken, acc: { neckY: 130, cardY: 150, eyeY: 90, dx: 22, gr: 12, haloY: 34, haloRx: 22, bowX: 76, bowY: 70 },
    looks: {
      trong: { kind: 'rooster', m: '#f0a050', d: '#8a4a1c', b: '#ffe0b0', wing: '#c8622a', t1: '#2fa38a', t2: '#e0404a' },
      mai: { kind: 'hen', m: '#c98a52', d: '#7a4a22', b: '#ecd0a8', wing: '#a86a38', t1: '#a86a38' },
      con: { kind: 'chick', m: '#ffe066', d: '#d9a421', b: '#fff2a8', wing: '#ffd23a' },
      ac: { kind: 'silkie', m: '#ffffff', d: '#bdb4cc', b: '#f7f3ff', wing: '#f4f0ff' },
    },
  },
  dog: {
    draw: drawDog, acc: { neckY: 140, cardY: 156, eyeY: 94, dx: 22, gr: 12, haloY: 34, haloRx: 20, bowX: 80, bowY: 56 },
    looks: {
      shiba: { ear: 'erect', m: '#f2a04a', d: '#b8661a', b: '#fff3e3', mz: '#fff3e3', earIn: '#ffd9b0', cheek: true, brow: true },
      corgi: { ear: 'big', stub: true, blaze: true, m: '#f0983a', d: '#b0621a', b: '#ffffff', mz: '#ffffff', earIn: '#ffd9b0' },
      husky: { ear: 'erect', husky: true, m: '#7f8aa6', d: '#4a5270', b: '#ffffff', mz: '#ffffff', earIn: '#ffd0dc', eye: '#6fd0ff' },
      dalmatian: { ear: 'floppy', longTail: true, spots: true, m: '#ffffff', d: '#b8b1c8', b: '#ffffff', mz: '#ffffff', earC: '#2f2c3a' },
      co: { ear: 'floppy', m: '#e6b25e', d: '#9a6a22', b: '#f5deb0', mz: '#f5deb0', earC: '#c78f3a' },
    },
  },
  pig: {
    draw: drawPig, acc: { neckY: 146, cardY: 156, eyeY: 94, dx: 24, gr: 13, haloY: 32, haloRx: 24, bowX: 74, bowY: 54 },
    looks: {
      hong: { ear: 'fold', m: '#ffb7cb', d: '#ef7fa0', b: '#ffd9e4', sn: '#ff9db8', ei: '#ff9db8' },
      nha: { ear: 'droop', m: '#ffe3df', d: '#d89a95', b: '#fff3f1', sn: '#f4a9a6', nos: '#b9605f' },
      den: { ear: 'droop', m: '#4a4452', d: '#2a2530', b: '#605869', sn: '#7a6f82', eyeBg: true, mouth: '#ffd0dc', bow: '#ff8fb8' },
      mongcai: { ear: 'droop', m: '#fff1ee', d: '#8a7480', b: '#ffffff', sn: '#ffb0b8', patch: '#3b3541', earC: '#3b3541', nos: '#7a3a4a' },
      rung: { ear: 'point', boar: true, m: '#8a6a4f', d: '#4e3a2b', b: '#a78a6d', sn: '#b08968', ei: '#d9a58a', mane: '#4e3a2b', nos: '#4e3a2b', mouth: '#4e3a2b', deco: 'scarf', decoCol: '#e5484d' },
    },
  },
};

let artCache: Record<Species, SpeciesArt> | null = null;
/** Lazy so the catalogue parts can sit anywhere in this file. */
function art(): Record<Species, SpeciesArt> {
  artCache ??= { ...ART_A, ...ART_B, ...ART_C };
  return artCache;
}

/** Variant ids that have a drawing, per species (tests check it matches the domain catalogue). */
export function artVariantIds(species: Species): string[] {
  return Object.keys(art()[species].looks);
}

export interface PetSvgOptions {
  species: Species;
  variant: string;
  /** 1..5 */
  level: number;
  /** Square crop of the head for round avatars. */
  crop?: boolean;
  /** Christmas accessories to draw on the pet (REQ-20261209-01). Not drawn on cropped avatars. */
  noelItems?: readonly NoelItem[];
}

export function petSvg({ species, variant, level, crop = false, noelItems }: PetSvgOptions): string {
  const sp = art()[species];
  const look = sp.looks[variant] ?? Object.values(sp.looks)[0];
  const lv = Math.max(1, Math.min(5, Math.round(level)));
  const id = `pet-${species}-${variant}-${lv}-${crop ? 'c' : 'f'}`;
  const r = sp.draw(lv, look, id);
  const gear = !crop && noelItems && noelItems.length > 0 ? noelGearSvg(noelItems, sp.acc.neckY, sp.acc.haloY) : null;
  const sc = SCALE[lv - 1];
  const defs = `<defs><radialGradient id="${id}a"><stop offset="0" stop-color="#ffe27a" stop-opacity=".95"/><stop offset=".6" stop-color="#ffe27a" stop-opacity=".35"/><stop offset="1" stop-color="#ffe27a" stop-opacity="0"/></radialGradient>${r.defs}</defs>`;
  const aura = lv === 5 ? `<circle class="aura" cx="100" cy="108" r="94" fill="url(#${id}a)"/>` : '';
  const sparks = lv === 5 ? star(34, 58, 8, 0) + star(168, 46, 9, 0.6) + star(28, 138, 7, 1.1) + star(174, 130, 8, 0.3) : '';
  const shadow = `<ellipse cx="100" cy="188" rx="${54 * sc}" ry="7" fill="#000" opacity=".12"/>`;
  const vb = crop ? '28 22 144 144' : '0 0 200 200';
  return `<svg viewBox="${vb}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">${defs}${aura}${shadow}`
    + `<g transform="translate(100 186) scale(${sc}) translate(-100 -186)">${gear?.back ?? ''}${r.inner}${accessories(lv, sp.acc, look)}${gear?.front ?? ''}</g>${sparks}</svg>`;
}

const CRACKS = ['M70 92 L80 100 L74 110 L86 116', 'M126 84 L118 96 L128 104 L120 114', 'M60 134 L72 138 L68 148', 'M136 136 L126 142 L134 152', 'M92 60 L100 70 L94 80 L104 88'];

/** Egg with one crack per incubation day; a spoiled egg turns green with stink lines. */
export function eggSvg({ cracks, spoiled = false, hatchDays = 5 }: { cracks: number; spoiled?: boolean; hatchDays?: number }): string {
  const shell = spoiled ? '#cfe3a8' : '#fff7e8'; const stroke = spoiled ? '#8aa25a' : '#e8c99a'; const spots = spoiled ? '#a9c27a' : '#ffd6e2';
  const shown = Math.max(0, Math.min(CRACKS.length, Math.round((cracks / hatchDays) * CRACKS.length)));
  let s = '<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">';
  s += '<ellipse cx="100" cy="190" rx="50" ry="7" fill="#000" opacity=".12"/>';
  s += `<path d="M100 28 C138 28 162 96 162 128 C162 168 136 190 100 190 C64 190 38 168 38 128 C38 96 62 28 100 28Z" fill="${shell}" stroke="${stroke}" stroke-width="4"/>`;
  s += `<ellipse cx="72" cy="140" rx="12" ry="9" fill="${spots}"/><ellipse cx="128" cy="112" rx="9" ry="7" fill="${spots}"/><ellipse cx="108" cy="164" rx="7" ry="5" fill="${spots}"/>`;
  s += '<ellipse cx="78" cy="70" rx="12" ry="7" fill="#fff" opacity=".7" transform="rotate(-30 78 70)"/>';
  for (let i = 0; i < shown; i += 1) s += `<path d="${CRACKS[i]}" fill="none" stroke="#9a7a52" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
  if (spoiled) {
    s += '<path d="M84 124 L92 132 M92 124 L84 132 M108 124 L116 132 M116 124 L108 132" stroke="#4a5a2a" stroke-width="3" stroke-linecap="round"/>';
    s += '<path d="M90 150 Q100 144 110 150" stroke="#4a5a2a" stroke-width="3" fill="none" stroke-linecap="round"/>';
    s += '<path class="stink" d="M60 40 q8 -8 0 -16 q-8 -8 0 -16" fill="none" stroke="#8aa25a" stroke-width="3" stroke-linecap="round"/>';
    s += '<path class="stink" style="animation-delay:.5s" d="M140 40 q8 -8 0 -16 q-8 -8 0 -16" fill="none" stroke="#8aa25a" stroke-width="3" stroke-linecap="round"/>';
  } else {
    s += '<path d="M84 128 Q90 134 96 128 M104 128 Q110 134 116 128" stroke="#7a5a3a" stroke-width="3" fill="none" stroke-linecap="round"/>';
    s += '<ellipse cx="78" cy="140" rx="7" ry="4" fill="#ff7a9c" opacity=".45"/><ellipse cx="122" cy="140" rx="7" ry="4" fill="#ff7a9c" opacity=".45"/>';
  }
  return `${s}</svg>`;
}
