'use client';

import * as React from 'react';
import { X } from '@phosphor-icons/react';
import { DEFAULT_CONFIG as C } from '@/modules/game/domain/config';
import { EggArt, PetArt } from '../PetArt';

export const GUIDE_SEEN_KEY = 'ttm-game-pet:guide-seen';

const STEPS: Array<{ art: React.ReactNode; title: string; text: string }> = [
  { art: <span className="text-5xl" aria-hidden="true">⏱️</span>, title: `Mỗi ngày làm việc, dùng TTM đủ ${C.validMinutes} phút`, text: 'Cộng dồn cả ngày. Vòng tròn trên thanh tiêu đề đầy là xong. Chỉ đếm số phút, không ghi nội dung bạn làm.' },
  { art: <EggArt cracks={3} className="size-16" label="" />, title: `Ấp trứng ${C.hatchDays} ngày liền`, text: `Mỗi ngày đủ ${C.validMinutes} phút, trứng nứt thêm một vết, đủ 3 vết là nở. Lỡ 1 ngày làm việc là trứng thối 🥚💨, ấp lại quả mới. Cuối tuần, ngày lễ không tính.` },
  { art: <span className="text-5xl" aria-hidden="true">🎁</span>, title: 'Nở ra con gì? Bí mật!', text: 'Một trong 12 con giáp, mỗi con có nhiều loại. Bé thành avatar của bạn và cả phòng đều biết bạn ấp ra con gì 😏' },
  { art: <PetArt species="pig" variant="hong" level={3} className="size-16" label="" />, title: 'Nuôi bé qua 5 level', text: `Cho bé ăn nhiều ngày làm việc liên tiếp để lên level: ${C.levelUpDays.join('/')} ngày để lên Lv2/3/4/5. Lỡ 1 ngày thì chuỗi về 0 và bé đói, 2 ngày bé bỏ nhà đi, lần sau nữa là bé… tèo 🌈` },
  { art: <span className="text-5xl" aria-hidden="true">🧊</span>, title: `Bé đạt Lv${C.freezeMinLevel}? Đóng băng để ấp bé mới`, text: `Mỗi lúc chỉ nuôi 1 bé. Bé từ Lv${C.freezeMinLevel} có thể đóng băng (không cần ăn, không đi dạo) để bạn ấp trứng mới. Bé Lv5 không cần ăn nữa. Sưu tập tối đa ${C.maxPets} bé.` },
  { art: <span className="text-5xl" aria-hidden="true">🔮</span>, title: `Vào TTM ${C.tarotStreakDays} ngày liền: bói Tarot`, text: `Chỉ cần đăng nhập, không cần đủ ${C.validMinutes} phút. Chọn chủ đề (tình cảm, sự nghiệp, tài lộc, sức khỏe), bốc 1 lá để nghe lời bói. Có lúc kèm lộc 🍖 🛡️ 🍀, có lúc là một lời chúc.` },
];

export function HowToPlay({ onClose }: { onClose: () => void }) {
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => { ref.current?.focus(); }, []);
  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center bg-[var(--gp-dark)]/60 p-3">
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Cách chơi Góc Pet" onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}
        className="gp-page relative max-h-[95vh] w-full max-w-xl overflow-y-auto rounded-3xl bg-[var(--gp-bg)] p-5 text-[var(--gp-ink)] shadow-2xl outline-none">
        <button type="button" onClick={onClose} className="absolute top-3 right-3 rounded-full p-1.5 hover:bg-white" aria-label="Đóng"><X className="size-4" weight="bold" aria-hidden="true" /></button>
        <h2 className="gp-head text-2xl font-extrabold">Chào mừng đến Góc Pet 🐾</h2>
        <p className="text-sm text-[var(--gp-muted)]">Chỉ cần dùng TTM như mọi ngày. Đây là cách chơi:</p>
        <ol className="mt-4 space-y-3">
          {STEPS.map((step, i) => (
            <li key={step.title} className="flex items-center gap-3 rounded-2xl bg-white p-3">
              <span className="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-[var(--gp-soft)]">{step.art}</span>
              <span>
                <span className="gp-head block text-lg leading-tight font-bold">{i + 1}. {step.title}</span>
                <span className="block text-sm text-[var(--gp-muted)]">{step.text}</span>
              </span>
            </li>
          ))}
        </ol>
        <button type="button" onClick={onClose} className="gp-head mt-4 w-full rounded-xl bg-[var(--gp-accent)] py-3 text-lg font-bold text-white hover:bg-[var(--gp-accent-dark)]">Đã hiểu, chơi thôi!</button>
      </div>
    </div>
  );
}
