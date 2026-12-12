'use client';

import * as React from 'react';
import { Crown, ForkKnife, Snowflake, UserCircle } from '@phosphor-icons/react';
import { DEFAULT_CONFIG as C, daysToNextLevel, maxLevel } from '@/modules/game/domain/config';
import { daysBetween, formatDateVi } from '@/modules/game/domain/dates';
import { RARITY_LABEL, displayName, levelName, rarityOf } from '@/modules/game/domain/species';
import type { GameStateResponse, Pet } from '@/modules/game/contract';
import { useGame } from '../GameProvider';
import { PetArt } from '../PetArt';
import { PetName } from './PetName';
import { gpBtn, gpBtnSoft, gpCard } from './styles';

const MAX = maxLevel(C);

/** Pet at home (healthy / hungry, or Lv5). Level-ups come from consecutive fed days (REQ-20261203-10). */
export function HomePetCard({ pet, s }: { pet: Pet; s: GameStateResponse }) {
  const game = useGame();
  const [err, setErr] = React.useState<string | null>(null);
  const level = pet.level;
  const atMax = level >= MAX;
  const need = daysToNextLevel(level, C);
  const pct = need === null ? 100 : Math.round((pet.streakDays / need) * 100);
  const hungry = pet.status === 'hungry';
  const equipped = !s.useOriginalAvatar && s.equippedPetId === pet.id;
  const fedToday = pet.lastFedDate === s.today;
  const hasMeat = !atMax && s.buffs.some((b) => b.type === 'meat');
  const canFreeze = !atMax && !hungry && level >= C.freezeMinLevel;
  const feedReason = fedToday ? null : !s.isWorkday ? 'Hôm nay nghỉ, bé đang ngủ' : pet.foodDate !== s.today ? `Cần dùng TTM đủ ${C.validMinutes} phút hôm nay` : null;
  const run = async (a: Parameters<NonNullable<typeof game>['act']>[0]) => setErr((await game?.act(a)) ?? null);
  const freeze = () => {
    if (window.confirm(`Đóng băng bé ${pet.name}? Bé sẽ không cần ăn, không lên level, không đi dạo cho đến khi bạn rã băng. Bạn sẽ ấp được trứng mới.`)) {
      void run({ action: 'freeze', petId: pet.id });
    }
  };

  return (
    <article className={`gp-hop ${gpCard} flex flex-col gap-2 text-center ${hungry ? 'border-status-danger bg-status-danger-soft' : atMax ? 'border-[var(--gp-gold)]' : ''}`} aria-label={pet.name}>
      <div className={`relative mx-auto size-36 rounded-2xl bg-[var(--gp-soft)] ${game?.evolving.includes(pet.id) ? 'gp-evolve' : ''}`}>
        <PetArt species={pet.species} variant={pet.variant} level={level} mood={hungry ? 'hungry' : 'happy'} noelItems={pet.noelItems} className="size-full" />
        {equipped && <span className="absolute top-1 left-1 flex items-center gap-0.5 rounded-full bg-white px-1.5 py-0.5 text-xs font-bold shadow"><UserCircle className="size-3" aria-hidden="true" />Avatar</span>}
        {atMax && <Crown className="absolute top-1 right-1 size-5 text-[var(--gp-gold)]" weight="fill" aria-label="Huyền thoại" />}
      </div>
      <PetName pet={pet} />
      <p className="text-xs font-semibold text-[var(--gp-muted)]">{displayName(pet.species, pet.variant)} · {RARITY_LABEL[rarityOf(pet.species)]}</p>
      <p className="font-bold">Lv{level} {levelName(level)}</p>
      <div>
        <div className="h-2.5 overflow-hidden rounded-full bg-[var(--gp-soft)]" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Tiến độ lên level">
          <div className="h-full rounded-full bg-[var(--gp-accent)] transition-all" style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-0.5 text-xs text-[var(--gp-muted)]">{need === null ? 'Đã max level ✨ Bé không cần ăn nữa.' : `Cho ăn ${pet.streakDays}/${need} ngày liên tiếp để lên Lv${level + 1}`}</p>
      </div>
      {hungry && <p className="rounded-xl bg-status-danger-soft px-2 py-1 text-sm font-semibold text-status-danger">😢 Bé đang đói, chuỗi ngày đã về 0! Dùng TTM đủ {C.validMinutes} phút hôm nay nhé.</p>}
      {pet.hasRunAway && !atMax && <p className="rounded-xl bg-status-warning-soft px-2 py-1 text-xs font-bold text-status-warning">⚠️ Bé từng bỏ nhà. Lần sau bị bỏ đói 2 ngày là tèo.</p>}
      {canFreeze && <p className="rounded-xl bg-[var(--gp-soft)] px-2 py-1 text-xs">🧊 Bé đủ Lv{C.freezeMinLevel}: đóng băng để ấp trứng mới, hoặc nuôi tiếp lên Lv{MAX}.</p>}
      <div className="mt-auto flex flex-wrap justify-center gap-1.5">
        {!atMax && (
          <button type="button" className={gpBtn} disabled={fedToday || feedReason !== null} onClick={() => run({ action: 'feed', petId: pet.id })}>
            <ForkKnife className="mr-1 inline size-3.5" weight="bold" aria-hidden="true" />{fedToday ? 'Đã ăn ✓' : 'Cho ăn'}
          </button>
        )}
        {hasMeat && <button type="button" className={gpBtnSoft} title="Lộc ăn từ Tarot: +1 ngày vào chuỗi lên level, hết đói ngay" onClick={() => run({ action: 'useMeat', petId: pet.id })}>Dùng 🍖</button>}
        {canFreeze && <button type="button" className={gpBtnSoft} onClick={freeze}><Snowflake className="mr-1 inline size-3.5" weight="bold" aria-hidden="true" />Đóng băng</button>}
        {!equipped && <button type="button" className={gpBtnSoft} onClick={() => run({ action: 'equip', petId: pet.id })}>Làm avatar</button>}
      </div>
      {!atMax && feedReason && <p className="text-xs text-[var(--gp-muted)]">{feedReason} (quên cũng không sao, cuối ngày bé tự ăn)</p>}
      {err && <p className="text-xs font-semibold text-status-danger" role="alert">{err}</p>}
    </article>
  );
}

