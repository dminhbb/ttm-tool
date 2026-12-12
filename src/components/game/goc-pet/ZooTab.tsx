'use client';

import * as React from 'react';
import { formatDateVi } from '@/modules/game/domain/dates';
import { NOEL_ITEM_INFO } from '@/modules/game/domain/noel';
import { speciesClash } from '@/modules/game/domain/pairing';
import { createRng } from '@/modules/game/domain/rng';
import { SPECIES, displayName } from '@/modules/game/domain/species';
import type { GamePairsResponse, NoelItem, PairView, Species, ZooResident } from '@/modules/game/contract';
import { gameApi } from '../game-api';
import { useGame } from '../GameProvider';
import { pairSleighSvg } from '../noel-art-svg';
import { PetArt } from '../PetArt';
import { gpBtn, gpBtnSoft, gpCard } from './styles';

const LAWN_MAX = 60;
const FLAKES = 38;
const LIGHTS = 22;
const FLAKE_CHARS = ['❄', '❅', '❆', '•'] as const;
const TREES = [
  { left: '5%', top: '19%', size: '4.4rem' },
  { left: '90%', top: '23%', size: '3.6rem' },
  { left: '47%', top: '16%', size: '3rem' },
] as const;
const PROPS = [
  { emoji: '⛄', left: '26%', top: '50%', size: '2.6rem' },
  { emoji: '🎁', left: '79%', top: '70%', size: '2rem' },
  { emoji: '🎁', left: '11%', top: '78%', size: '1.7rem' },
  { emoji: '🛷', left: '60%', top: '84%', size: '1.8rem' },
] as const;

const selectCls = 'w-full rounded-xl border-2 border-[var(--gp-line)] bg-white px-2 py-1.5 text-sm font-semibold focus-visible:border-[var(--gp-accent)]';

/** One thing walking on the lawn: a single pet, or two paired pets hand in hand (on one sleigh when either owns it). */
interface Unit {
  key: string;
  members: ZooResident[];
  ride: boolean;
}

function buildUnits(lawn: ZooResident[]): Unit[] {
  const byId = new Map(lawn.map((r) => [r.petId, r]));
  const used = new Set<string>();
  const units: Unit[] = [];
  for (const r of lawn) {
    if (used.has(r.petId)) continue;
    const partner = r.pairId && r.partnerPetId ? byId.get(r.partnerPetId) : undefined;
    used.add(r.petId);
    if (partner && partner.pairId === r.pairId && !used.has(partner.petId)) {
      used.add(partner.petId);
      units.push({ key: `pair-${r.pairId}`, members: [r, partner], ride: r.rideSleigh || partner.rideSleigh });
    } else {
      units.push({ key: r.petId, members: [r], ride: false });
    }
  }
  return units;
}

function Snowfall() {
  return (
    <>
      {Array.from({ length: FLAKES }, (_, i) => {
        const rng = createRng(`snow|${i}`);
        const duration = 7 + rng() * 8;
        return (
          <span key={i} className="gp-snowflake" aria-hidden="true"
            style={{ left: `${rng() * 100}%`, fontSize: `${10 + Math.round(rng() * 12)}px`, animationDuration: `${duration}s`, animationDelay: `-${rng() * duration}s`, ['--gp-sway' as string]: `${Math.round(rng() * 60 - 30)}px` }}>
            {FLAKE_CHARS[i % FLAKE_CHARS.length]}
          </span>
        );
      })}
    </>
  );
}

function ChristmasScenery() {
  return (
    <>
      <div className="gp-noel-garland" aria-hidden="true">
        {Array.from({ length: LIGHTS }, (_, i) => <i key={i} style={{ left: `${2 + i * 4.5}%`, animationDelay: `${(i % 5) * 0.3}s` }} />)}
      </div>
      {TREES.map((t) => (
        <span key={t.left} className="gp-noel-tree" style={{ left: t.left, top: t.top, fontSize: t.size }} aria-hidden="true">
          🎄<span className="gp-noel-star">✨</span>
        </span>
      ))}
      {PROPS.map((p) => <span key={`${p.emoji}${p.left}`} className="gp-noel-prop" style={{ left: p.left, top: p.top, fontSize: p.size }} aria-hidden="true">{p.emoji}</span>)}
      <Snowfall />
    </>
  );
}

function PairSleigh({ part }: { part: 'back' | 'front' }) {
  const svg = React.useMemo(() => pairSleighSvg()[part], [part]);
  return <span className={`gp-pair-sleigh ${part === 'back' ? 'z-0' : 'z-20'}`} aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />;
}

function unitLabel(unit: Unit): string {
  return unit.members.map((r) => `${r.name} (${displayName(r.species, r.variant)}, ${r.ownerName})`).join(' & ');
}

