'use client';

import * as React from 'react';
import { Medal } from '@phosphor-icons/react';
import { DEFAULT_CONFIG as C } from '@/modules/game/domain/config';
import { formatDateVi } from '@/modules/game/domain/dates';
import { BUFF_INFO, TAROT_CARDS, tarotCard, type TarotCard } from '@/modules/game/domain/tarot';
import { TAROT_TOPICS, TAROT_WISHES, tarotReading } from '@/modules/game/domain/tarot-readings';
import type { GameStateResponse, TarotDraw, TarotTopic } from '@/modules/game/contract';
import { useGame } from '../GameProvider';
import { NoelPanel } from './NoelPanel';
import { gpBtnSoft, gpCard } from './styles';

const topicOf = (id: TarotTopic) => TAROT_TOPICS.find((t) => t.id === id) ?? TAROT_TOPICS[0];

export function CardFace({ c, size = 'lg' }: { c: TarotCard; size?: 'lg' | 'sm' }) {
  const lg = size === 'lg';
  return (
    <span className={`gp-card-face flex size-full flex-col items-center justify-between rounded-2xl border-4 text-center ${lg ? 'p-3' : 'p-1'}`}>
      <span className={`gp-head gp-card-roman font-bold ${lg ? 'text-lg' : 'text-xs'}`}>{c.roman}</span>
      <span className={lg ? 'text-6xl' : 'text-2xl'} aria-hidden="true">{c.symbol}</span>
      <span>
        <span className={`gp-head block leading-tight font-bold ${lg ? 'text-lg' : 'text-xs'}`}>{lg ? c.name : c.viName}</span>
        {lg && <span className="block text-sm text-[var(--gp-muted)]">{c.viName}</span>}
      </span>
    </span>
  );
}

function Streak({ s }: { s: GameStateResponse }) {
  const { streak, streakDays } = s.tarot;
  return (
    <section className={gpCard} aria-labelledby="gp-streak">
      <h2 id="gp-streak" className="gp-head text-xl font-bold">Chuỗi vào TTM</h2>
      <div className="mt-2 flex items-center gap-2" aria-label={`${streak}/${streakDays} ngày`}>
        {Array.from({ length: streakDays }, (_, i) => (
          <span key={i} aria-hidden="true" className={`flex size-10 items-center justify-center rounded-full border-[3px] text-lg ${i < streak ? 'border-[var(--gp-accent)] bg-[var(--gp-accent)] text-white' : 'border-[var(--gp-line)] bg-white'}`}>
            {i < streak ? '🔥' : i + 1}
          </span>
        ))}
        <span className="text-2xl" aria-hidden="true">→ 🔮</span>
      </div>
      <p className="mt-2 text-sm text-[var(--gp-muted)]">
        Chỉ cần <b>vào TTM</b> {streakDays} ngày làm việc liên tiếp (không cần đủ {C.validMinutes} phút) là có 1 lượt bói. Cuối tuần và ngày lễ không làm đứt chuỗi. Giữ tối đa 1 lượt.
      </p>
    </section>
  );
}

