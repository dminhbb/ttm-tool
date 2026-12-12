import { maxLevel, type GameConfig } from './config';
import { canBeAvatar, isHome } from './engine';
import type { Pet, PlayerState } from './types';

export type AvatarView =
  | { kind: 'pet'; pet: Pet; level: number; mood: 'happy' | 'hungry'; legendary: boolean }
  | { kind: 'original'; away: boolean };

/** AV-01..AV-05: the equipped pet if it is home or frozen, else the newest pet at home (then the newest frozen), else the original photo
 * (with a "đi vắng" note when a pet ran away). "Dùng ảnh gốc" always wins. */
export function resolveAvatar(player: PlayerState | undefined, config: GameConfig): AvatarView {
  if (!player) return { kind: 'original', away: false };
  if (player.useOriginalAvatar) return { kind: 'original', away: false };
  const eligible = player.pets.filter(canBeAvatar).sort((a, b) => b.seq - a.seq);
  const pet = eligible.find((p) => p.id === player.equippedPetId) ?? eligible.find(isHome) ?? eligible[0];
  if (!pet) return { kind: 'original', away: player.pets.some((p) => p.status === 'away') };
  const level = pet.level;
  return { kind: 'pet', pet, level, mood: pet.status === 'hungry' ? 'hungry' : 'happy', legendary: level >= maxLevel(config) };
}
