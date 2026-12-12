import { DEFAULT_CONFIG } from '@/modules/game/domain/config';
import { NOEL_ITEM_INFO } from '@/modules/game/domain/noel';
import { displayName, levelName } from '@/modules/game/domain/species';
import { BUFF_INFO } from '@/modules/game/domain/tarot';
import type { GameUiEvent, PetView } from '@/modules/game/contract';

export function petLabel(p: Pick<PetView, 'name' | 'species' | 'variant'>): string {
  const kind = displayName(p.species, p.variant);
  return p.name === kind ? `Bé ${kind}` : `Bé ${p.name} (${kind})`;
}

/** Toast text for an event of the signed-in player (null = no toast; hatches get the big show instead). */
export function eventToast(e: GameUiEvent): string | null {
  switch (e.type) {
    case 'day_valid': return `🎉 Đủ ${DEFAULT_CONFIG.validMinutes} phút rồi! Hôm nay xong việc với Góc Pet`;
    case 'egg_started': return `🥚 Bắt đầu ấp! Mỗi ngày làm việc dùng TTM đủ ${DEFAULT_CONFIG.validMinutes} phút nhé`;
    case 'egg_spoiled': return `🥚💨 Ối, trứng thối rồi (bộ sưu tập: ${e.rottenEggs} quả). Ấp quả mới nhé!`;
    case 'egg_shielded': return '🛡️ Khiên trứng đã cứu quả trứng của bạn!';
    case 'level_up': return `✨ ${petLabel(e.pet)} đã tiến hóa lên Lv${e.level} ${levelName(e.level)}!`;
    case 'pet_frozen': return `🧊 ${petLabel(e.pet)} đã được đóng băng. Giờ bạn ấp trứng mới được rồi!`;
    case 'pet_unfrozen': return `☀️ ${petLabel(e.pet)} đã rã băng, nuôi tiếp bé nhé!`;
    case 'pet_hungry': return `😢 ${petLabel(e.pet)} đang đói và chuỗi lên level về 0. Hôm nay dùng TTM đủ ${DEFAULT_CONFIG.validMinutes} phút nhé`;
    case 'pet_away': return `🎒 ${petLabel(e.pet)} đã bỏ nhà đi tìm chủ chăm hơn!`;
    case 'pet_returned': return `🏠 ${petLabel(e.pet)} đã về nhà!`;
    case 'pet_dead': return `🌈 ${petLabel(e.pet)} đã lên thiên đường pet`;
    case 'tarot_ticket': return '🔮 Bạn nhận được 1 lượt bói Tarot! Vào Góc Pet → Tarot để bốc bài';
    case 'noel_ticket': return '🎁 Bạn nhận được 1 lượt quay quà Noel! Vào Góc Pet → Tarot để quay';
    case 'noel_drawn':
      if (e.item === null) return '🍀 Chúc bạn may mắn lần sau! Vào TTM đều để có thêm lượt quay nhé';
      return e.outcome === 'pending'
        ? `🎉 Bạn trúng ${NOEL_ITEM_INFO[e.item].emoji} ${NOEL_ITEM_INFO[e.item].name}! Chọn bé để gắn nhé`
        : `${NOEL_ITEM_INFO[e.item].emoji} Bạn trúng ${NOEL_ITEM_INFO[e.item].name} nhưng bé nào cũng có rồi nên bỏ qua`;
    case 'noel_expired': return '🎄 Mùa Noel đã hết, đồ Noel của các bé đã biến mất. Hẹn Noel sau!';
    case 'pet_born': return e.gifted
      ? `🍼 Cặp đôi của bạn vừa sinh ${petLabel(e.pet)}, bé về với chủ của bạn đời`
      : `🍼 Cặp đôi của bạn vừa sinh ${petLabel(e.pet)}! Bé đang ngủ đông trong bộ sưu tập, rã băng khi bạn rảnh nhé`;
    case 'pair_birth_skipped': return '🍼 Đến kỳ sinh pet con nhưng cả hai bộ sưu tập đều đủ 5 pet nên lần này chưa có bé mới';
    case 'buff_expired': return `⌛ ${BUFF_INFO[e.buff].emoji} ${BUFF_INFO[e.buff].name} đã hết hạn`;
    default: return null;
  }
}

/** Events that change what an avatar shows, so cached avatars must be refetched. */
export function changesAvatar(e: GameUiEvent): boolean {
  return e.type === 'hatch' || e.type === 'level_up' || e.type === 'pet_hungry' || e.type === 'pet_away' || e.type === 'pet_returned' || e.type === 'pet_dead'
    || e.type === 'pet_frozen' || e.type === 'pet_unfrozen';
}
