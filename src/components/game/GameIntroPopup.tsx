'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { X } from '@phosphor-icons/react';
import { DEFAULT_CONFIG } from '@/modules/game/domain/config';
import { useGame } from './GameProvider';
import { EggArt, PetArt } from './PetArt';

/** Owner artwork: Lv5 "Huyền thoại" dragon (cropped from pet-collection/dragon.jfif). SVG fallback if it fails. */
const HERO_IMAGE = '/game/rong-huyen-thoai.jpg';

const FEATURES: Array<{ icon: React.ReactNode; title: string; text: string }> = [
  { icon: <EggArt cracks={3} className="size-10" label="" />, title: 'Ấp trứng 5 ngày', text: `Mỗi ngày dùng TTM đủ ${DEFAULT_CONFIG.validMinutes} phút là trứng nứt thêm` },
  { icon: <span className="text-4xl" aria-hidden="true">🐲</span>, title: '12 con giáp bí mật', text: 'Nở ra con gì? Không ai biết trước, kể cả bạn' },
  { icon: <span className="text-4xl" aria-hidden="true">🔮</span>, title: 'Bói Tarot nhận lộc', text: 'Vào TTM 3 ngày liền, bốc 1 lá xem vận may' },
];

const PEEKERS: Array<{ species: 'snake' | 'pig' | 'cat' | 'dog'; variant: string }> = [
  { species: 'snake', variant: 'homang' },
  { species: 'pig', variant: 'hong' },
  { species: 'cat', variant: 'cam' },
  { species: 'dog', variant: 'corgi' },
];

function Hero() {
  const [imgOk, setImgOk] = React.useState(true);
  return (
    <div className="relative mx-auto aspect-[640/499] w-[240px] sm:w-[360px]">
      <span className="gp-intro-rays absolute -inset-6 rounded-full" aria-hidden="true" />
      <span className="gp-intro-halo absolute inset-[10%] rounded-full" aria-hidden="true" />
      {['top-2 left-8', 'top-8 right-6', 'bottom-16 left-0', 'bottom-6 right-12', 'top-1/2 -right-3'].map((pos, i) => (
        <span key={pos} aria-hidden="true" className={`gp-intro-spark absolute ${pos} text-2xl`} style={{ animationDelay: `${i * 0.35}s` }}>✦</span>
      ))}
      <span className="gp-intro-float absolute inset-0 block">
        {imgOk
          // eslint-disable-next-line @next/next/no-img-element -- static artwork in /public, falls back to SVG on error
          ? <img src={HERO_IMAGE} width={640} height={499} alt="Rồng Huyền thoại ba đầu, level 5" className="gp-intro-hero size-full object-contain" onError={() => setImgOk(false)} />
          : <PetArt species="dragon" variant="thanhlong" level={5} className="size-full drop-shadow-2xl" label="Rồng Huyền thoại, level 5" />}
      </span>
      <span className="gp-intro-badge gp-head absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full px-3 py-0.5 text-sm font-extrabold whitespace-nowrap shadow">
        👑 Lv5 · Huyền thoại
      </span>
    </div>
  );
}

/**
 * Launch popup of Góc Pet (REQ-20261202-12): from `introPopupFromMs` (10:43 02/12/2026, server clock), shown ONCE per player on any
 * page after sign-in. Either button closes it for good (saved on the server, so it does not come back on
 * another device). Animations stop with prefers-reduced-motion.
 */
export function GameIntroPopup() {
  const game = useGame();
  const router = useRouter();
  const [closed, setClosed] = React.useState(false);
  const cta = React.useRef<HTMLButtonElement>(null);
  const open = !closed && game?.enabled === true && game.state?.showIntro === true;

  React.useEffect(() => { if (open) cta.current?.focus(); }, [open]);
  if (!open || !game) return null;

  const close = (go: boolean) => {
    setClosed(true);
    void game.act({ action: 'dismissIntro' });
    if (go) router.push('/goc-pet');
  };

  return (
    // `m-auto` on the card (not items-center here) keeps the top reachable when the card is taller than the screen.
    <div className="fixed inset-0 z-[85] flex overflow-y-auto bg-[var(--gp-dark)]/75 p-3 backdrop-blur-sm">
      <div className="gp-confetti pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        {Array.from({ length: 28 }, (_, i) => (
          <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 7) * 0.4}s`, animationDuration: `${2.4 + (i % 5) * 0.5}s` }} />
        ))}
      </div>
      <div role="dialog" aria-modal="true" aria-labelledby="gp-intro-title" aria-describedby="gp-intro-desc"
        onKeyDown={(e) => { if (e.key === 'Escape') close(false); }}
        className="gp-page gp-intro-card gp-pop relative m-auto w-full min-w-0 max-w-2xl rounded-[32px] px-4 pt-3 pb-5 text-center text-[var(--gp-ink)] shadow-2xl sm:px-10">
        <button type="button" onClick={() => close(false)} aria-label="Đóng" className="absolute top-3 right-3 z-10 rounded-full bg-white/80 p-2 hover:bg-white">
          <X className="size-4" weight="bold" aria-hidden="true" />
        </button>
        <Hero />
        <span className="gp-intro-ribbon gp-head relative mt-3 inline-block rounded-full px-4 py-1 text-sm font-extrabold tracking-wide text-white uppercase shadow">✨ Mới trên TTM ✨</span>
        <h2 id="gp-intro-title" className="gp-head gp-intro-gold mt-2 text-3xl leading-tight font-extrabold sm:text-5xl">Góc Pet đã mở cửa!</h2>
        <p id="gp-intro-desc" className="mx-auto mt-2 max-w-lg text-sm sm:text-lg">
          Dùng TTM như mọi ngày, ấp trứng nở ra <b>1 trong 12 con giáp</b> và nuôi bé lớn lên.
          Ai sẽ là người đầu tiên trong phòng có <b>Rồng Huyền thoại</b> như thế này? 🐉
        </p>
        <ul className="mt-4 grid gap-2 sm:grid-cols-3">
          {FEATURES.map((f) => (
            <li key={f.title} className="gp-hop flex items-center gap-3 rounded-2xl border-2 border-white/70 bg-white/85 p-3 text-left sm:flex-col sm:text-center">
              <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-[var(--gp-soft)]">{f.icon}</span>
              <span>
                <span className="gp-head block text-base leading-tight font-bold">{f.title}</span>
                <span className="block text-sm text-[var(--gp-muted)]">{f.text}</span>
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-3 hidden items-end justify-center gap-1 sm:flex" aria-hidden="true">
          {PEEKERS.map((p, i) => (
            <span key={p.species} className="gp-intro-peek block size-14 sm:size-16" style={{ animationDelay: `${i * 0.25}s` }}>
              <PetArt species={p.species} variant={p.variant} level={2} className="size-full" label="" />
            </span>
          ))}
        </div>
        <div className="mt-3 flex flex-col-reverse items-center justify-center gap-2 sm:flex-row sm:gap-3">
          <button type="button" onClick={() => close(false)} className="rounded-2xl px-5 py-3 text-base font-bold text-[var(--gp-muted)] hover:bg-white/70">Để sau</button>
          <button ref={cta} type="button" onClick={() => close(true)}
            className="gp-head gp-intro-cta rounded-2xl px-8 py-3 text-xl font-extrabold text-white shadow-lg">
            Vào Góc Pet ấp trứng ngay 🥚
          </button>
        </div>
        <p className="mt-3 text-xs text-[var(--gp-muted)]">Chỉ đếm số phút dùng TTM, không ghi nội dung bạn làm · Thông báo này chỉ hiện một lần</p>
      </div>
    </div>
  );
}
