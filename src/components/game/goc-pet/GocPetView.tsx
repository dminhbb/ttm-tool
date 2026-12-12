'use client';

import * as React from 'react';
import { DEFAULT_CONFIG as C } from '@/modules/game/domain/config';
import { useGame } from '../GameProvider';
import { DevSimulator } from './DevSimulator';
import { FeedTab } from './FeedTab';
import { GUIDE_SEEN_KEY, HowToPlay } from './HowToPlay';
import { Incubator } from './Incubator';
import { AwayPetCard, EmptySlot, FrozenPetCard, HomePetCard, Memorial } from './PetCards';
import { TarotTab } from './TarotTab';
import { TodayCard, type GocPetTab } from './TodayCard';
import { ZooTab } from './ZooTab';

const TABS: Array<{ id: GocPetTab; label: string }> = [
  { id: 'chuong', label: '🏠 Chuồng' },
  { id: 'tarot', label: '🔮 Tarot' },
  { id: 'feed', label: '📣 Bảng tin' },
  { id: 'zoo', label: '🌳 Sở thú' },
];

/** "Góc Pet" screen (REQ-20261201-01): today card, Chuồng (egg + pets), Tarot, Bảng tin, Sở thú. */
export function GocPetView({ initialTab }: { initialTab: GocPetTab }) {
  const game = useGame();
  const [tab, setTab] = React.useState<GocPetTab>(initialTab);
  const [guide, setGuide] = React.useState(false);
  React.useEffect(() => {
    void Promise.resolve().then(() => { if (!window.localStorage.getItem(GUIDE_SEEN_KEY)) setGuide(true); });
  }, []);
  const closeGuide = () => { window.localStorage.setItem(GUIDE_SEEN_KEY, '1'); setGuide(false); };
  const choose = (id: GocPetTab) => {
    setTab(id);
    window.history.replaceState(null, '', id === 'chuong' ? '/goc-pet' : `/goc-pet?tab=${id}`);
  };

  if (!game || game.enabled === null) return <p className="text-fb-text-secondary">Đang tải Góc Pet…</p>;
  const s = game.state;
  if (game.enabled === false || !s) {
    return <p className="rounded-lg border border-fb-border bg-fb-surface p-4 text-fb-text-secondary">Góc Pet chưa mở cho tài khoản này (hoặc bạn đang xem dưới quyền người khác).</p>;
  }
  const pets = [...s.pets].sort((a, b) => a.seq - b.seq);

  return (
    <div className="gp-page -m-2 rounded-3xl bg-[var(--gp-bg)] p-3 text-[var(--gp-ink)] sm:p-5">
      {guide && <HowToPlay onClose={closeGuide} />}
      <TodayCard s={s} onGo={choose} />
      <div className="mb-4 flex items-center gap-2">
        <div role="tablist" aria-label="Góc Pet" className="flex flex-1 gap-2 overflow-x-auto pb-1">
          {TABS.map((t) => (
            <button key={t.id} id={`gp-tab-${t.id}`} role="tab" type="button" aria-selected={tab === t.id} aria-controls="gp-panel" onClick={() => choose(t.id)}
              className={`gp-head relative shrink-0 rounded-full border-2 px-4 py-2 text-base font-bold ${tab === t.id ? 'border-[var(--gp-accent)] bg-[var(--gp-accent)] text-white' : 'border-[var(--gp-line)] bg-white hover:border-[var(--gp-accent)]'}`}>
              {t.label}
              {t.id === 'tarot' && (s.tarot.ticket || s.noel.ticket || s.noel.prize) && tab !== 'tarot' && <span className="gp-blink absolute -top-1 -right-1 size-3 rounded-full bg-[var(--gp-accent)]" aria-label="Có lượt bói hoặc quà Noel" />}
              {t.id === 'zoo' && s.incomingPairRequests > 0 && tab !== 'zoo' && <span className="absolute -top-1.5 -right-1.5 rounded-full bg-status-danger px-1.5 text-xs text-white" aria-label={`${s.incomingPairRequests} lời mời ghép đôi`}>{s.incomingPairRequests}</span>}
              {t.id === 'feed' && s.unreadFeed > 0 && tab !== 'feed' && <span className="absolute -top-1.5 -right-1.5 rounded-full bg-status-danger px-1.5 text-xs text-white">{s.unreadFeed}</span>}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => setGuide(true)} className="shrink-0 rounded-full border-2 border-[var(--gp-line)] bg-white px-3 py-2 text-sm font-bold hover:border-[var(--gp-accent)]">❓ Cách chơi</button>
      </div>
      <div id="gp-panel" role="tabpanel" aria-labelledby={`gp-tab-${tab}`}>
        {tab === 'feed' ? <FeedTab myId={s.userId} /> : tab === 'tarot' ? <TarotTab s={s} /> : tab === 'zoo' ? <ZooTab /> : (
          <div className="space-y-4">
            <Incubator s={s} />
            <section aria-labelledby="gp-pets">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h2 id="gp-pets" className="gp-head text-2xl font-bold">Bộ sưu tập pet ({pets.length}/{C.maxPets})</h2>
                <label className="flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-sm font-semibold">
                  <input type="checkbox" checked={s.useOriginalAvatar} onChange={(e) => void game.act({ action: 'useOriginalAvatar', value: e.target.checked })} />
                  Dùng ảnh gốc làm avatar
                </label>
                <label className="flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-sm font-semibold">
                  <input type="checkbox" checked={game.walkOn} onChange={(e) => game.setWalkOn(e.target.checked)} />
                  Dắt pet đi dạo trên màn hình
                </label>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {pets.map((p) => (p.status === 'away' ? <AwayPetCard key={p.id} pet={p} s={s} />
                  : p.status === 'frozen' ? <FrozenPetCard key={p.id} pet={p} s={s} /> : <HomePetCard key={p.id} pet={p} s={s} />))}
                {Array.from({ length: Math.max(0, C.maxPets - pets.length) }, (_, i) => <EmptySlot key={`e${i}`} />)}
              </div>
            </section>
            <Memorial list={s.memorial} />
          </div>
        )}
      </div>
      <DevSimulator s={s} />
    </div>
  );
}
