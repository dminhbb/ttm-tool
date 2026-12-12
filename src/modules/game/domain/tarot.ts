import type { BuffType } from './types';

export interface TarotCard {
  id: number;
  roman: string;
  name: string;
  viName: string;
  symbol: string;
  fortune: string;
  reward: BuffType;
}

/** 22 Major Arcana (BRD 4.1.4). Fortunes are always positive and office-flavoured. */
export const TAROT_CARDS: TarotCard[] = [
  { id: 0, roman: '0', name: 'The Fool', viName: 'Chàng Khờ', symbol: '🎒', reward: 'meat', fortune: 'Cứ thử cách mới đi, bước đầu vụng về cũng là bước đầu.' },
  { id: 1, roman: 'I', name: 'The Magician', viName: 'Nhà Ảo Thuật', symbol: '🪄', reward: 'clover', fortune: 'Bạn có đủ công cụ trong tay rồi, chỉ cần bấm "Bắt đầu".' },
  { id: 2, roman: 'II', name: 'The High Priestess', viName: 'Nữ Tư Tế', symbol: '📜', reward: 'clover', fortune: 'Đọc kỹ lại yêu cầu, câu trả lời nằm ở dòng bạn hay lướt qua.' },
  { id: 3, roman: 'III', name: 'The Empress', viName: 'Nữ Hoàng', symbol: '🌸', reward: 'meat', fortune: 'Hôm nay hợp chăm sóc: cho pet ăn, cho đồng đội một lời khen.' },
  { id: 4, roman: 'IV', name: 'The Emperor', viName: 'Hoàng Đế', symbol: '👑', reward: 'shield', fortune: 'Lên kế hoạch rõ ràng, mọi thứ sẽ vào nề nếp.' },
  { id: 5, roman: 'V', name: 'The Hierophant', viName: 'Giáo Hoàng', symbol: '📘', reward: 'shield', fortune: 'Làm đúng quy trình hôm nay, mai đỡ phải sửa.' },
  { id: 6, roman: 'VI', name: 'The Lovers', viName: 'Tình Nhân', symbol: '💞', reward: 'meat', fortune: 'Một cuộc phối hợp ăn ý đang chờ bạn.' },
  { id: 7, roman: 'VII', name: 'The Chariot', viName: 'Cỗ Xe', symbol: '🏎️', reward: 'meat', fortune: 'Tiến độ đang về phía bạn, giữ tay lái thật chắc.' },
  { id: 8, roman: 'VIII', name: 'Strength', viName: 'Sức Mạnh', symbol: '🦁', reward: 'meat', fortune: 'Bình tĩnh là sức mạnh. Deadline cũng phải nể.' },
  { id: 9, roman: 'IX', name: 'The Hermit', viName: 'Ẩn Sĩ', symbol: '🏮', reward: 'shield', fortune: 'Dành 25 phút tập trung không thông báo, bạn sẽ bất ngờ.' },
  { id: 10, roman: 'X', name: 'Wheel of Fortune', viName: 'Bánh Xe Số Phận', symbol: '🎡', reward: 'clover', fortune: 'Vận may đang quay về phía bạn.' },
  { id: 11, roman: 'XI', name: 'Justice', viName: 'Công Lý', symbol: '⚖️', reward: 'shield', fortune: 'Số liệu rõ ràng thì tranh luận ngắn hẳn.' },
  { id: 12, roman: 'XII', name: 'The Hanged Man', viName: 'Người Treo Ngược', symbol: '🙃', reward: 'shield', fortune: 'Thử nhìn vấn đề từ phía người dùng, lời giải sẽ hiện ra.' },
  { id: 13, roman: 'XIII', name: 'Death', viName: 'Tử Thần', symbol: '🦋', reward: 'shield', fortune: 'Một việc cũ khép lại để việc mới tốt hơn bắt đầu.' },
  { id: 14, roman: 'XIV', name: 'Temperance', viName: 'Tiết Độ', symbol: '🍵', reward: 'meat', fortune: 'Cân bằng giữa họp và làm, hôm nay bạn làm được.' },
  { id: 15, roman: 'XV', name: 'The Devil', viName: 'Ác Quỷ', symbol: '🍩', reward: 'meat', fortune: 'Cám dỗ ăn vặt đang gọi tên. Nhớ chia cho pet một miếng.' },
  { id: 16, roman: 'XVI', name: 'The Tower', viName: 'Tòa Tháp', symbol: '🗼', reward: 'shield', fortune: 'Có thể có thay đổi bất ngờ, chuẩn bị sẵn phương án B.' },
  { id: 17, roman: 'XVII', name: 'The Star', viName: 'Ngôi Sao', symbol: '⭐', reward: 'clover', fortune: 'Bạn đang là ngôi sao của nhóm, cứ tỏa sáng.' },
  { id: 18, roman: 'XVIII', name: 'The Moon', viName: 'Mặt Trăng', symbol: '🌙', reward: 'clover', fortune: 'Điều chưa rõ thì hỏi lại, đừng đoán.' },
  { id: 19, roman: 'XIX', name: 'The Sun', viName: 'Mặt Trời', symbol: '☀️', reward: 'meat', fortune: 'Ngày nắng đẹp, việc trôi chảy, pet no nê.' },
  { id: 20, roman: 'XX', name: 'Judgement', viName: 'Phán Xét', symbol: '📯', reward: 'clover', fortune: 'Nhìn lại một việc đã làm tốt và tự thưởng cho mình.' },
  { id: 21, roman: 'XXI', name: 'The World', viName: 'Thế Giới', symbol: '🌍', reward: 'clover', fortune: 'Một chặng đã hoàn thành. Ăn mừng nhỏ thôi rồi đi tiếp.' },
];

export function tarotCard(id: number): TarotCard {
  const card = TAROT_CARDS[id];
  if (!card) throw new Error(`Unknown tarot card ${id}`);
  return card;
}

export const BUFF_INFO: Record<BuffType, { emoji: string; name: string; effect: string }> = {
  meat: { emoji: '🍖', name: 'Lộc ăn', effect: 'Cộng 1 ngày vào chuỗi lên level của pet đang nuôi. Pet đang đói thì hết đói ngay.' },
  shield: { emoji: '🛡️', name: 'Khiên trứng', effect: 'Trứng gặp 1 ngày lỡ sẽ không ung (ngày đó không tính tiến độ).' },
  clover: { emoji: '🍀', name: 'Cỏ may mắn', effect: 'Lần nở kế tiếp may mắn hơn: ít rắn hơn, dễ ra rồng hơn 🤫' },
};