function LawnUnit({ unit, index, noel }: { unit: Unit; index: number; noel: boolean }) {
  const rng = createRng(`zoo|${unit.key}`);
  const top = 26 + (index % 4) * 17 + rng() * 5;
  const left = 4 + rng() * (unit.members.length > 1 ? 52 : 62);
  const walk = 60 + Math.floor(rng() * 160);
  const duration = 4 + rng() * 6;
  const still = unit.members.some((r) => r.frozen);
  const paired = unit.members.length > 1;
  return (
    <li className={`group absolute ${still ? '' : 'gp-walker'}`}
      style={{ top: `${top}%`, left: `${left}%`, zIndex: 10, animationDuration: `${duration}s`, animationDelay: `-${rng() * duration}s`, ['--gp-walk' as string]: `${walk}px` }}>
      <div className={`relative flex items-end ${paired && unit.ride ? 'pb-2' : ''}`}>
        {paired && unit.ride && <PairSleigh part="back" />}
        {unit.members.map((r) => {
          // Riding a shared sleigh: the pair draws one long sleigh, so the pets themselves do not draw their own.
          const items: NoelItem[] = paired ? r.noelItems.filter((i) => i !== 'sleigh') : r.noelItems;
          return (
            <button key={r.petId} type="button" className="gp-bob relative z-10 block size-16 rounded-full" aria-label={`${r.name} (${displayName(r.species, r.variant)}), chủ: ${r.ownerName}`}>
              <PetArt species={r.species} variant={r.variant} level={r.level} mood={r.mood} noelItems={noel ? items : []} className={`size-full ${r.frozen ? 'opacity-75 saturate-50' : ''}`} label="" />
              {r.frozen && <span className="absolute -right-1 -bottom-1 text-sm" aria-hidden="true">🧊</span>}
              {r.mine && <span className="absolute -top-2 left-1/2 -translate-x-1/2 text-xs" aria-hidden="true">⭐</span>}
            </button>
          );
        })}
        {paired && <span className="gp-pair-hands" aria-hidden="true">🤝</span>}
        {paired && unit.ride && <PairSleigh part="front" />}
      </div>
      <span className="pointer-events-none absolute bottom-full left-1/2 z-30 mb-1 hidden -translate-x-1/2 rounded-lg bg-white px-2 py-1 text-xs font-bold whitespace-nowrap shadow group-focus-within:block group-hover:block">
        {paired ? `💞 ${unitLabel(unit)}` : `${unit.members[0].name} · Lv${unit.members[0].level} · ${unit.members[0].ownerName}${unit.members[0].frozen ? ' · 🧊 đóng băng' : ''}`}
        {noel && unit.members.flatMap((r) => r.noelItems).length > 0 ? ` · ${[...new Set(unit.members.flatMap((r) => r.noelItems))].map((i) => NOEL_ITEM_INFO[i].emoji).join('')}` : ''}
      </span>
    </li>
  );
}

function PairRow({ pair, busy, onEnd, onAccept }: { pair: PairView; busy: boolean; onEnd: (pair: PairView) => void; onAccept: (pair: PairView) => void }) {
  const { mine, partner } = pair;
  const kind = (side: PairView['mine']) => displayName(side.species, side.variant);
  return (
    <li className="flex flex-wrap items-center gap-2 rounded-2xl bg-[var(--gp-soft)] p-2 text-sm">
      <span className="size-12 shrink-0"><PetArt species={mine.species} variant={mine.variant} level={mine.level} className="size-full" label="" /></span>
      <span aria-hidden="true">{pair.role === 'active' ? '💞' : '💌'}</span>
      <span className="size-12 shrink-0"><PetArt species={partner.species} variant={partner.variant} level={partner.level} className="size-full" label="" /></span>
      <span className="min-w-0 flex-1">
        {pair.role === 'incoming' && <><b>{partner.ownerName}</b> muốn ghép đôi bé <b>{partner.petName}</b> ({kind(partner)}) với bé <b>{mine.petName}</b> của bạn.</>}
        {pair.role === 'outgoing' && <>Đang chờ <b>{partner.ownerName}</b> trả lời: <b>{mine.petName}</b> ↔ <b>{partner.petName}</b> ({kind(partner)}).</>}
        {pair.role === 'active' && (
          <>
            <b>{mine.petName}</b> & <b>{partner.petName}</b> ({partner.ownerName}) đang nắm tay đi dạo
            {pair.startedOn ? ` từ ${formatDateVi(pair.startedOn)}` : ''}.
            {pair.nextBirthOn ? <span className="block text-xs text-[var(--gp-muted)]">Pet con kế tiếp dự kiến {formatDateVi(pair.nextBirthOn)}. Đã có {pair.births} lần.</span> : null}
          </>
        )}
      </span>
      <span className="flex gap-1.5">
        {pair.role === 'incoming' && <button type="button" className={gpBtn} disabled={busy} onClick={() => onAccept(pair)}>Đồng ý</button>}
        <button type="button" className={gpBtnSoft} disabled={busy} onClick={() => onEnd(pair)}>
          {pair.role === 'incoming' ? 'Từ chối' : pair.role === 'outgoing' ? 'Hủy lời mời' : 'Hủy ghép đôi'}
        </button>
      </span>
    </li>
  );
}

