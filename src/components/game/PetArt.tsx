'use client';

import * as React from 'react';
import { displayName, levelName } from '@/modules/game/domain/species';
import type { NoelItem, Species, Variant } from '@/modules/game/contract';
import { eggSvg, petSvg } from './pet-art-svg';

export interface PetArtProps {
  species: Species;
  variant: Variant;
  level: number;
  mood?: 'happy' | 'hungry';
  crop?: boolean;
  className?: string;
  /** Accessible label; defaults to name + level. Pass '' to hide it from screen readers. */
  label?: string;
  /** Christmas accessories worn by the pet (REQ-20261209-01). */
  noelItems?: readonly NoelItem[];
}

/** Pet drawing (SVG built from constants only, see pet-art-svg.ts). Hungry pets are paler with a tear. */
export function PetArt({ species, variant, level, mood = 'happy', crop = false, className = '', label, noelItems }: PetArtProps) {
  const itemsKey = (noelItems ?? []).join(',');
  const svg = React.useMemo(
    () => petSvg({ species, variant, level, crop, noelItems: itemsKey ? (itemsKey.split(',') as NoelItem[]) : undefined }),
    [species, variant, level, crop, itemsKey],
  );
  const aria = label ?? `${displayName(species, variant)}, level ${level} ${levelName(level)}${mood === 'hungry' ? ', đang đói' : ''}`;
  const a11y = aria ? { role: 'img', 'aria-label': aria } : { 'aria-hidden': true };
  return (
    <span className={`relative block ${className}`} {...a11y}>
      <span className={`gp-art block h-full w-full ${mood === 'hungry' ? 'gp-hungry' : ''}`} dangerouslySetInnerHTML={{ __html: svg }} />
      {mood === 'hungry' && !crop && <span aria-hidden="true" className="absolute top-[8%] right-[12%] text-[1.1em]">😢</span>}
    </span>
  );
}

export interface EggArtProps {
  cracks: number;
  spoiled?: boolean;
  hatchDays?: number;
  className?: string;
  label?: string;
}

export function EggArt({ cracks, spoiled = false, hatchDays = 5, className = '', label }: EggArtProps) {
  const svg = React.useMemo(() => eggSvg({ cracks, spoiled, hatchDays }), [cracks, spoiled, hatchDays]);
  const aria = label ?? (spoiled ? 'Trứng thối' : `Quả trứng, ngày ${cracks}/${hatchDays}`);
  const a11y = aria ? { role: 'img', 'aria-label': aria } : { 'aria-hidden': true };
  return <span className={`gp-art block ${className}`} {...a11y} dangerouslySetInnerHTML={{ __html: svg }} />;
}
