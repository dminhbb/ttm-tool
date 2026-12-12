'use client';

import * as React from 'react';
import { EyeSlash, LockSimple } from '@phosphor-icons/react';
import { formatDateVi } from '@/modules/game/domain/dates';
import { FEED_TYPE_LABEL, PUBLIC_FEED_TYPES } from '@/modules/game/domain/feed';
import { NOEL_ITEM_INFO } from '@/modules/game/domain/noel';
import { RARITY_LABEL, levelName, rarityOf } from '@/modules/game/domain/species';
import type { FeedEntryView, GameFeedResponse } from '@/modules/game/contract';
import { gameApi } from '../game-api';
import { useGame } from '../GameProvider';
import { petLabel } from '../game-texts';
import { PetArt } from '../PetArt';
import { UserAvatar } from '../UserAvatar';
import { gpCard } from './styles';

function describe(item: FeedEntryView, mine: boolean): string {
  const p = item.payload; const pet = p.pet ? petLabel(p.pet) : '';
  switch (item.type) {
    case 'hatch': return `${mine ? 'Bạn' : item.actorName} vừa ấp nở ${pet}!`;
    case 'legend': return p.pet && p.pet.level < 5
      ? `${pet} của ${mine ? 'bạn' : item.actorName} đã lên Lv${p.pet.level} ${levelName(p.pet.level)} 🎉`
      : `${pet} của ${mine ? 'bạn' : item.actorName} đã lên Huyền thoại ✨`;
    case 'egg_spoiled': return `Trứng của bạn thối rồi 🥚💨 (bộ sưu tập: ${p.rottenEggs ?? 1} quả).`;
    case 'egg_shielded': return '🛡️ Khiên trứng đã cứu quả trứng của bạn.';
    case 'pet_hungry': return `😢 ${pet} đang đói.`;
    case 'pet_away': return `🎒 ${pet} đã bỏ nhà đi tìm chủ chăm hơn.`;
    case 'pet_returned': return `🏠 ${pet} đã về nhà.`;
    case 'pet_dead': return `🌈 ${pet} đã lên thiên đường pet${p.reason === 'second_starvation' ? ' (bị bỏ đói lần thứ hai)' : ' (không được gọi về kịp)'}.`;
    case 'noel_ticket': return p.wasted ? '🎁 Đủ chuỗi ngày vào TTM nhưng bạn đang giữ 1 lượt quay quà Noel rồi nên lượt mới bị bỏ.' : '🎁 Bạn nhận 1 lượt quay quà Noel.';
    case 'noel_drawn': if (p.outcome === 'missed') return '🍀 Lượt quay quà Noel: chúc bạn may mắn lần sau.';
      return p.item ? (p.outcome === 'skipped'
      ? `${NOEL_ITEM_INFO[p.item].emoji} Bạn quay trúng ${NOEL_ITEM_INFO[p.item].name} nhưng bé nào cũng có rồi nên bỏ qua.`
      : `${NOEL_ITEM_INFO[p.item].emoji} Bạn quay trúng ${NOEL_ITEM_INFO[p.item].name}.`) : '';
    case 'noel_attached': return p.item ? `${NOEL_ITEM_INFO[p.item].emoji} ${pet} đã mặc ${NOEL_ITEM_INFO[p.item].name}.` : '';
    case 'noel_expired': return '🎄 Mùa Noel đã hết: đồ Noel, lượt quay và món quà chưa gắn đã biến mất.';
    case 'pet_born': return p.gifted
      ? `🍼 Cặp đôi của bạn sinh ${pet}, bé về với chủ của bạn đời.`
      : `🍼 Cặp đôi của bạn sinh ${pet}. Bé đang ngủ đông trong bộ sưu tập của bạn.`;
    case 'pair_birth_skipped': return '🍼 Đến kỳ sinh pet con nhưng cả hai bộ sưu tập đều đủ 5 pet nên lần này chưa có bé mới.';
    default: return '';
  }
}

function Initials({ name }: { name: string }) {
  return <span className="flex size-10 items-center justify-center rounded-full bg-fb-primary text-sm font-bold text-white" aria-hidden="true">{name.trim().charAt(0).toUpperCase() || '?'}</span>;
}

export function FeedTab({ myId }: { myId: number | null }) {
  const game = useGame();
  const [feed, setFeed] = React.useState<GameFeedResponse | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const load = React.useCallback(async (cmd?: Parameters<typeof gameApi.updateFeed>[0]) => {
    const r = cmd ? await gameApi.updateFeed(cmd) : await gameApi.feed();
    if (r.ok) { setFeed(r.data); setErr(null); } else setErr(r.error);
  }, []);
  React.useEffect(() => {
    void Promise.resolve().then(() => load({ op: 'markSeen' })).then(() => game?.refresh());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mark as read once when the tab opens
  }, [load]);

  if (err) return <p className={gpCard} role="alert">{err}</p>;
  if (!feed) return <p className={gpCard}>Đang tải bảng tin…</p>;
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
      <section className="space-y-2" aria-label="Bảng tin Góc Pet">
        {feed.items.length === 0 && <p className={`${gpCard} text-[var(--gp-muted)]`}>Chưa có tin nào. Ai sẽ là người ấp nở đầu tiên?</p>}
        {feed.items.map((item) => <FeedRow key={item.id} item={item} mine={myId !== null && item.actorId === String(myId)} onHide={() => load({ op: 'toggleUser', userId: Number(item.actorId) })} />)}
      </section>
      <FeedSettings feed={feed} onCommand={load} />
    </div>
  );
}