/** Ghép đôi mùa Noel (REQ-20261209-01): send a request, answer the ones you received, end a pairing. */
function PairingPanel({ residents, onChanged }: { residents: ZooResident[]; onChanged: () => void }) {
  const game = useGame();
  const [data, setData] = React.useState<GamePairsResponse | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [myPetId, setMyPetId] = React.useState('');
  const [targetKey, setTargetKey] = React.useState('');

  React.useEffect(() => {
    let live = true;
    void gameApi.pairs().then((r) => {
      if (!live) return;
      if (r.ok) setData(r.data);
      else setErr(r.error);
    });
    return () => { live = false; };
  }, []);

  const send = async (command: Parameters<typeof gameApi.pairCommand>[0]) => {
    setBusy(true);
    const r = await gameApi.pairCommand(command);
    setBusy(false);
    if (r.ok) {
      setData(r.data);
      setErr(null);
      onChanged();
      void game?.refresh();
    } else {
      setErr(r.error);
    }
  };

  const mine = residents.filter((r) => r.mine && !r.frozen && !r.pairBusy);
  const chosen = mine.find((r) => r.petId === myPetId) ?? null;
  const targets = residents.filter((r) => !r.mine && !r.frozen && !r.pairBusy && (!chosen || !speciesClash(r.species as Species, chosen.species)));
  const target = targets.find((r) => `${r.ownerId}:${r.petId}` === targetKey) ?? null;

  const endPair = (pair: PairView) => {
    if (pair.role === 'active' && !window.confirm(`Hủy ghép đôi bé ${pair.mine.petName} với bé ${pair.partner.petName}? Hai bé sẽ không nắm tay đi dạo và không sinh pet con nữa.`)) return;
    void send({ op: 'end', pairId: pair.id });
  };

  if (!data && !err) return <p className={gpCard}>Đang tải ghép đôi…</p>;
  return (
    <section className={`${gpCard} gp-noel-card`} aria-labelledby="gp-pairs">
      <h2 id="gp-pairs" className="gp-head mt-1 text-xl font-bold">💞 Ghép đôi mùa Noel</h2>
      <p className="mt-1 text-sm text-[var(--gp-muted)]">
        Hai pet của hai người (cả hai đồng ý) sẽ nắm tay cùng đi dạo. Pet có xe tuần lộc thì pet kia được đi ké. Không ghép được hai bé cùng nhóm tứ hành xung:
        Dần - Thân - Tỵ - Hợi, Thìn - Tuất - Sửu - Mùi, Tý - Ngọ - Mão - Dậu. Cứ 30 ngày bên nhau, cặp đôi sinh 1 pet con ngủ đông cho một trong hai người (nếu còn chỗ trong bộ sưu tập).
      </p>
      {data && data.pairs.length > 0 && (
        <ul className="mt-3 space-y-2">
          {data.pairs.map((p) => (
            <PairRow key={p.id} pair={p} busy={busy} onEnd={endPair} onAccept={(pair) => void send({ op: 'accept', pairId: pair.id })} />
          ))}
        </ul>
      )}
      {data?.open ? (
        <form className="mt-3 grid gap-2 md:grid-cols-[1fr_1fr_auto] md:items-end" onSubmit={(e) => {
          e.preventDefault();
          if (chosen && target) void send({ op: 'request', petId: chosen.petId, targetUserId: target.ownerId, targetPetId: target.petId });
        }}>
          <label className="text-sm font-semibold">Bé của bạn
            <select className={selectCls} value={myPetId} onChange={(e) => { setMyPetId(e.target.value); setTargetKey(''); }}>
              <option value="">Chọn bé…</option>
              {mine.map((r) => <option key={r.petId} value={r.petId}>{r.name} · {displayName(r.species, r.variant)} · Lv{r.level}</option>)}
            </select>
          </label>
          <label className="text-sm font-semibold">Bạn đời của bé
            <select className={selectCls} value={targetKey} disabled={!chosen} onChange={(e) => setTargetKey(e.target.value)}>
              <option value="">{chosen ? 'Chọn bé của đồng nghiệp…' : 'Chọn bé của bạn trước'}</option>
              {targets.map((r) => <option key={`${r.ownerId}:${r.petId}`} value={`${r.ownerId}:${r.petId}`}>{r.name} · {displayName(r.species, r.variant)} · {r.ownerName}</option>)}
            </select>
          </label>
          <button type="submit" className={gpBtn} disabled={busy || !chosen || !target}>Gửi lời mời 💌</button>
        </form>
      ) : (
        <p className="mt-3 text-sm text-[var(--gp-muted)]">Chương trình ghép đôi chỉ nhận lời mời mới trong Noel. Các cặp đang ghép vẫn đi cùng nhau đến khi một trong hai người hủy.</p>
      )}
      {data?.open && mine.length === 0 && <p className="mt-2 text-xs text-[var(--gp-muted)]">Bạn chưa có bé nào đang ở nhà và còn rảnh để ghép đôi. Bé đóng băng hoặc đang có lời mời không chọn được.</p>}
      {err && <p className="mt-2 text-sm font-semibold text-status-danger" role="alert">{err}</p>}
    </section>
  );
}

