'use client';

import * as React from 'react';
import { createRng } from '@/modules/game/domain/rng';
import { SPECIES, displayName } from '@/modules/game/domain/species';
import type { Species, ZooResident } from '@/modules/game/contract';
import { gameApi } from '../game-api';
import { PetArt } from '../PetArt';
import { gpCard } from './styles';

const LAWN_MAX = 60;

/** Tab "Sở thú" (BRD 5.2, đợt 2): pets at home of the whole department on one lawn, plus a species count. */
export function ZooTab() {
  const [residents, setResidents] = React.useState<ZooResident[] | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  React.useEffect(() => {
    let live = true;
    void gameApi.zoo().then((r) => {
      if (!live) return;
      if (r.ok) setResidents(r.data.residents);
      else setErr(r.error);
    });
    return () => { live = false; };
  }, []);

  if (err) return <p className={`${gpCard} text-status-danger`} role="alert">{err}</p>;
  if (!residents) return <p className={gpCard}>Đang gọi các bé ra bãi cỏ…</p>;

  const counts = new Map<Species, number>();
  for (const r of residents) counts.set(r.species, (counts.get(r.species) ?? 0) + 1);
  const snakes = counts.get('snake') ?? 0;
  const dragons = counts.get('dragon') ?? 0;
  const missing = SPECIES.filter((s) => !counts.has(s.id));
  // Own pets first so they are always on the lawn, then the rest.
  const lawn = [...residents.filter((r) => r.mine), ...residents.filter((r) => !r.mine)].slice(0, LAWN_MAX);

  return (
    <div className="space-y-4">
      <section className={gpCard} aria-labelledby="gp-zoo-stats">
        <h2 id="gp-zoo-stats" className="gp-head text-2xl font-bold">Sở thú của phòng</h2>
        <p className="mt-1 text-lg font-semibold">Phòng đang có <b>{residents.length}</b> bé ở nhà: <b>{snakes}</b> rắn 🐍, <b>{dragons}</b> rồng 🐲.</p>
        {dragons === 0
          ? <p className="mt-1 rounded-2xl bg-status-warning-soft px-3 py-2 font-semibold text-status-warning">🎯 Mục tiêu chung: phòng chưa có rồng nào! Ai sẽ là người đầu tiên?</p>
          : <p className="mt-1 rounded-2xl bg-status-success-soft px-3 py-2 font-semibold text-status-success">🎉 Phòng đã có rồng! Ai ấp được con giáp còn thiếu tiếp theo?</p>}
        <ul className="mt-3 flex flex-wrap gap-2">
          {SPECIES.map((s) => (
            <li key={s.id} className={`rounded-full px-3 py-1 text-sm font-bold ${counts.has(s.id) ? 'bg-[var(--gp-soft)]' : 'bg-white text-[var(--gp-muted)] opacity-60'}`}>
              {s.emoji} {s.name}: {counts.get(s.id) ?? 0}
            </li>
          ))}
        </ul>
        {missing.length > 0 && <p className="mt-2 text-xs text-[var(--gp-muted)]">Còn thiếu: {missing.map((s) => s.name).join(', ')}.</p>}
      </section>

      <section aria-label="Bãi cỏ" className="gp-lawn relative h-[460px] overflow-hidden rounded-3xl border-[3px]">
        <span className="absolute top-3 left-6 text-4xl" aria-hidden="true">☁️</span>
        <span className="absolute top-6 right-10 text-3xl" aria-hidden="true">☀️</span>
        {['18%', '62%', '84%'].map((left, i) => <span key={left} className="absolute text-3xl" style={{ left, top: `${30 + i * 20}%` }} aria-hidden="true">🌳</span>)}
        <ul>
          {lawn.map((r, i) => {
            const rng = createRng(`zoo|${r.petId}`);
            const top = 26 + (i % 4) * 17 + rng() * 5;
            const left = 4 + rng() * 62;
            const walk = 60 + Math.floor(rng() * 160);
            const duration = 4 + rng() * 6;
            return (
              <li key={r.petId} className="gp-walker group absolute"
                style={{ top: `${top}%`, left: `${left}%`, animationDuration: `${duration}s`, animationDelay: `-${rng() * duration}s`, ['--gp-walk' as string]: `${walk}px` }}>
                <button type="button" className="gp-bob relative block size-16 rounded-full" aria-label={`${r.name} (${displayName(r.species, r.variant)}), chủ: ${r.ownerName}`}>
                  <PetArt species={r.species} variant={r.variant} level={r.level} mood={r.mood} className="size-full" label="" />
                  {r.mine && <span className="absolute -top-2 left-1/2 -translate-x-1/2 text-xs" aria-hidden="true">⭐</span>}
                </button>
                <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 rounded-lg bg-white px-2 py-1 text-xs font-bold whitespace-nowrap shadow group-focus-within:block group-hover:block">
                  {r.name} · {r.ownerName}
                </span>
              </li>
            );
          })}
        </ul>
        {residents.length === 0 && <p className="gp-head absolute inset-0 flex items-center justify-center text-xl font-bold">Bãi cỏ còn trống, ấp trứng đi nào!</p>}
        {residents.length > LAWN_MAX && <p className="absolute right-3 bottom-2 rounded-full bg-white px-3 py-1 text-xs font-bold">+{residents.length - LAWN_MAX} bé đang ngủ trong chuồng</p>}
      </section>
    </div>
  );
}