/** PT-20..PT-23: a frozen pet keeps its level and streak, can be the avatar, and does not walk. */
export function FrozenPetCard({ pet, s }: { pet: Pet; s: GameStateResponse }) {
  const game = useGame();
  const [err, setErr] = React.useState<string | null>(null);
  const need = daysToNextLevel(pet.level, C);
  const equipped = !s.useOriginalAvatar && s.equippedPetId === pet.id;
  const run = async (a: Parameters<NonNullable<typeof game>['act']>[0]) => setErr((await game?.act(a)) ?? null);
  return (
    <article className={`${gpCard} flex flex-col gap-2 text-center`} aria-label={`${pet.name} đang đóng băng`}>
      <div className="relative mx-auto size-36 rounded-2xl bg-[var(--gp-soft)]">
        <PetArt species={pet.species} variant={pet.variant} level={pet.level} noelItems={pet.noelItems} className="size-full opacity-80 saturate-50" />
        <span className="absolute inset-0 rounded-2xl border-4 border-white/70" aria-hidden="true" />
        <Snowflake className="absolute top-1 right-1 size-5 text-fb-primary" weight="bold" aria-label="Đang đóng băng" />
        {equipped && <span className="absolute top-1 left-1 flex items-center gap-0.5 rounded-full bg-white px-1.5 py-0.5 text-xs font-bold shadow"><UserCircle className="size-3" aria-hidden="true" />Avatar</span>}
      </div>
      <PetName pet={pet} />
      <p className="text-xs font-semibold text-[var(--gp-muted)]">{displayName(pet.species, pet.variant)} · {RARITY_LABEL[rarityOf(pet.species)]}</p>
      <p className="font-bold">Lv{pet.level} {levelName(pet.level)} · 🧊 Đóng băng</p>
      <p className="text-xs text-[var(--gp-muted)]">Bé đang ngủ đông: không cần ăn, không đói, không đi dạo.{need !== null ? ` Giữ nguyên tiến độ ${pet.streakDays}/${need} ngày.` : ''}</p>
      <div className="mt-auto flex flex-wrap justify-center gap-1.5">
        <button type="button" className={gpBtnSoft} onClick={() => run({ action: 'unfreeze', petId: pet.id })}>☀️ Rã băng</button>
        {!equipped && <button type="button" className={gpBtnSoft} onClick={() => run({ action: 'equip', petId: pet.id })}>Làm avatar</button>}
      </div>
      <p className="text-xs text-[var(--gp-muted)]">Rã băng được khi bạn không nuôi bé nào khác và không ấp trứng.</p>
      {err && <p className="text-xs font-semibold text-status-danger" role="alert">{err}</p>}
    </article>
  );
}

