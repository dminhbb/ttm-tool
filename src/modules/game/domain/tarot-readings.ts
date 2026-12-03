/**
 * Tarot readings by topic (REQ-20261201-01 đợt 2, owner 2026-12-02: bói theo chủ đề Tình cảm / Sự nghiệp /
 * Tài lộc / Sức khỏe). Always positive and office-flavoured: a fun nudge, never a real prediction.
 */
export type TarotTopic = 'love' | 'career' | 'money' | 'health';

export const TAROT_TOPICS: Array<{ id: TarotTopic; emoji: string; name: string }> = [
  { id: 'love', emoji: '💞', name: 'Tình cảm' },
  { id: 'career', emoji: '💼', name: 'Sự nghiệp' },
  { id: 'money', emoji: '💰', name: 'Tài lộc' },
  { id: 'health', emoji: '🌿', name: 'Sức khỏe' },
];

/** Card id (0..21) -> one reading per topic. */
export const TAROT_READINGS: Record<number, Record<TarotTopic, string>> = {
  0: {
    love: 'Cứ mở lời trước đi, ngại ngùng một chút cũng là một phần dễ thương.',
    career: 'Một việc mới lạ đang gõ cửa. Nhận đi, vừa làm vừa học cũng được.',
    money: 'Đừng ném tiền theo cảm hứng. Thử cái mới thì bắt đầu nhỏ thôi.',
    health: 'Ra khỏi ghế đi bộ vài vòng. Cơ thể bạn đang muốn đi phiêu lưu.',
  },
  1: {
    love: 'Bạn có duyên ăn nói hôm nay. Một tin nhắn đúng lúc sẽ làm ai đó cười.',
    career: 'Bạn đã có đủ công cụ trong tay. Bắt tay làm là việc chạy ngay.',
    money: 'Một kỹ năng của bạn có thể ra tiền. Đừng để nó ngủ quên.',
    health: 'Tự lên một lịch nhỏ cho bản thân: nước, giãn cơ, ngủ đủ.',
  },
  2: {
    love: 'Lắng nghe nhiều hơn nói. Điều người ấy cần nằm ở câu họ nói nhỏ nhất.',
    career: 'Đọc kỹ lại yêu cầu. Câu trả lời nằm ở dòng bạn hay lướt qua.',
    money: 'Tin vào linh cảm khi thấy món hời "quá tốt để là thật".',
    health: 'Nghe cơ thể nói gì. Mỏi mắt thì nhìn xa 20 giây nhé.',
  },
  3: {
    love: 'Hôm nay hợp chăm sóc. Một lời hỏi han nhỏ có sức nặng lớn.',
    career: 'Ý tưởng của bạn đang nảy mầm. Tưới thêm một chút là ra hoa.',
    money: 'Chi cho thứ nuôi dưỡng bạn lâu dài, không phải cho cơn thèm phút chốc.',
    health: 'Ăn một bữa tử tế, có rau có màu. Bạn xứng đáng được chăm.',
  },
  4: {
    love: 'Rõ ràng là dễ thương. Nói thẳng điều mình muốn, nhẹ nhàng thôi.',
    career: 'Lên kế hoạch rõ ràng, mọi thứ sẽ vào nề nếp.',
    money: 'Lập ngân sách tháng này đi. Kỷ luật hôm nay, thảnh thơi tháng sau.',
    health: 'Giữ giờ giấc đều đặn. Ngủ và dậy đúng giờ là khiên tốt nhất.',
  },
  5: {
    love: 'Những thói quen nhỏ cùng nhau làm nên điều lớn. Giữ lấy chúng.',
    career: 'Làm đúng quy trình hôm nay, mai đỡ phải sửa.',
    money: 'Hỏi ý người có kinh nghiệm trước khi xuống tiền.',
    health: 'Một lời khuyên cũ mà đúng: uống nước trước khi thấy khát.',
  },
  6: {
    love: 'Một cuộc gặp ăn ý đang chờ. Mở lòng ra là thấy.',
    career: 'Một cuộc phối hợp ăn ý đang chờ bạn. Rủ đồng đội cùng làm.',
    money: 'Chọn giữa hai món? Chọn cái bạn vẫn thích sau một tuần.',
    health: 'Rủ một người bạn đi bộ cùng. Vui gấp đôi, khỏe gấp đôi.',
  },
  7: {
    love: 'Chủ động một chút, tình cảm sẽ tiến lên số tiếp theo.',
    career: 'Tiến độ đang về phía bạn. Giữ tay lái thật chắc.',
    money: 'Đặt một mục tiêu tiết kiệm cụ thể. Có đích thì xe mới chạy.',
    health: 'Năng lượng đang cao. Dùng nó cho một buổi vận động nhẹ.',
  },
  8: {
    love: 'Kiên nhẫn là sức mạnh. Một chút dịu dàng thắng mọi tranh cãi.',
    career: 'Bình tĩnh là sức mạnh. Deadline cũng phải nể.',
    money: 'Kiềm chế được một lần mua sắm bốc đồng là thắng lớn rồi.',
    health: 'Hít sâu ba hơi trước khi trả lời tin nhắn khó. Tim bạn sẽ cảm ơn.',
  },
  9: {
    love: 'Dành chút thời gian cho riêng mình. Yêu mình trước rồi yêu người.',
    career: 'Dành 25 phút tập trung không thông báo, bạn sẽ bất ngờ.',
    money: 'Rà lại các khoản đăng ký hàng tháng. Có cái bạn quên mất rồi.',
    health: 'Tắt màn hình sớm hơn 30 phút tối nay. Giấc ngủ sẽ sâu hơn.',
  },
  10: {
    love: 'Vận may tình cảm đang quay về phía bạn. Cười nhiều vào.',
    career: 'Cơ hội đang quay tới. Sẵn sàng khi nó dừng trước mặt bạn.',
    money: 'Vòng quay tài lộc đang lên. Nhớ cất một phần cho lúc xuống.',
    health: 'Thay đổi nhỏ trong thói quen sẽ quay ra kết quả lớn.',
  },
  11: {
    love: 'Công bằng cho cả hai. Nghe đủ hai phía rồi hẵng kết luận.',
    career: 'Số liệu rõ ràng thì tranh luận ngắn hẳn.',
    money: 'Ghi lại chi tiêu một tuần. Sự thật sẽ tự lên tiếng.',
    health: 'Cân bằng giữa ngồi và đứng. Cứ một tiếng đứng dậy một lần.',
  },
  12: {
    love: 'Thử đặt mình vào vị trí người ấy. Mọi thứ sẽ dễ hiểu hơn.',
    career: 'Thử nhìn vấn đề từ phía người dùng, lời giải sẽ hiện ra.',
    money: 'Chờ thêm một nhịp trước khi quyết khoản lớn. Không vội đâu.',
    health: 'Giãn cơ lưng và cổ một chút. Ngược lại tư thế ngồi cả ngày.',
  },
  13: {
    love: 'Khép lại chuyện cũ để mở chương mới đẹp hơn.',
    career: 'Một việc cũ khép lại để việc mới tốt hơn bắt đầu.',
    money: 'Bỏ một thói quen tốn tiền, bạn sẽ thấy ví nhẹ nhõm.',
    health: 'Bỏ bớt một ly trà sữa tuần này. Cơ thể sẽ có lời cảm ơn.',
  },
  14: {
    love: 'Vừa đủ là đẹp. Không cần quá nhiều, chỉ cần đều đặn.',
    career: 'Cân bằng giữa họp và làm, hôm nay bạn làm được.',
    money: 'Chia thu nhập thành từng phần: tiêu, tiết kiệm, vui chơi.',
    health: 'Ăn chậm, nhai kỹ, uống nước ấm. Tiết độ là bí quyết.',
  },
  15: {
    love: 'Đừng để điện thoại chen giữa hai người. Úp nó xuống một lúc.',
    career: 'Đừng để thông báo dắt mũi. Tắt bớt để làm xong việc chính.',
    money: 'Cám dỗ sale đang gọi tên. Bỏ vào giỏ, đợi 24 giờ rồi tính.',
    health: 'Cám dỗ ăn vặt đang gọi tên. Nhớ chia cho pet một miếng.',
  },
  16: {
    love: 'Có chút xáo trộn? Nói chuyện thẳng thắn sẽ dựng lại vững hơn.',
    career: 'Có thể có thay đổi bất ngờ, chuẩn bị sẵn phương án B.',
    money: 'Để dành một quỹ dự phòng nhỏ. Bất ngờ thì không sợ.',
    health: 'Đừng gồng quá sức. Nghỉ đúng lúc là mạnh mẽ chứ không phải yếu.',
  },
  17: {
    love: 'Bạn đang tỏa sáng, người ta để ý bạn nhiều hơn bạn nghĩ.',
    career: 'Bạn đang là ngôi sao của nhóm, cứ tỏa sáng.',
    money: 'Hy vọng có cơ sở: khoản tiết kiệm nhỏ đang lớn dần.',
    health: 'Ngủ ngon tối nay là món quà tuyệt vời cho ngày mai.',
  },
  18: {
    love: 'Điều chưa rõ thì hỏi lại, đừng tự đoán rồi buồn.',
    career: 'Điều chưa rõ thì hỏi lại, đừng đoán.',
    money: 'Đọc kỹ điều khoản trước khi ký hay bấm "Đồng ý".',
    health: 'Mất ngủ? Bớt cà phê sau 3 giờ chiều thử xem.',
  },
  19: {
    love: 'Ngày nắng đẹp cho tình cảm. Một nụ cười là đủ ấm.',
    career: 'Việc trôi chảy, kết quả rõ ràng. Hôm nay bạn rực rỡ.',
    money: 'Có tin vui nho nhỏ về tiền nong. Thưởng mình một ly ngon.',
    health: 'Ra ngoài phơi nắng sớm vài phút. Vitamin D miễn phí đấy.',
  },
  20: {
    love: 'Một lời xin lỗi hay cảm ơn đang chờ được nói ra.',
    career: 'Nhìn lại một việc đã làm tốt và tự thưởng cho mình.',
    money: 'Xem lại mục tiêu tài chính đầu năm. Bạn đi được xa hơn bạn nghĩ.',
    health: 'Đặt lịch khám sức khỏe định kỳ đi. Biết sớm là yên tâm.',
  },
  21: {
    love: 'Một chặng đẹp đã trọn vẹn. Trân trọng người ở bên bạn.',
    career: 'Một chặng đã hoàn thành. Ăn mừng nhỏ thôi rồi đi tiếp.',
    money: 'Một mục tiêu sắp chạm đích. Giữ nhịp thêm chút nữa.',
    health: 'Cơ thể và tinh thần đang cân bằng. Giữ nguyên phong độ.',
  },
};

