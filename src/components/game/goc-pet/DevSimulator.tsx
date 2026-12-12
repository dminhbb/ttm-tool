'use client';

import * as React from 'react';
import { Flask } from '@phosphor-icons/react';
import { DEFAULT_CONFIG } from '@/modules/game/domain/config';
import { formatLongVi } from '@/modules/game/domain/dates';
import type { GameDevCommand, GameStateResponse } from '@/modules/game/contract';
import { useGame } from '../GameProvider';

const BUTTONS: Array<{ cmd: GameDevCommand; label: string; hint: string }> = [
  { cmd: { op: 'minutes', minutes: DEFAULT_CONFIG.validMinutes }, label: `⏱️ Dùng TTM ${DEFAULT_CONFIG.validMinutes} phút`, hint: `Như làm việc ${DEFAULT_CONFIG.validMinutes} phút` },
  { cmd: { op: 'endDay' }, label: '🌙 Kết thúc ngày', hint: 'Sang sáng ngày làm việc kế' },
  { cmd: { op: 'skipTomorrow' }, label: '😴 Ngày mai không vào', hint: 'Bỏ trọn 1 ngày làm việc' },
  { cmd: { op: 'almostHatch' }, label: '🥚 Trứng sắp nở', hint: 'Đặt trứng ở ngày áp chót' },
  { cmd: { op: 'almostLevel3' }, label: '🧊 Pet sắp Lv3', hint: 'Còn 1 ngày ăn là đóng băng được' },
  { cmd: { op: 'tarotTicket' }, label: '🔮 Có lượt Tarot', hint: 'Như vừa đủ 3 ngày đăng nhập' },
  { cmd: { op: 'noelTicket' }, label: '🎁 Có lượt quà Noel', hint: 'Cần ngày giả từ 10/12 đến 25/12' },
];

/** Local development only (GAME_STORE=memory, not a production build): tua ngày để thử luật chơi. */
export function DevSimulator({ s }: { s: GameStateResponse }) {
  const game = useGame();
  const [msg, setMsg] = React.useState<string | null>(null);
  if (!s.devTools || !game) return null;
  const run = async (cmd: GameDevCommand) => setMsg(await game.dev(cmd));
  return (
    <section aria-label="Mô phỏng ngày" className="mt-4 rounded-2xl border-2 border-dashed border-fb-border-strong bg-fb-surface p-3 text-fb-text-primary">
      <p className="flex items-center gap-2 text-sm font-bold"><Flask className="size-4 text-status-warning" aria-hidden="true" />Mô phỏng ngày · chỉ có ở môi trường dev, dữ liệu trong bộ nhớ</p>
      <p className="text-xs text-fb-text-secondary">Ngày giả: {formatLongVi(s.today)} · đã dùng {s.minutesToday} phút. Khởi động lại server là mất dữ liệu game.</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {BUTTONS.map((b) => (
          <button key={b.label} type="button" onClick={() => void run(b.cmd)} className="rounded-lg border border-fb-border bg-fb-surface-muted px-3 py-1.5 text-left text-sm font-semibold hover:bg-fb-control">
            {b.label}<span className="block text-xs font-normal text-fb-text-secondary">{b.hint}</span>
          </button>
        ))}
        <button type="button" onClick={() => { if (window.confirm('Xoá game của bạn và chơi lại từ đầu?')) void run({ op: 'reset' }); }} className="rounded-lg bg-status-danger/30 px-3 py-1.5 text-sm font-semibold hover:bg-status-danger/50">Chơi lại từ đầu</button>
      </div>
      {msg && <p className="mt-1 text-xs text-status-danger" role="alert">{msg}</p>}
    </section>
  );
}
