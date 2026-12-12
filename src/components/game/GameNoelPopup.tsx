'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { X } from '@phosphor-icons/react';
import { formatDateVi } from '@/modules/game/domain/dates';
import { useGame } from './GameProvider';
import { PetArt } from './PetArt';

const FLAKES = 16;

const NEWS: Array<{ emoji: string; title: string; text: string }> = [
  { emoji: '🎁', title: 'Quà Noel', text: 'Tặng bạn 1 lượt quay hôm nay, vào TTM 2 ngày liền có thêm lượt' },
  { emoji: '💞', title: 'Ghép đôi', text: 'Hai bé nắm tay đi dạo, chung xe tuần lộc' },
  { emoji: '🍼', title: 'Pet con', text: 'Bên nhau 30 ngày, đón thêm một bé mới' },
];

/**
 * "What's new" popup of the Noel update (REQ-20261209-02): from 06:00 10/12/2026 (server clock), shown ONCE per player
 * on any page after sign-in, never together with the launch popup. Either button closes it for good (saved on the
 * server). Snow stops with prefers-reduced-motion.
 */
export function GameNoelPopup() {
  const game = useGame();
  const router = useRouter();
  const [closed, setClosed] = React.useState(false);
  const cta = React.useRef<HTMLButtonElement>(null);
  const open = !closed && game?.enabled === true && game.state?.showNoelPopup === true;
  React.useEffect(() => { if (open) cta.current?.focus(); }, [open]);
  if (!open || !game?.state) return null;
  const { endOn } = game.state.noel;
  const close = (go: boolean) => {
    setClosed(true);
    void game.act({ action: 'dismissNoelPopup' });
    if (go) router.push('/goc-pet?tab=tarot');
  };
  return (
    <div className="fixed inset-0 z-[85] flex overflow-y-auto bg-[var(--gp-dark)]/70 p-3 backdrop-blur-sm">
      <div role="dialog" aria-modal="true" aria-labelledby="gp-noel-pop-title" aria-describedby="gp-noel-pop-desc"
        onKeyDown={(e) => { if (e.key === 'Escape') close(false); }}
        className="gp-page gp-noel-pop gp-pop relative m-auto w-full min-w-0 max-w-md overflow-hidden rounded-[28px] text-center text-[var(--gp-ink)] shadow-2xl">
        <div className="gp-noel-pop-sky relative h-44 overflow-hidden" aria-hidden="true">
          {Array.from({ length: FLAKES }, (_, i) => (
            <span key={i} className="gp-snowflake"
              style={{ left: `${(i * 61) % 100}%`, fontSize: `${9 + (i % 5) * 3}px`, animationDuration: `${6 + (i % 4) * 1.5}s`, animationDelay: `-${(i * 7) % 9}s` }}>
              {i % 3 === 0 ? '❄' : '•'}
            </span>
          ))}
          <span className="gp-noel-tree absolute bottom-2 left-5 text-5xl">🎄<span className="gp-noel-star">✨</span></span>
          <span className="gp-noel-tree absolute right-6 bottom-3 text-4xl">🎄</span>
          <span className="gp-noel-pop-hill absolute inset-x-0 bottom-0 h-10" />
          <span className="gp-intro-float absolute bottom-1 left-1/2 block size-36 -translate-x-1/2">
            <PetArt species="cat" variant="cam" level={3} noelItems={['hat', 'scarf', 'sleigh']} className="size-full" label="" />
          </span>
        </div>
        <button type="button" onClick={() => close(false)} aria-label="Đóng" className="absolute top-3 right-3 z-10 rounded-full bg-white/85 p-2 hover:bg-white">
          <X className="size-4" weight="bold" aria-hidden="true" />
        </button>
        <div className="px-5 pt-3 pb-5 sm:px-7">
          <span className="gp-noel-banner gp-head inline-block rounded-full px-3 py-0.5 text-xs font-extrabold tracking-wide uppercase">🎅 Cập nhật Góc Pet</span>
          <h2 id="gp-noel-pop-title" className="gp-head mt-2 text-3xl leading-tight font-extrabold">Giáng Sinh đã về!</h2>
          <p id="gp-noel-pop-desc" className="mt-1 text-sm text-[var(--gp-muted)]">Chương trình Noel diễn ra đến hết {formatDateVi(endOn)}. Đồ Noel sẽ biến mất sau ngày này.</p>
          <ul className="mt-3 space-y-2 text-left">
            {NEWS.map((n) => (
              <li key={n.title} className="flex items-center gap-3 rounded-2xl bg-[var(--gp-soft)] px-3 py-2">
                <span className="w-8 shrink-0 text-center text-2xl" aria-hidden="true">{n.emoji}</span>
                <span className="text-sm"><b className="gp-head text-base">{n.title}</b> · {n.text}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-[var(--gp-muted)]">🌨️ Sở thú cũng đã phủ tuyết, ghé xem nhé!</p>
          <div className="mt-4 flex flex-col-reverse items-center justify-center gap-2 sm:flex-row">
            <button type="button" onClick={() => close(false)} className="rounded-2xl px-5 py-2.5 text-sm font-bold text-[var(--gp-muted)] hover:bg-[var(--gp-soft)]">Để sau</button>
            <button ref={cta} type="button" onClick={() => close(true)} className="gp-head gp-noel-pop-cta rounded-2xl px-6 py-2.5 text-lg font-extrabold">
              Xem quà Noel 🎁
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