function FeedRow({ item, mine, onHide }: { item: FeedEntryView; mine: boolean; onHide: () => void }) {
  const pet = item.payload.pet;
  const dragon = item.type === 'hatch' && pet?.species === 'dragon';
  const tone = dragon ? 'border-[var(--gp-gold)] gp-dragon-row' : item.visibility === 'private' ? 'border-dashed border-[var(--gp-line)] bg-white/70' : 'border-[var(--gp-line)] bg-white';
  return (
    <article className={`flex gap-3 rounded-3xl border-[3px] p-3 ${tone}`}>
      <UserAvatar userId={Number(item.actorId)} size={40} fallback={<Initials name={item.actorName} />} />
      <div className="min-w-0 flex-1">
        {dragon && <p className="gp-head text-lg font-extrabold text-status-warning">🐉 RỒNG XUẤT HIỆN! 🐉</p>}
        <p className="font-semibold">{describe(item, mine)}</p>
        {item.payload.troll && <p className="mt-0.5 text-sm text-[var(--gp-muted)] italic">“{item.payload.troll}”</p>}
        <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--gp-muted)]">
          <span>{formatDateVi(item.date)}</span>
          {pet && item.type === 'hatch' && <span className="rounded-full bg-[var(--gp-soft)] px-2 font-bold">{RARITY_LABEL[rarityOf(pet.species)]}</span>}
          {pet && item.type === 'legend' && <span className="rounded-full bg-status-warning-soft px-2 font-bold text-status-warning">Lv{pet.level} {levelName(pet.level)}</span>}
          {item.visibility === 'private' && <span className="flex items-center gap-0.5 font-bold"><LockSimple className="size-3" aria-hidden="true" />Chỉ mình bạn thấy</span>}
          {!mine && item.visibility === 'public' && (
            <button type="button" className="flex items-center gap-0.5 rounded px-1 hover:bg-[var(--gp-soft)]" onClick={onHide}><EyeSlash className="size-3" aria-hidden="true" />Ẩn người này</button>
          )}
        </p>
      </div>
      {pet && (item.type === 'hatch' || item.type === 'legend') && (
        <span className="size-16 shrink-0 rounded-2xl bg-[var(--gp-soft)]"><PetArt species={pet.species} variant={pet.variant} level={item.type === 'hatch' ? 1 : pet.level} className="size-full" /></span>
      )}
    </article>
  );
}

function FeedSettings({ feed, onCommand }: { feed: GameFeedResponse; onCommand: (c: Parameters<typeof gameApi.updateFeed>[0]) => Promise<void> }) {
  return (
    <aside className={`${gpCard} h-fit space-y-3 text-sm`} aria-label="Cài đặt bảng tin">
      <h2 className="gp-head text-lg font-bold">Cài đặt bảng tin</h2>
      <fieldset>
        <legend className="font-semibold">Hiện tin công khai</legend>
        {PUBLIC_FEED_TYPES.map((t) => (
          <label key={t} className="mt-1 flex items-center gap-2">
            <input type="checkbox" checked={!feed.prefs.mutedTypes.includes(t)} onChange={() => void onCommand({ op: 'toggleType', type: t })} />
            {FEED_TYPE_LABEL[t]}
          </label>
        ))}
      </fieldset>
      <div>
        <p className="font-semibold">Người đã ẩn</p>
        {feed.hiddenUsers.length === 0 ? <p className="text-[var(--gp-muted)]">Chưa ẩn ai.</p> : (
          <ul className="mt-1 space-y-1">
            {feed.hiddenUsers.map((u) => (
              <li key={u.id} className="flex items-center gap-2">
                <span className="flex-1 truncate">{u.name}</span>
                <button type="button" className="rounded px-2 py-0.5 font-semibold text-[var(--gp-accent-dark)] hover:bg-[var(--gp-soft)]" onClick={() => void onCommand({ op: 'toggleUser', userId: u.id })}>Bỏ ẩn</button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="rounded-xl bg-[var(--gp-soft)] p-2 text-xs text-[var(--gp-muted)]">🔒 Trứng thối, pet đói, bỏ nhà, tèo của bạn chỉ mình bạn thấy. Mọi người chỉ thấy tin nở trứng và tin pet lên level.</p>
    </aside>
  );
}
