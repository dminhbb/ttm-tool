'use client';

import * as React from 'react';
import { DEFAULT_CONFIG as C } from '@/modules/game/domain/config';
import { eggBlockReason, needsFood } from '@/modules/game/domain/engine';
import type { GameStateResponse } from '@/modules/game/contract';

export type GocPetTab = 'chuong' | 'tarot' | 'feed' | 'zoo';

function Check({ done, children }: { done: boolean; children: React.ReactNode }) {
  return (
    <li className={`flex items-center gap-2 rounded-2xl px-3 py-1.5 text-sm font-semibold ${done ? 'bg-status-success-soft text-status-success' : 'bg-[var(--gp-soft)]'}`}>
      <span aria-hidden="true" className={`flex size-5 shrink-0 items-center justify-center rounded-full text-xs text-white ${done ? 'bg-status-success' : 'border-2 border-[var(--gp-line)] bg-white'}`}>{done ? '✓' : ''}</span>
      <span>{children}</span>
      <span className="sr-only">{done ? '(xong)' : '(chưa xong)'}</span>
    </li>
  );
}

/** v0.3 "Hôm nay của bạn": what counts today and the single next thing to do. */
export function TodayCard({ s, onGo }: { s: GameStateResponse; onGo: (tab: GocPetTab) => void }) {
  const home = s.pets.filter((p) => needsFood(p, C));
  const fed = home.filter((p) => p.lastFedDate === s.today).length;
  const egg = s.egg;
  const left = Math.max(0, C.validMinutes - s.minutesToday);
  const free = eggBlockReason({ pets: s.pets, egg: null }, C) === null;

  let next: { text: string; cta?: string; tab?: GocPetTab } = { text: 'Xong việc hôm nay rồi 🎉. Mai quay lại nhé!' };
  if (!s.isWorkday) next = { text: 'Hôm nay nghỉ, trứng và pet đang ngủ 💤. Hẹn ngày làm việc tới!' };
  else if (!egg && free && s.pets.length === 0) next = { text: 'Ấp quả trứng đầu tiên của bạn nào!', cta: 'Đến Lồng ấp 🥚' };
  else if (egg?.status === 'spoiled') next = { text: 'Trứng thối rồi 🥚💨. Ấp quả mới ngay được!', cta: 'Ấp quả mới' };
  else if (!s.validToday) next = { text: `Dùng TTM thêm ${left} phút nữa${egg ? ' để trứng nứt thêm' : ''}${home.length ? `${egg ? ' và' : ' để'} pet có cơm ăn` : ''}. Cứ làm việc như bình thường là được.` };
  else if (fed < home.length) next = { text: 'Pet đã có phần ăn hôm nay. Cho bé ăn nhé (quên cũng không sao, cuối ngày bé tự ăn).', cta: 'Cho ăn 🍖' };
  else if (!egg && free) next = { text: 'Bộ sưu tập còn chỗ, ấp thêm một quả trứng nhé!', cta: 'Ấp trứng 🥚' };
  if (s.incomingPairRequests > 0) next = { text: `Có ${s.incomingPairRequests} lời mời ghép đôi pet đang chờ bạn trả lời.`, cta: 'Xem lời mời 💌', tab: 'zoo' };
  // Christmas gifts come before a normal task: they only last until the end of the event.
  if (s.noel.ticket && s.noel.open) next = { text: 'Bạn có 1 lượt quay quà Noel! Biết đâu trúng xe tuần lộc.', cta: 'Quay quà 🎁', tab: 'tarot' };
  if (s.noel.prize) next = { text: 'Bạn vừa trúng quà Noel! Chọn bé để gắn nhé.', cta: 'Gắn quà Noel 🎅', tab: 'tarot' };
  // A Tarot ticket comes first: it is a reward and takes only a minute.
  if (s.tarot.ticket) next = { text: 'Bạn có 1 lượt bói Tarot! Chọn chủ đề rồi bốc 1 lá nhé.', cta: 'Bốc bài 🔮', tab: 'tarot' };
  const streakText = s.tarot.ticket ? `${s.tarot.streakDays}/${s.tarot.streakDays}, có lượt bói` : `${s.tarot.streak}/${s.tarot.streakDays}`;

  return (
    <section className="mb-4 rounded-3xl border-[3px] border-[var(--gp-accent)]/40 bg-white p-4" aria-labelledby="gp-today">
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <div className="flex-1">
          <h2 id="gp-today" className="gp-head text-xl font-bold">Hôm nay của bạn</h2>
          <p className="mt-0.5 text-base">👉 {next.text}</p>
          {next.cta && <button type="button" onClick={() => onGo(next.tab ?? 'chuong')} className="mt-2 rounded-xl bg-[var(--gp-accent)] px-4 py-2 text-sm font-bold text-white hover:bg-[var(--gp-accent-dark)]">{next.cta}</button>}
        </div>
        <ul className="grid gap-1.5 md:w-80">
          <Check done={s.validToday}>⏱️ Dùng TTM {Math.min(s.minutesToday, C.validMinutes)}/{C.validMinutes} phút</Check>
          {egg?.status === 'incubating' && <Check done={egg.lastCreditedDate === s.today}>🥚 Trứng ngày {egg.validDays}/{C.hatchDays}</Check>}
          {home.length > 0 && <Check done={fed === home.length}>🍖 Cho pet ăn {fed}/{home.length}</Check>}
          <Check done={s.tarot.ticket !== null}>🔥 Chuỗi vào TTM {streakText}</Check>
          {s.noel.open && <Check done={s.noel.ticket !== null || s.noel.prize !== null}>🎅 Chuỗi quà Noel {s.noel.ticket || s.noel.prize ? 'có lượt quay' : `${s.noel.streak}/${s.noel.streakDays}`}</Check>}
        </ul>
      </div>
    </section>
  );
}
