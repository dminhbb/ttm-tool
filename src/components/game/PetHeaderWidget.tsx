'use client';

import Link from 'next/link';
import { Lock } from '@phosphor-icons/react';
import { DEFAULT_CONFIG } from '@/modules/game/domain/config';
import { levelFor } from '@/modules/game/domain/engine';
import { cn } from '@/lib/utils';
import { useGame } from './GameProvider';
import { EggArt, PetArt } from './PetArt';
import { Tooltip } from '@/components/ui/Tooltip';

const R = 21;
const CIRC = 2 * Math.PI * R;
const C = DEFAULT_CONFIG;

/** BRD 5.1: always visible in the TTM header, explains the daily rule by itself. Links to Góc Pet. */
export function PetHeaderWidget({ className }: { className?: string }) {
  const game = useGame();
  const s = game?.state;
  if (!game || game.enabled !== true || !s) return null;
  const done = s.validToday;
  const progress = s.isWorkday ? Math.min(1, s.minutesToday / C.validMinutes) : 0;
  const pets = s.pets.filter((p) => p.status === 'healthy' || p.status === 'hungry').sort((a, b) => b.seq - a.seq);
  const pet = pets.find((p) => p.id === s.equippedPetId) ?? pets[0];
  const hungry = s.pets.some((p) => p.status === 'hungry');
  const away = s.pets.some((p) => p.status === 'away');
  const status = !s.isWorkday ? 'Hôm nay nghỉ, trứng và pet đang ngủ 💤'
    : done ? 'Hôm nay xong rồi 🎉' : `Hôm nay đã dùng ${s.minutesToday}/${C.validMinutes} phút`;
  const egg = s.egg;

  const tip = (
    <span className="block max-w-64 space-y-1 text-left">
      <span className="block font-bold">{status}</span>
      <span className="block">🥚 {egg ? (egg.status === 'spoiled' ? 'Trứng thối rồi, ấp quả mới nhé' : `Đang ấp ngày ${egg.validDays}/${C.hatchDays}`) : 'Chưa ấp trứng'}</span>
      <span className="block">🐾 {s.pets.length}/{C.maxPets} pet{hungry ? ' · có bé đang đói 😢' : ''}{away ? ' · có bé bỏ nhà 📝' : ''}</span>
      <span className="block">🔮 {s.tarot.ticket ? 'Có lượt bói Tarot!' : `Chuỗi vào TTM ${s.tarot.streak}/${s.tarot.streakDays} ngày`}</span>
      <span className="flex items-start gap-1 opacity-80"><Lock className="mt-0.5 size-3 shrink-0" aria-hidden="true" />Chỉ đếm số phút, không ghi nội dung bạn làm.</span>
    </span>
  );

  return (
    <Tooltip multiline side="bottom" align="end" content={tip} className={cn('inline-flex w-auto', className)}>
      <Link
        href="/goc-pet"
        aria-label={`Mở Góc Pet. ${status}`}
        className="flex items-center gap-2 rounded-full border border-fb-border bg-fb-surface-muted py-1 pr-3 pl-1 hover:bg-fb-control"
      >
        <span className="relative block size-11 shrink-0">
          <svg viewBox="0 0 50 50" className="absolute inset-0 size-11 -rotate-90" aria-hidden="true">
            <circle cx="25" cy="25" r={R} fill="none" className="gp-ring-track" strokeWidth="4" />
            <circle cx="25" cy="25" r={R} fill="none" className={done ? 'gp-ring-done' : 'gp-ring-progress'} strokeWidth="4" strokeLinecap="round"
              strokeDasharray={CIRC} strokeDashoffset={CIRC * (1 - progress)} style={{ transition: 'stroke-dashoffset .6s' }} />
          </svg>
          <span className="absolute inset-[7px] flex items-center justify-center overflow-hidden rounded-full bg-white">
            {egg ? <EggArt cracks={egg.status === 'spoiled' ? 0 : egg.validDays} spoiled={egg.status === 'spoiled'} className={cn('size-7', egg.status === 'incubating' && s.isWorkday && 'gp-wobble')} label="" />
              : pet ? <PetArt species={pet.species} variant={pet.variant} level={levelFor(pet.meals, C)} mood={pet.status === 'hungry' ? 'hungry' : 'happy'} crop className="size-full" label="" />
                : <EggArt cracks={0} className="size-7 opacity-40 grayscale" label="" />}
          </span>
          {(hungry || away) && <span className="absolute -top-1 -left-1 text-sm" aria-hidden="true">{away ? '📝' : '😢'}</span>}
        </span>
        <span className="hidden flex-col leading-tight sm:flex">
          <span className="text-[13px] font-extrabold text-fb-text-primary">{!s.isWorkday ? 'Hôm nay nghỉ 💤' : done ? 'Xong rồi 🎉' : `${s.minutesToday}/${C.validMinutes} phút`}</span>
          {egg?.status === 'incubating' && (
            <span className="mt-0.5 flex gap-0.5" aria-hidden="true">
              {Array.from({ length: C.hatchDays }, (_, i) => <span key={i} className={cn('size-1.5 rounded-full', i < egg.validDays ? 'bg-fb-primary' : 'bg-fb-border')} />)}
            </span>
          )}
          {!egg && !s.tarot.ticket && <span className="text-xs text-fb-text-secondary">Góc Pet · 🔥 {s.tarot.streak}/{s.tarot.streakDays}</span>}
          {s.tarot.ticket && <span className="text-xs font-bold text-[var(--gp-accent-dark)]">🔮 Có lượt bói!</span>}
        </span>
        {s.unreadFeed > 0 && <span className="rounded-full bg-status-danger px-1.5 text-xs font-bold text-white" aria-label={`${s.unreadFeed} tin mới`}>{s.unreadFeed > 9 ? '9+' : s.unreadFeed}</span>}
      </Link>
    </Tooltip>
  );
}