function Buffs({ s }: { s: GameStateResponse }) {
  if (s.buffs.length === 0) return null;
  return (
    <section className={gpCard} aria-labelledby="gp-buffs">
      <h2 id="gp-buffs" className="gp-head text-xl font-bold">Lộc đang có</h2>
      <ul className="mt-2 grid gap-2 sm:grid-cols-3">
        {s.buffs.map((b) => (
          <li key={b.type} className="rounded-2xl bg-[var(--gp-soft)] p-3 text-sm">
            <b className="gp-head text-base">{BUFF_INFO[b.type].emoji} {BUFF_INFO[b.type].name}</b>
            <span className="block">{BUFF_INFO[b.type].effect}</span>
            <span className="block text-xs text-[var(--gp-muted)]">Hết hạn sau {formatDateVi(b.expiresOn)}{b.type === 'meat' ? ' · dùng ở tab Chuồng' : ' · tự dùng khi cần'}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The reading of a draw: card, topic reading, then either the buff or the wish. */
export function DrawResult({ d }: { d: TarotDraw }) {
  const c = tarotCard(d.cardId);
  const topic = topicOf(d.topic);
  const b = d.reward ? BUFF_INFO[d.reward] : null;
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
      <div className="gp-pop h-72 w-48 shrink-0"><CardFace c={c} /></div>
      <div className="space-y-2 text-center sm:text-left">
        <p className="text-sm font-semibold text-[var(--gp-muted)]">Bốc ngày {formatDateVi(d.drawnOn)} · {topic.emoji} {topic.name}</p>
        <h3 className="gp-head text-3xl font-extrabold">{c.name} <span className="text-xl text-[var(--gp-muted)]">· {c.viName}</span></h3>
        <p className="text-lg italic">“{tarotReading(d.cardId, d.topic)}”</p>
        {b ? (
          <div className="rounded-2xl bg-[var(--gp-soft)] p-3">
            <p className="gp-head text-lg font-bold">Lộc: {b.emoji} {b.name}</p>
            <p className="text-sm">{b.effect}</p>
            <p className="text-xs text-[var(--gp-muted)]">Hiệu lực {C.buffDurationDays} ngày.</p>
          </div>
        ) : (
          <div className="rounded-2xl bg-[var(--gp-away)] p-3">
            <p className="gp-head text-lg font-bold">Lời chúc 💌</p>
            <p className="text-sm">{TAROT_WISHES[d.wishId ?? 0]}</p>
          </div>
        )}
      </div>
    </div>
  );
}

/** Step 1: choose a topic. Step 2: pick 1 of the face-down cards; the server reveals which card it was. */
function Deck({ s, onStart, onDrawn }: { s: GameStateResponse; onStart: () => void; onDrawn: () => void }) {
  const game = useGame();
  const [topic, setTopic] = React.useState<TarotTopic | null>(null);
  const [picked, setPicked] = React.useState<number | null>(null);
  const [revealed, setRevealed] = React.useState<TarotCard | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const n = s.tarot.ticket?.cards ?? TAROT_CARDS.length;

  const pick = async (i: number) => {
    if (picked !== null || !topic || !game) return;
    setPicked(i);
    setErr(null);
    onStart();
    const error = await game.act({ action: 'drawTarot', position: i, topic });
    if (error) { setErr(error); setPicked(null); return; }
    window.setTimeout(onDrawn, 1600);
  };

  // The new draw arrives with the state; flip the picked card to show it.
  const newest = s.tarot.draws[0];
  React.useEffect(() => {
    if (picked !== null && !s.tarot.ticket && newest) void Promise.resolve().then(() => setRevealed(tarotCard(newest.cardId)));
  }, [picked, s.tarot.ticket, newest]);

  if (!topic) {
    return (
      <div>
        <p className="gp-head mb-3 text-center text-xl font-bold">Bạn muốn hỏi về chuyện gì? 🔮</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="Chọn chủ đề bói">
          {TAROT_TOPICS.map((t) => (
            <button key={t.id} type="button" onClick={() => setTopic(t.id)}
              className="gp-head rounded-2xl border-[3px] border-[var(--gp-line)] bg-white px-3 py-4 text-lg font-bold hover:border-[var(--gp-accent)] focus-visible:border-[var(--gp-accent)]">
              <span className="block text-3xl" aria-hidden="true">{t.emoji}</span>{t.name}
            </button>
          ))}
        </div>
      </div>
    );
  }

  const tp = topicOf(topic);
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-center gap-2">
        <p className="gp-head text-center text-xl font-bold">{tp.emoji} {tp.name}: hít một hơi thật sâu… rồi chọn 1 lá</p>
        {picked === null && <button type="button" className={gpBtnSoft} onClick={() => setTopic(null)}>Đổi chủ đề</button>}
      </div>
      <div className="relative mx-auto h-64 w-full max-w-3xl overflow-hidden sm:h-72" role="group" aria-label={`${n} lá bài úp`}>
        {Array.from({ length: n }, (_, i) => {
          const t = n === 1 ? 0 : i / (n - 1) - 0.5;
          const isPicked = picked === i;
          return (
            <button key={i} type="button" disabled={picked !== null} onClick={() => void pick(i)} aria-label={`Lá bài số ${i + 1}`}
              className="gp-card-3d absolute bottom-2 left-1/2 h-36 w-24 transition-transform duration-300 hover:-translate-y-3 focus-visible:-translate-y-3 disabled:cursor-default sm:h-44 sm:w-28"
              style={{
                transform: isPicked ? 'translate(-50%, -60px) rotate(0deg) scale(1.25)' : `translateX(-50%) rotate(${t * 70}deg) translateY(${Math.abs(t) * 30}px)`,
                zIndex: isPicked ? 40 : i, transformOrigin: '50% 160%', opacity: picked !== null && !isPicked ? 0.35 : 1,
              }}>
              <span className={`gp-card-inner relative block size-full ${isPicked && revealed ? 'gp-flipped' : ''}`}>
                <span className="gp-card-side gp-card-back absolute inset-0 rounded-xl border-[3px] border-white shadow-lg" />
                {isPicked && revealed && <span className="gp-card-side gp-card-front absolute inset-0"><CardFace c={revealed} size="sm" /></span>}
              </span>
            </button>
          );
        })}
      </div>
      {err && <p className="text-center text-sm font-semibold text-status-danger" role="alert">{err}</p>}
    </div>
  );
}

function History({ s }: { s: GameStateResponse }) {
  if (s.tarot.draws.length < 2) return null;
  return (
    <section className={gpCard} aria-labelledby="gp-tarot-history">
      <h2 id="gp-tarot-history" className="gp-head text-xl font-bold">Lịch sử bốc bài</h2>
      <ul className="mt-2 divide-y divide-[var(--gp-line)] text-sm">
        {s.tarot.draws.map((d) => {
          const c = tarotCard(d.cardId);
          return (
            <li key={`${d.drawnOn}-${d.grantedOn}-${d.cardId}`} className="flex items-center gap-2 py-1.5">
              <span className="text-xl" aria-hidden="true">{c.symbol}</span>
              <span className="flex-1"><b>{c.name}</b> · {topicOf(d.topic).emoji} {topicOf(d.topic).name} · {d.reward ? `${BUFF_INFO[d.reward].emoji} ${BUFF_INFO[d.reward].name}` : '💌 Lời chúc'}</span>
              <span className="text-[var(--gp-muted)]">{formatDateVi(d.drawnOn)}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Collection({ s }: { s: GameStateResponse }) {
  const owned = s.tarot.collection;
  const count = Object.keys(owned).length;
  return (
    <section className={gpCard} aria-labelledby="gp-collection">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="gp-collection" className="gp-head text-xl font-bold">Bộ sưu tập {count}/{TAROT_CARDS.length}</h2>
        {count >= TAROT_CARDS.length && <span className="flex items-center gap-1 rounded-full bg-status-warning-soft px-3 py-0.5 text-sm font-bold text-status-warning"><Medal className="size-4" weight="fill" aria-hidden="true" /> Chủ bài</span>}
      </div>
      <ul className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-11">
        {TAROT_CARDS.map((c) => (
          <li key={c.id} className="aspect-[2/3]" title={owned[c.id] !== undefined ? `${c.name}: ${c.fortune}` : 'Chưa mở khóa'}>
            {owned[c.id] !== undefined ? <CardFace c={c} size="sm" /> : (
              <span className="flex size-full items-center justify-center rounded-2xl border-2 border-dashed border-[var(--gp-line)] bg-[var(--gp-soft)] text-2xl opacity-60" aria-label={`Lá ${c.roman} chưa mở khóa`}>?</span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Tab "Tarot" (đợt 2, owner 2026-12-02): topic → card → reading + buff or wish. Private to the player. */
export function TarotTab({ s }: { s: GameStateResponse }) {
  const [justDrew, setJustDrew] = React.useState(false);
  // Keeps the deck on screen after the ticket is used, until the picked card has flipped.
  const [drawing, setDrawing] = React.useState<string | null>(null);
  const last = s.tarot.draws[0];
  const ticket = s.tarot.ticket;
  const deckKey = ticket?.grantedOn ?? drawing;
  return (
    <div className="space-y-4">
      <NoelPanel s={s} />
      <Streak s={s} />
      <section className={gpCard} aria-labelledby="gp-draw">
        <h2 id="gp-draw" className="gp-head text-xl font-bold">Bói Tarot</h2>
        {deckKey ? (
          <div className="mt-2">
            <Deck key={deckKey} s={s} onStart={() => setDrawing(ticket?.grantedOn ?? 'drawing')} onDrawn={() => { setDrawing(null); setJustDrew(true); }} />
          </div>
        ) : last ? (
          <div className="mt-3">
            {justDrew && <p className="gp-head mb-2 text-lg font-bold text-[var(--gp-accent-dark)]">Lá của bạn đây ✨</p>}
            <DrawResult d={last} />
            <p className="mt-3 text-sm text-[var(--gp-muted)]">Hết lượt rồi. Vào TTM đủ chuỗi {s.tarot.streakDays} ngày để bói tiếp.</p>
          </div>
        ) : (
          <p className="mt-2 text-[var(--gp-muted)]">Bạn chưa có lượt bói. Vào TTM {s.tarot.streakDays} ngày làm việc liên tiếp nhé!</p>
        )}
      </section>
      <Buffs s={s} />
      <History s={s} />
      <Collection s={s} />
    </div>
  );
}