/** Tab "Sở thú" (BRD 5.2, đợt 2): pets at home or frozen of the whole department on one lawn, plus a species count.
 * During the Christmas event (REQ-20261209-01) the lawn turns into a snowy Christmas scene with the pairing panel. */
export function ZooTab() {
  const game = useGame();
  const noel = game?.state?.noel.open === true;
  const [residents, setResidents] = React.useState<ZooResident[] | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const load = React.useCallback(async () => {
    const r = await gameApi.zoo();
    if (r.ok) { setResidents(r.data.residents); setErr(null); } else setErr(r.error);
  }, []);
  React.useEffect(() => { void Promise.resolve().then(load); }, [load]);

  if (err) return <p className={`${gpCard} text-status-danger`} role="alert">{err}</p>;
  if (!residents) return <p className={gpCard}>Đang gọi các bé ra bãi cỏ…</p>;

  const counts = new Map<Species, number>();
  for (const r of residents) counts.set(r.species, (counts.get(r.species) ?? 0) + 1);
  const snakes = counts.get('snake') ?? 0;
  const dragons = counts.get('dragon') ?? 0;
  const missing = SPECIES.filter((s) => !counts.has(s.id));
  // Own pets first so they are always on the lawn, then the rest.
  const lawn = [...residents.filter((r) => r.mine), ...residents.filter((r) => !r.mine)].slice(0, LAWN_MAX);
  const units = buildUnits(lawn);

  return (
    <div className="space-y-4">
      <section className={`${gpCard} ${noel ? 'gp-noel-card' : ''}`} aria-labelledby="gp-zoo-stats">
        <h2 id="gp-zoo-stats" className="gp-head text-2xl font-bold">{noel ? <span className="mt-1 block">🎄 Sở thú Giáng Sinh của phòng</span> : 'Sở thú của phòng'}</h2>
        <p className="mt-1 text-lg font-semibold">Phòng đang có <b>{residents.length}</b> bé (cả bé đang đóng băng 🧊): <b>{snakes}</b> rắn 🐍, <b>{dragons}</b> rồng 🐲.</p>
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

      {noel && <PairingPanel residents={residents} onChanged={() => void load()} />}

      <section aria-label="Bãi cỏ" className={`gp-lawn relative h-[460px] overflow-hidden rounded-3xl border-[3px] ${noel ? 'gp-noel' : ''}`}>
        {noel ? <ChristmasScenery /> : (
          <>
            <span className="absolute top-3 left-6 text-4xl" aria-hidden="true">☁️</span>
            <span className="absolute top-6 right-10 text-3xl" aria-hidden="true">☀️</span>
            {['18%', '62%', '84%'].map((left, i) => <span key={left} className="absolute text-3xl" style={{ left, top: `${30 + i * 20}%` }} aria-hidden="true">🌳</span>)}
          </>
        )}
        <ul>
          {units.map((unit, i) => <LawnUnit key={unit.key} unit={unit} index={i} noel={noel} />)}
        </ul>
        {residents.length === 0 && <p className="gp-head absolute inset-0 z-20 flex items-center justify-center text-xl font-bold">Bãi cỏ còn trống, ấp trứng đi nào!</p>}
        {residents.length > LAWN_MAX && <p className="absolute right-3 bottom-2 z-20 rounded-full bg-white px-3 py-1 text-xs font-bold">+{residents.length - LAWN_MAX} bé đang ngủ trong chuồng</p>}
      </section>
    </div>
  );
}
