'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';
import { useGame } from './GameProvider';
import { PetArt } from './PetArt';

export interface UserAvatarProps {
  /** TTM user id. Without it (or while the game is off) the fallback is shown. */
  userId?: number | null;
  /** Square size in px. */
  size: number;
  /** What the screen showed before the game (Baby icon, initials...). Also used when the user has no pet. */
  fallback: React.ReactNode;
  className?: string;
  title?: string;
}

/** AV-02: one avatar for every place TTM shows a person. Shows the user's pet (level 5 with a gold ring,
 * hungry pets look sad), or the screen's own fallback; a "📝" badge when the pet ran away. */
export function UserAvatar({ userId, size, fallback, className, title }: UserAvatarProps) {
  const game = useGame();
  const enabled = game?.enabled === true;
  const id = typeof userId === 'number' ? userId : null;
  const requestAvatar = game?.requestAvatar;
  React.useEffect(() => {
    if (enabled && id !== null && requestAvatar) requestAvatar(id);
  }, [enabled, id, requestAvatar]);

  const view = enabled && id !== null ? game?.avatarOf(id) : undefined;
  const box = { width: size, height: size };

  if (view?.kind === 'pet') {
    return (
      <span
        className={cn('relative inline-flex shrink-0 overflow-hidden rounded-full border-2 bg-[var(--gp-soft)]', view.legendary ? 'border-[var(--gp-gold)] gp-gold-glow' : view.mood === 'hungry' ? 'border-status-danger' : 'border-[var(--gp-line)]', className)}
        style={box}
        title={title ?? view.petName}
      >
        <PetArt species={view.species} variant={view.variant} level={view.level} mood={view.mood} crop className="h-full w-full" label={`Avatar: ${view.petName}`} />
      </span>
    );
  }
  return (
    <span className={cn('relative inline-flex shrink-0', className)} title={title}>
      {fallback}
      {view?.kind === 'original' && view.away && (
        <span aria-label="Pet đang đi vắng" className="absolute -right-1 -bottom-1 rounded-full bg-white px-0.5 text-xs leading-none shadow">📝</span>
      )}
    </span>
  );
}