/** Wishes given instead of a buff (owner 2026-12-02: a draw is not always a reward). */
export const TAROT_WISHES: string[] = [
  'Chúc bạn một ngày code không bug, họp không quá giờ 🍀',
  'Chúc bạn deadline hiền như mèo con 🐱',
  'Chúc bạn hôm nay được khen ít nhất một lần 🌟',
  'Chúc bạn cà phê thơm, đầu óc tỉnh, việc trôi vèo vèo ☕',
  'Chúc bạn tối nay ngủ ngon, mai dậy đầy năng lượng 😴',
  'Chúc bạn mọi ticket đều xanh lè ✅',
  'Chúc bạn luôn có đồng đội đáng tin bên cạnh 🤝',
  'Chúc bạn cuối tuần này thật nhiều niềm vui 🎉',
  'Chúc bạn tháng này lương về sớm, sale về muộn 💸',
  'Chúc bạn mỗi ngày một vui hơn hôm qua một chút 😊',
  'Chúc bạn gặp toàn người dễ thương trong mọi cuộc họp 💬',
  'Chúc bạn sức khỏe dồi dào, lưng không mỏi, mắt không mờ 💪',
  'Chúc bạn hôm nay tìm ra lời giải cho việc đang kẹt 💡',
  'Chúc pet của bạn luôn no căng bụng 🍖',
  'Chúc bạn luôn bình tĩnh và tự tin như Hoàng Đế 👑',
  'Chúc bạn có một bữa trưa thật ngon hôm nay 🍜',
  'Chúc bạn tình cảm êm đềm, công việc hanh thông 💞',
  'Chúc bạn sớm ấp được rồng 🐲 (nhưng rắn cũng đáng yêu mà)',
  'Chúc bạn mỗi lần bấm Deploy đều thành công rực rỡ 🚀',
  'Chúc bạn luôn giữ được nụ cười dù hôm nay là thứ Hai 😄',
];

export function tarotReading(cardId: number, topic: TarotTopic): string {
  const r = TAROT_READINGS[cardId];
  if (!r) throw new Error(`Unknown tarot card ${cardId}`);
  return r[topic];
}

export function isTarotTopic(value: string): value is TarotTopic {
  return TAROT_TOPICS.some((t) => t.id === value);
}
