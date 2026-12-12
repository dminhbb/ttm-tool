'use client';

import * as React from 'react';
import { addDays, formatDateVi } from '@/modules/game/domain/dates';
import { NOEL_ITEM_INFO } from '@/modules/game/domain/noel';
import { displayName } from '@/modules/game/domain/species';
import type { GameStateResponse, NoelItem } from '@/modules/game/contract';
import { useGame } from '../GameProvider';
import { PetArt } from '../PetArt';
import { gpBtn, gpBtnSoft, gpCard } from './styles';

const itemLabel = (item: NoelItem | null) => (item ? `${NOEL_ITEM_INFO[item].emoji} ${NOEL_ITEM_INFO[item].name}` : '🍀 Chúc bạn may mắn lần sau');

/**
 * "Quà Noel" (REQ-20261209-01), at the top of the Tarot tab: login streak, the draw, and putting the prize on one of
 * the player's pets. The odds are not shown (like the hatch odds); the server rolls and the browser only asks.
 */
export function NoelPanel({ s }: { s: GameStateResponse }) {
  const game = useGame();
  const [err, setErr] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const noel = s.noel;
  if (!noel.open && !noel.ticket && !noel.prize) return null;

  const run = async (action: Parameters<NonNullable<typeof game>['act']>[0]) => {
    setBusy(true);
    setErr((await game?.act(action)) ?? null);
    setBusy(false);
  };
  const goneOn = formatDateVi(addDays(noel.endOn, 1));
  const prize = noel.prize;
  const candidates = prize ? s.pets.filter((p) => !(p.noelItems ?? []).includes(prize.item)) : [];
  const worn = s.pets.filter((p) => (p.noelItems ?? []).length > 0);
  const petName = (id: string | null) => s.pets.find((p) => p.id === id)?.name ?? 'bé đã rời đi';

  return (
    <section className={`${gpCard} gp-noel-card`} aria-labelledby="gp-noel">
      <h2 id="gp-noel" className="gp-head mt-1 text-xl font-bold">🎄 Quà Giáng Sinh</h2>
      <p className="mt-1 text-sm text-[var(--gp-muted)]">
        Từ {formatDateVi(noel.startOn)} đến hết {formatDateVi(noel.endOn)}. Lần đầu vào TTM trong mùa Noel được tặng 1 lượt quay quà, sau đó cứ
        vào TTM {noel.streakDays} ngày làm việc liên tiếp là có thêm 1 lượt (giữ tối đa 1 lượt). Đồ Noel sẽ biến mất lúc 0h ngày {goneOn}.
      </p>
      <div className="mt-2 flex items-center gap-2" aria-label={`${noel.streak}/${noel.streakDays} ngày`}>
        {Array.from({ length: noel.streakDays }, (_, i) => (
          <span key={i} aria-hidden="true" className={`flex size-9 items-center justify-center rounded-full border-[3px] text-base ${i < noel.streak ? 'gp-noel-banner border-transparent' : 'border-[var(--gp-line)] bg-white'}`}>
            {i < noel.streak ? '🎁' : i + 1}
          </span>
        ))}
        <span className="text-xl" aria-hidden="true">→ 🎅</span>
      </div>

      {prize ? (
        <div className="gp-noel-prize mt-3 rounded-2xl p-3">
          <p className="gp-head text-lg font-bold">Bạn trúng {itemLabel(prize.item)}! 🎉</p>
          <p className="text-sm">{NOEL_ITEM_INFO[prize.item].note} Chọn một bé chưa có món này để gắn.</p>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {s.pets.map((p) => {
              const has = (p.noelItems ?? []).includes(prize.item);
              return (
                <li key={p.id}>
                  <button type="button" disabled={has || busy} onClick={() => void run({ action: 'attachNoel', petId: p.id })}
                    className="flex w-full items-center gap-2 rounded-2xl border-2 border-[var(--gp-line)] bg-white p-2 text-left hover:border-[var(--gp-accent)] focus-visible:border-[var(--gp-accent)] disabled:cursor-not-allowed disabled:opacity-50">
                    <span className="size-14 shrink-0 rounded-xl bg-[var(--gp-soft)]">
                      <PetArt species={p.species} variant={p.variant} level={p.level} noelItems={p.noelItems} className="size-full" label="" />
                    </span>
                    <span className="text-sm">
                      <b>{p.name}</b>
                      <span className="block text-xs text-[var(--gp-muted)]">{displayName(p.species, p.variant)} · Lv{p.level}</span>
                      <span className="block text-xs font-semibold">{has ? 'Đã có món này' : 'Gắn cho bé này'}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {candidates.length === 0 && <p className="mt-2 text-sm text-[var(--gp-muted)]">Không còn bé nào nhận được món này.</p>}
        </div>
      ) : noel.ticket ? (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button type="button" className={gpBtn} disabled={busy || s.pets.length === 0 || !noel.open} onClick={() => void run({ action: 'drawNoel' })}>🎁 Quay quà Noel</button>
          <span className="text-sm text-[var(--gp-muted)]">
            {s.pets.length === 0 ? 'Cần có ít nhất 1 pet để nhận quà. Lượt quay vẫn được giữ.' : 'Có thể ra mũ Noel, khăn quàng cổ, xe tuần lộc hoặc lời chúc may mắn lần sau. Món nào bé đã có thì bỏ qua.'}
          </span>
        </div>
      ) : (
        <p className="mt-3 text-sm text-[var(--gp-muted)]">Chưa có lượt quay. Chuỗi hiện tại {noel.streak}/{noel.streakDays} ngày làm việc.</p>
      )}
      {err && <p className="mt-2 text-sm font-semibold text-status-danger" role="alert">{err}</p>}

      {worn.length > 0 && (
        <div className="mt-3">
          <h3 className="gp-head text-base font-bold">Đồ Noel đang mặc</h3>
          <ul className="mt-1 flex flex-wrap gap-2">
            {worn.map((p) => (
              <li key={p.id} className="flex items-center gap-2 rounded-full bg-[var(--gp-soft)] py-1 pr-3 pl-1 text-sm">
                <span className="size-9 shrink-0"><PetArt species={p.species} variant={p.variant} level={p.level} noelItems={p.noelItems} className="size-full" label="" /></span>
                <span><b>{p.name}</b> {(p.noelItems ?? []).map((i) => NOEL_ITEM_INFO[i].emoji).join(' ')}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {noel.draws.length > 0 && (
        <details className="mt-3 text-sm">
          <summary className={`${gpBtnSoft} inline-block cursor-pointer`}>Lịch sử quay quà</summary>
          <ul className="mt-2 divide-y divide-[var(--gp-line)]">
            {noel.draws.map((d, i) => (
              <li key={`${d.drawnOn}-${i}`} className="flex items-center gap-2 py-1.5">
                <span className="flex-1">
                  {itemLabel(d.item)}
                  {d.outcome === 'attached' ? ` · gắn cho ${petName(d.petId)}` : d.outcome === 'skipped' ? ' · bỏ qua vì bé nào cũng có rồi' : ''}
                </span>
                <span className="text-[var(--gp-muted)]">{formatDateVi(d.drawnOn)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
