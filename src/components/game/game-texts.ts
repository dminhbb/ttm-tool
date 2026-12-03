import { displayName } from '@/modules/game/domain/species';
import { BUFF_INFO } from '@/modules/game/domain/tarot';
import type { GameUiEvent, PetView } from '@/modules/game/contract';

export function petLabel(p: Pick<PetView, 'name' | 'species' | 'variant'>): string {
  const kind = displayName(p.species, p.variant);
  return p.name === kind ? `Bé ${kind}` : `Bé ${p.name} (${kind})`;
}

/** Toast text for an event of the signed-in player (null = no toast; hatches get the big show instead). */
export function eventToast(e: GameUiEvent): string | null {
  switch (e.type) {
    case 'day_valid': return '🎉 Đủ 10 phút rồi! Hôm nay xong việc với Góc Pet';
    case 'egg_started': return '🥚 Bắt đầu ấp! Mỗi ngày làm việc dùng TTM đủ 10 phút nhé';
    case 'egg_spoiled': return `🥚💨 Ối, trứng thối rồi (bộ sưu tập: ${e.rottenEggs} quả). Ấp quả mới nhé!`;
    case 'egg_shielded': return '🛡️ Khiên trứng đã cứu quả trứng của bạn!';
    case 'level_up': return `✨ ${petLabel(e.pet)} đã tiến hóa lên level ${e.level}!`;
    case 'pet_hungry': return `😢 ${petLabel(e.pet)} đang đói. Hôm nay dùng TTM đủ 10 phút nhé`;
    case 'pet_away': return `🎒 ${petLabel(e.pet)} đã bỏ nhà đi tìm chủ chăm hơn!`;
    case 'pet_returned': return `🏠 ${petLabel(e.pet)} đã về nhà!`;
    case 'pet_dead': return `🌈 ${petLabel(e.pet)} đã lên thiên đường pet`;
    case 'tarot_ticket': return '🔮 Bạn nhận được 1 lượt bói Tarot! Vào Góc Pet → Tarot để bốc bài';
    case 'buff_expired': return `⌛ ${BUFF_INFO[e.buff].emoji} ${BUFF_INFO[e.buff].name} đã hết hạn`;
    default: return null;
  }
}

/** Events that change what an avatar shows, so cached avatars must be refetched. */
export function changesAvatar(e: GameUiEvent): boolean {
  return e.type === 'hatch' || e.type === 'level_up' || e.type === 'pet_hungry' || e.type === 'pet_away' || e.type === 'pet_returned' || e.type === 'pet_dead';
}
