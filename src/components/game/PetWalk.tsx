'use client';

import * as React from 'react';
import { DEFAULT_CONFIG as C } from '@/modules/game/domain/config';
import { isMaxLevel } from '@/modules/game/domain/engine';
import { createRng } from '@/modules/game/domain/rng';
import { tarotCard } from '@/modules/game/domain/tarot';
import { tarotReading } from '@/modules/game/domain/tarot-readings';
import type { GameStateResponse, Pet } from '@/modules/game/contract';
import { useGame } from './GameProvider';
import { PetArt } from './PetArt';

const TALK_MS = 5000;

function linesFor(pet: Pet, s: GameStateResponse): string[] {
  const lines: string[] = [];
  if (isMaxLevel(pet, C)) lines.push('Mình đã là Huyền thoại rồi, không cần ăn nữa nè ✨');
  else if (!s.isWorkday) lines.push('Hôm nay nghỉ, cho mình ngủ nướng nha 💤');
  else if (pet.status === 'hungry') lines.push(`Đói quá… hôm nay dùng tool đủ ${C.validMinutes} phút cho mình ăn nha 😢`);
  else if (pet.lastFedDate === s.today) lines.push('No căng bụng rồi! Cảm ơn bạn 💕');
  else if (pet.foodDate === s.today) lines.push('Có phần ăn rồi kìa! Vào Góc Pet cho mình ăn nha 🍖');
  else lines.push(`Còn ${Math.max(1, C.validMinutes - s.minutesToday)} phút nữa là mình có cơm ăn! ⏱️`);
  if (s.tarot.ticket) lines.push('Bạn đang có lượt bói Tarot đó, bốc đi! 🔮');
  const last = s.tarot.draws[0];
  if (last) lines.push(`Lá ${tarotCard(last.cardId).name} bảo: “${tarotReading(last.cardId, last.topic)}”`);
  lines.push('Đi dạo cùng bạn vui ghê 🐾');
  return lines;
}

/**
 * "Dắt pet đi dạo" (BRD 5.2c): the player's pets at home (never frozen ones, PT-22) stroll along the bottom of every TTM screen, the avatar pet
 * first. A hungry pet sits still and speaks up once by itself. Click a pet to hear it. Off via the Chuồng switch.
 */
export function PetWalk({ className = '' }: { className?: string }) {
  const game = useGame();
  const [talk, setTalk] = React.useState<{ petId: string; text: string } | null>(null);
  const turn = React.useRef(new Map<string, number>());
  const spoken = React.useRef(new Set<string>());
  const s = game?.state ?? null;
  const on = game?.enabled === true && game.walkOn && s !== null;

  const pets = React.useMemo(() => (s ? s.pets.filter((p) => p.status === 'healthy' || p.status === 'hungry').sort((a, b) => {
    if (a.id === s.equippedPetId) return -1;
    if (b.id === s.equippedPetId) return 1;
    return a.seq - b.seq;
  }) : []), [s]);

  // A hungry pet speaks once per day by itself, so the player notices.
  const hungry = pets.find((p) => p.status === 'hungry');
  const hungryKey = hungry && s ? `${hungry.id}|${s.today}` : null;
  React.useEffect(() => {
    if (!on || !hungry || !s || !hungryKey || spoken.current.has(hungryKey)) return;
    spoken.current.add(hungryKey);
    void Promise.resolve().then(() => setTalk({ petId: hungry.id, text: linesFor(hungry, s)[0] }));
  }, [on, hungry, hungryKey, s]);

  React.useEffect(() => {
    if (!talk) return undefined;
    const id = window.setTimeout(() => setTalk(null), TALK_MS);
    return () => window.clearTimeout(id);
  }, [talk]);

  if (!on || !s || pets.length === 0) return null;

  const say = (pet: Pet) => {
    const lines = linesFor(pet, s);
    const n = turn.current.get(pet.id) ?? 0;
    turn.current.set(pet.id, n + 1);
    setTalk({ petId: pet.id, text: lines[n % lines.length] });
  };

  return (
    <div className={`pointer-events-none fixed right-0 bottom-0 left-0 z-30 h-24 ${className}`} aria-label="Pet đi dạo cùng bạn">
      {pets.map((pet, i) => {
        const rng = createRng(`walk|${pet.id}`);
        const isHungry = pet.status === 'hungry';
        const duration = 24 + Math.round(rng() * 14);
        const delay = `-${Math.round(rng() * duration) + i * 3}s`;
        const speaking = talk?.petId === pet.id;
        // A pet stops walking while it talks, so the bubble can be read.
        const anim = { animationDuration: `${duration}s`, animationDelay: delay, animationPlayState: speaking ? 'paused' : 'running' } as const;
        return (
          <div key={pet.id} className={`absolute bottom-1 ${isHungry ? '' : 'gp-stroll'}`} style={{ left: `${8 + i * 14}%`, ...(isHungry ? {} : anim) }}>
            {speaking && (
              <p role="status" className="gp-pop absolute bottom-full left-1/2 mb-1 w-56 -translate-x-1/2 rounded-2xl border-2 border-[var(--gp-line)] bg-white px-3 py-2 text-xs font-semibold text-[var(--gp-ink)] shadow-lg">
                <b>{pet.name}:</b> {talk.text}
              </p>
            )}
            <button type="button" onClick={() => say(pet)} title={pet.name} aria-label={`Pet đi dạo: ${pet.name}. Bấm để nói chuyện`}
              className="pointer-events-auto relative block size-[72px]">
              <span className={`block size-full ${isHungry ? '' : 'gp-face'}`} style={isHungry ? undefined : anim}>
                <span className={`block size-full ${isHungry ? '' : 'gp-bob'}`}>
                  <PetArt species={pet.species} variant={pet.variant} level={pet.level} mood={isHungry ? 'hungry' : 'happy'} noelItems={pet.noelItems} className="size-full drop-shadow" label="" />
                </span>
              </span>
              {isHungry && <span className="absolute -top-1 right-0 text-lg" aria-hidden="true">😢</span>}
            </button>
          </div>
        );
      })}
    </div>
  );
}