export function AwayPetCard({ pet, s }: { pet: Pet; s: GameStateResponse }) {
  const left = pet.away ? C.recallWindowWorkdays - pet.away.workdaysElapsed : 0;
  const got = pet.away?.validDays ?? 0;
  return (
    <article className={`${gpCard} flex flex-col items-center gap-2 border-dashed text-center`} aria-label={`${pet.name} đang bỏ nhà đi`}>
      <div className="flex size-36 items-center justify-center rounded-2xl bg-[var(--gp-away)]">
        <div className="rotate-[-4deg] rounded-md border border-status-warning bg-[var(--gp-paper)] px-3 py-4 shadow-md">
          <p className="gp-head text-lg leading-tight font-bold">Đi tìm chủ<br />chăm hơn 🎒</p>
          <p className="mt-1 text-xs text-[var(--gp-muted)]">— {pet.name}</p>
        </div>
      </div>
      <h3 className="gp-head text-xl font-bold">{pet.name} bỏ nhà đi rồi!</h3>
      <p className="text-sm">Còn <b>{left} ngày làm việc</b> · đã đủ {C.validMinutes} phút <b>{got}/{C.recallValidDays} ngày</b></p>
      <div className="flex gap-1" aria-hidden="true">
        {Array.from({ length: C.recallValidDays }, (_, i) => <span key={i} className={`h-3 w-8 rounded-full ${i < got ? 'bg-status-success' : 'bg-[var(--gp-line)]'}`} />)}
      </div>
      <p className="text-xs text-[var(--gp-muted)]">
        Dùng TTM đủ {C.validMinutes} phút {C.recallValidDays} ngày (không cần liên tiếp) trong {C.recallWindowWorkdays} ngày làm việc để gọi bé về. Quá hạn là bé tèo.
        {pet.away?.lastCreditedDate === s.today ? ' Hôm nay đã tính ✅.' : ''} Bé vẫn chiếm 1 chỗ trong bộ sưu tập.
      </p>
    </article>
  );
}

export function EmptySlot() {
  return (
    <div className={`${gpCard} flex min-h-64 flex-col items-center justify-center gap-1 border-dashed text-center text-[var(--gp-muted)]`}>
      <span className="text-4xl" aria-hidden="true">🐾</span>
      <p className="font-semibold">Chỗ trống</p>
      <p className="text-xs">Ấp trứng để có thêm bạn mới</p>
    </div>
  );
}

export function Memorial({ list }: { list: Pet[] }) {
  if (list.length === 0) return null;
  return (
    <section className={gpCard} aria-labelledby="gp-memorial">
      <h2 id="gp-memorial" className="gp-head text-xl font-bold">Kỷ niệm 🌈</h2>
      <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((pet) => (
          <li key={pet.id} className="flex items-center gap-3 rounded-2xl bg-[var(--gp-soft)] p-2">
            <span className="size-14 shrink-0 opacity-60 grayscale"><PetArt species={pet.species} variant={pet.variant} level={pet.level} className="size-full" /></span>
            <span className="text-sm">
              <b>{pet.name}</b> · {displayName(pet.species, pet.variant)}
              <span className="block text-xs text-[var(--gp-muted)]">Level cao nhất {pet.level} · nuôi {pet.workdaysOwned} ngày làm việc</span>
              <span className="block text-xs text-[var(--gp-muted)]">Lên thiên đường pet {pet.diedOn ? `${formatDateVi(pet.diedOn)} (sau ${daysBetween(pet.hatchedOn, pet.diedOn)} ngày)` : ''}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
