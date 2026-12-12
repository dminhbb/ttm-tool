'use client';

import * as React from 'react';
import { DEFAULT_CONFIG as C } from '@/modules/game/domain/config';
import { eggBlockReason } from '@/modules/game/domain/engine';
import type { GameStateResponse } from '@/modules/game/contract';
import { useGame } from '../GameProvider';
import { EggArt } from '../PetArt';
import { gpBtn, gpCard } from './styles';

/** Lồng ấp: egg with one crack per valid day, start / restart, rotten-egg collection. Odds stay secret (v0.3). */
export function Incubator({ s }: { s: GameStateResponse }) {
  const game = useGame();
  const [err, setErr] = React.useState<string | null>(null);
  const egg = s.egg;
  // EG-06 (REQ-20261203-10): collection < 5 and no pet being raised (frozen or Lv5 only).
  const blocked = eggBlockReason({ pets: s.pets, egg: null }, C);
  const full = blocked !== null;
  const run = async (action: 'startEgg' | 'restartEgg') => setErr((await game?.act({ action })) ?? null);

  return (
    <section className={gpCard} aria-labelledby="gp-incubator">
      <h2 id="gp-incubator" className="gp-head text-2xl font-bold">Lồng ấp</h2>
      <div className="mt-2 flex flex-col items-center gap-4 sm:flex-row sm:items-start">
        <div className="size-40 shrink-0 rounded-3xl bg-[var(--gp-soft)]">
          {egg
            ? <EggArt cracks={egg.status === 'spoiled' ? 0 : egg.validDays} spoiled={egg.status === 'spoiled'} hatchDays={C.hatchDays} className={`size-full ${egg.status === 'incubating' && s.isWorkday ? 'gp-wobble' : ''}`} />
            : <EggArt cracks={0} className="size-full opacity-30 grayscale" label="Lồng ấp đang trống" />}
        </div>
        <div className="flex-1 space-y-2 text-center sm:text-left">
          {!egg && (
            <>
              <p className="font-semibold">Chưa có trứng. Ấp một quả nhé! Cần {C.hatchDays} ngày làm việc liên tiếp, mỗi ngày dùng TTM đủ {C.validMinutes} phút.</p>
              <button type="button" className={gpBtn} disabled={full} onClick={() => run('startEgg')}>🥚 Bắt đầu ấp</button>
              {blocked && <p className="text-sm text-[var(--gp-muted)]">{blocked}</p>}
            </>
          )}
          {egg?.status === 'incubating' && (
            <>
              <p className="gp-head text-xl font-bold">Ngày {egg.validDays}/{C.hatchDays}</p>
              <div className="flex justify-center gap-1.5 sm:justify-start" aria-hidden="true">
                {Array.from({ length: C.hatchDays }, (_, i) => <span key={i} className={`size-4 rounded-full border-2 ${i < egg.validDays ? 'border-[var(--gp-accent)] bg-[var(--gp-accent)]' : 'border-[var(--gp-line)] bg-white'}`} />)}
              </div>
              <p className="text-sm text-[var(--gp-muted)]">
                {!s.isWorkday ? 'Hôm nay nghỉ, trứng đang ngủ 💤 và không bị ung.'
                  : egg.lastCreditedDate === s.today ? 'Hôm nay đã tính rồi ✅. Mai nhớ quay lại nhé.'
                    : `Dùng TTM đủ ${C.validMinutes} phút hôm nay để trứng nứt thêm. Lỡ 1 ngày làm việc là trứng thối.`}
              </p>
            </>
          )}
          {egg?.status === 'spoiled' && (
            <>
              <p className="gp-head text-xl font-bold">Ối, trứng thối rồi 🥚💨</p>
              <button type="button" className={gpBtn} disabled={full} onClick={() => run('restartEgg')}>🥚 Ấp quả mới</button>
              {blocked && <p className="text-sm text-[var(--gp-muted)]">{blocked}</p>}
            </>
          )}
          {err && <p className="text-sm font-semibold text-status-danger" role="alert">{err}</p>}
          <p className="text-sm">Bộ sưu tập trứng thối: <b>{s.rottenEggs} quả</b> {s.rottenEggs > 0 ? '🥚💨'.repeat(Math.min(s.rottenEggs, 5)) : '(chưa có, giỏi quá!)'}</p>
        </div>
      </div>
      <p className="mt-3 rounded-2xl bg-[var(--gp-soft)] px-3 py-2 text-sm">🎁 <b>Nở ra con gì? Bí mật!</b> Một trong 12 con giáp, mỗi con có nhiều loại, có loại cực hiếm. Nghe đồn rắn rất hay ghé thăm 🐍</p>
    </section>
  );
}
