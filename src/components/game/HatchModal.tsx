'use client';

import * as React from 'react';
import { X } from '@phosphor-icons/react';
import { RARITY_LABEL, SPECIES, displayName, rarityOf, trollLine, variantInfo } from '@/modules/game/domain/species';
import type { PetView } from '@/modules/game/contract';
import { useGame } from './GameProvider';
import { EggArt, PetArt } from './PetArt';

type Phase = 'shake' | 'spin' | 'tease' | 'reveal';
const DRAGON = SPECIES.findIndex((s) => s.id === 'dragon');

/** Delays (ms) of a wheel that slows down and stops on `target` after two laps. */
function spinPlan(target: number): number[] {
  const n = SPECIES.length;
  const steps = 2 * n + target;
  return Array.from({ length: steps }, (_, i) => 55 + Math.round(320 * (i / steps) ** 3));
}

function useHatchShow(pet: PetView) {
  const isSnake = pet.species === 'snake';
  const target = SPECIES.findIndex((s) => s.id === pet.species);
  // Only ever rendered on the client (after a hatch event), so window is available here.
  const [reduced] = React.useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [phase, setPhase] = React.useState<Phase>(reduced ? 'reveal' : 'shake');
  const [highlight, setHighlight] = React.useState(reduced ? target : 0);
  React.useEffect(() => {
    if (reduced) return undefined;
    const timers: number[] = [];
    const at = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));
    let t = 1300;
    at(t, () => setPhase('spin'));
    let idx = 0;
    for (const d of spinPlan(isSnake ? DRAGON : target)) {
      t += d;
      idx = (idx + 1) % SPECIES.length;
      const i = idx;
      at(t, () => setHighlight(i));
    }
    if (isSnake) { // BRD 5.3: stops on the dragon, blinks, then slides to the snake.
      at(t + 200, () => setPhase('tease'));
      t += 1600;
      at(t, () => setHighlight(target));
    }
    at(t + 700, () => setPhase('reveal'));
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [isSnake, target, reduced]);
  return { phase, highlight };
}

function Show({ pet, onClose }: { pet: PetView; onClose: () => void }) {
  const game = useGame();
  const { phase, highlight } = useHatchShow(pet);
  const [name, setName] = React.useState(pet.name);
  const [msg, setMsg] = React.useState<{ text: string; error: boolean } | null>(null);
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => { ref.current?.focus(); }, []);
  const kind = displayName(pet.species, pet.variant);
  const troll = trollLine(pet.species, pet.variant);
  const note = troll ?? variantInfo(pet.species, pet.variant)?.note ?? null;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = (await game?.act({ action: 'rename', petId: pet.id, name })) ?? null;
    setMsg(err ? { text: err, error: true } : { text: 'Đã đặt tên!', error: false });
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-[var(--gp-dark)]/70 p-3">
      {pet.species === 'dragon' && phase === 'reveal' && (
        <div className="gp-confetti pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
          {Array.from({ length: 36 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 9) * 0.25}s` }} />)}
        </div>
      )}
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Trứng nở" onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}
        className="gp-page relative max-h-[95vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-[var(--gp-bg)] p-5 text-[var(--gp-ink)] shadow-2xl outline-none">
        <button type="button" onClick={onClose} className="absolute top-3 right-3 rounded-full p-1.5 hover:bg-white" aria-label="Đóng"><X className="size-4" weight="bold" aria-hidden="true" /></button>
        {phase === 'shake' && (
          <div className="flex flex-col items-center py-10">
            <EggArt cracks={5} className="gp-shake size-44" label="Trứng đang nứt" />
            <p className="gp-head mt-4 text-2xl font-bold">Trứng đang nứt…</p>
          </div>
        )}
        {(phase === 'spin' || phase === 'tease') && (
          <div>
            <p className="gp-head mb-3 text-center text-2xl font-bold" aria-live="polite">{phase === 'tease' ? 'Ơ… là RỒNG à?! 😱' : 'Đang quay 12 con giáp…'}</p>
            <ul className="grid grid-cols-4 gap-2" aria-hidden="true">
              {SPECIES.map((s, i) => (
                <li key={s.id} className={`flex flex-col items-center rounded-2xl border-[3px] bg-white py-2 transition-transform ${i === highlight ? 'scale-110 border-[var(--gp-accent)] shadow-lg' : 'border-[var(--gp-line)]'} ${i === highlight && phase === 'tease' ? 'gp-blink' : ''}`}>
                  <span className="text-3xl">{s.emoji}</span>
                  <span className="text-xs font-bold">{s.zodiac} · {s.name}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {phase === 'reveal' && (
          <div className="flex flex-col items-center text-center">
            {pet.species === 'dragon' && <p className="gp-head mb-2 rounded-full gp-dragon-banner px-5 py-1 text-3xl font-extrabold text-status-warning shadow">🐉 RỒNG! 🐉</p>}
            {pet.species === 'snake' && <p className="gp-head text-lg font-bold text-[var(--gp-muted)]">Hụt rồng rồi… nhưng là</p>}
            <div className="gp-pop mt-1 size-52 rounded-3xl bg-white"><PetArt species={pet.species} variant={pet.variant} level={1} className="size-full" /></div>
            <h2 className="gp-head mt-3 text-3xl font-extrabold">{kind}!</h2>
            <p className="text-sm font-bold text-[var(--gp-muted)]">{RARITY_LABEL[rarityOf(pet.species)]}</p>
            {note && <p className={`mt-2 max-w-md ${troll ? 'text-base italic' : 'text-sm text-[var(--gp-muted)]'}`}>“{note}”</p>}
            <p className="mt-3 rounded-2xl bg-white px-3 py-1.5 text-sm font-semibold">✨ Bé đã thành avatar của bạn. Cả phòng sẽ thấy tin này trên Bảng tin Góc Pet.</p>
            <form onSubmit={save} className="mt-4 flex w-full max-w-sm gap-2">
              <label htmlFor="gp-hatch-name" className="sr-only">Đặt tên cho bé</label>
              <input id="gp-hatch-name" value={name} maxLength={30} onChange={(e) => setName(e.target.value)} className="min-w-0 flex-1 rounded-xl border-2 border-[var(--gp-line)] bg-white px-3 py-2 font-semibold" />
              <button type="submit" className="rounded-xl bg-[var(--gp-accent)] px-4 py-2 font-bold text-white hover:bg-[var(--gp-accent-dark)]">Đặt tên</button>
            </form>
            {msg && <p className={`mt-1 text-sm ${msg.error ? 'text-status-danger' : 'text-status-success'}`} role="status">{msg.text}</p>}
            <button type="button" onClick={onClose} className="mt-4 rounded-xl border-2 border-[var(--gp-line)] bg-white px-5 py-2 font-bold hover:border-[var(--gp-accent)]">Xong</button>
          </div>
        )}
      </div>
    </div>
  );
}

/** BRD 5.3: plays the hatch show for each hatch in the queue, wherever in TTM the egg hatched. */
export function HatchModal() {
  const game = useGame();
  const pet = game?.hatchQueue[0];
  if (!game || !pet) return null;
  return <Show key={pet.id} pet={pet} onClose={game.popHatch} />;
}
