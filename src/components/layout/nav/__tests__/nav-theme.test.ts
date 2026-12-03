/**
 * Menu trái đọc được trên cả 4 theme, sáng và tối (spec 2026-12-03-left-nav-design.md §7):
 * chữ ≥ 4,5:1, vạch chỉ vị trí và viền focus ≥ 3:1.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

import { contrastRatio, declarationsFor, flatten, parseColor, parseTokenBlocks, resolveToken, type Rgb } from '@/lib/design-system/css-tokens';

const APP_DIR = path.resolve(import.meta.dirname, '..', '..', '..', '..', 'app');
const BLOCKS = ['ias-tokens.css', 'globals.css'].flatMap((file) => parseTokenBlocks(readFileSync(path.join(APP_DIR, file), 'utf8')));

/** The declarations the browser would end up with: by specificity, then source order. */
function tokensFor(brand: string, mode: 'dark' | 'light'): Map<string, string> {
  const applies = (selector: string) => selector.split(',').map((part) => part.trim()).find((part) => {
    if (part === '@theme') return true;
    if (!/^:root(\[[^\]]+\])*$/.test(part)) return false;
    const wantedBrand = part.match(/data-brand="([^"]+)"/)?.[1];
    const wantedMode = part.match(/data-theme="([^"]+)"/)?.[1];
    return (!wantedBrand || wantedBrand === brand) && (!wantedMode || wantedMode === mode);
  });
  const matched = BLOCKS.flatMap((block, order) => {
    const part = applies(block.selector);
    return part ? [{ block, order, specificity: part === '@theme' ? -1 : part.split('[').length - 1 }] : [];
  });
  matched.sort((a, b) => a.specificity - b.specificity || a.order - b.order);
  const declared = new Map<string, string>();
  for (const { block } of matched) for (const [name, value] of block.declarations) declared.set(name, value);
  return declared;
}

describe('panel bay hiện ngay để bàn phím đưa focus vào được', () => {
  // "Giảm chuyển động" gắn chuyển tiếp 0,01ms cho mọi phần tử, kể cả visibility được thừa kế qua từng lớp
  // con: panel ẩn rồi mới hiện thì focus() vào mục bên trong bị trình duyệt bỏ qua.
  it('không ẩn panel trong lúc đo vị trí (layout effect chạy trước khi vẽ nên không nháy)', () => {
    const source = readFileSync(path.join(import.meta.dirname, '..', 'SideNav.tsx'), 'utf8');
    assert.doesNotMatch(source, /visibility/);
  });

  it('vị trí panel có hiệu lực ngay, panel cấp 3 đo theo nó', () => {
    const css = readFileSync(path.join(APP_DIR, 'globals.css'), 'utf8');
    assert.equal(declarationsFor(css, '.nav-panel').get('transition-property'), 'none');
  });
});

for (const brand of ['ias', 'wise', 'legacy', 'pink']) {
  for (const mode of ['light', 'dark'] as const) {
    describe(`menu trái — ${brand} ${mode}`, () => {
      const declared = tokensFor(brand, mode);
      const color = (token: string, over?: Rgb): Rgb => {
        const value = resolveToken(token, declared);
        const parsed = parseColor(value);
        assert.ok(parsed, `${token} = "${value}" không phải màu`);
        return over ? flatten(parsed, over) : parsed;
      };
      const atLeast = (minimum: number, foreground: string, background: Rgb, label: string) => {
        const ratio = contrastRatio(color(foreground, background), background);
        assert.ok(ratio >= minimum, `${foreground} trên ${label} chỉ đạt ${ratio.toFixed(2)}:1`);
      };

      it('chữ trên thanh menu: thường, khi rê, khi đang chọn', () => {
        const bar = color('--nav-bg');
        atLeast(4.5, '--nav-text', bar, 'nền menu');
        atLeast(4.5, '--nav-text-strong', color('--nav-hover-bg', bar), 'nền rê chuột');
        atLeast(4.5, '--nav-active-text', color('--nav-active-bg', bar), 'nền đang chọn');
      });

      it('vạch chỉ vị trí và viền focus', () => {
        const bar = color('--nav-bg');
        atLeast(3, '--nav-indicator', bar, 'nền menu');
        atLeast(3, '--nav-focus', bar, 'nền menu');
      });

      it('chữ trong panel bay: thường, khi rê, khi đang chọn', () => {
        const panel = color('--surface-panel');
        atLeast(4.5, '--text-primary', panel, 'nền panel');
        atLeast(4.5, '--text-primary', color('--surface-hover', panel), 'nền rê trong panel');
        atLeast(4.5, '--nav-panel-active-text', color('--accent-soft', panel), 'nền đang chọn trong panel');
      });

      it('rê chuột khác với nền menu', () => {
        const bar = color('--nav-bg');
        assert.notDeepEqual(color('--nav-hover-bg', bar), bar);
      });
    });
  }
}
