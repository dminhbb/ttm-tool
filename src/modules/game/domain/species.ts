import type { Species, Variant } from './types';

export interface SpeciesInfo {
  id: Species;
  zodiac: string;
  name: string;
  emoji: string;
}

/** Display order follows the zodiac wheel (Tý → Hợi). */
export const SPECIES: SpeciesInfo[] = [
  { id: 'rat', zodiac: 'Tý', name: 'Chuột', emoji: '🐭' },
  { id: 'ox', zodiac: 'Sửu', name: 'Trâu', emoji: '🐃' },
  { id: 'tiger', zodiac: 'Dần', name: 'Hổ', emoji: '🐯' },
  { id: 'cat', zodiac: 'Mão', name: 'Mèo', emoji: '🐱' },
  { id: 'dragon', zodiac: 'Thìn', name: 'Rồng', emoji: '🐲' },
  { id: 'snake', zodiac: 'Tỵ', name: 'Rắn', emoji: '🐍' },
  { id: 'horse', zodiac: 'Ngọ', name: 'Ngựa', emoji: '🐴' },
  { id: 'goat', zodiac: 'Mùi', name: 'Dê', emoji: '🐐' },
  { id: 'monkey', zodiac: 'Thân', name: 'Khỉ', emoji: '🐵' },
  { id: 'rooster', zodiac: 'Dậu', name: 'Gà', emoji: '🐔' },
  { id: 'dog', zodiac: 'Tuất', name: 'Chó', emoji: '🐶' },
  { id: 'pig', zodiac: 'Hợi', name: 'Lợn', emoji: '🐷' },
];

export interface VariantInfo {
  id: string;
  name: string;
  /** Short description; for snakes this is the (admin-approved) troll line shown on the public feed. */
  note: string;
}

/**
 * Variants per species, in the order of "Bộ pet 12 con giáp_ nhiều loại, 5 level.html". The drawing for
 * each id lives in `src/components/game/pet-art-svg.ts`; the odds inside a species are in `config.variantOdds`.
 */
export const VARIANTS: Record<Species, VariantInfo[]> = {
  rat: [
    { id: 'bach', name: 'Chuột bạch', note: 'Trắng tinh, mắt hồng' },
    { id: 'xam', name: 'Chuột xám', note: 'Tai tròn to, đuôi dài' },
    { id: 'hamster', name: 'Hamster', note: 'Má phúng phính, không đuôi' },
    { id: 'cong', name: 'Chuột cống', note: 'Nâu bụi, tai nhỏ' },
  ],
  ox: [
    { id: 'den', name: 'Trâu đen', note: 'Sừng cong, hiền khô' },
    { id: 'nghe', name: 'Nghé con', note: 'Vàng nâu, sừng mới nhú' },
    { id: 'trang', name: 'Trâu trắng', note: 'Trắng muốt, mũi hồng' },
    { id: 'botot', name: 'Bò tót', note: 'Sừng to, đi tất trắng' },
  ],
  tiger: [
    { id: 'vang', name: 'Hổ vàng', note: 'Kinh điển, sọc nâu' },
    { id: 'trang', name: 'Hổ trắng', note: 'Sọc xám xanh, mắt xanh' },
    { id: 'den', name: 'Hổ đen', note: 'Lông đen, mắt vàng' },
    { id: 'siberia', name: 'Hổ Siberia', note: 'Lông xù, má tuyết' },
  ],
  cat: [
    { id: 'cam', name: 'Mèo cam', note: 'Mướp cam, mê ăn' },
    { id: 'den', name: 'Mèo đen', note: 'Bí ẩn, mắt vàng' },
    { id: 'tamthe', name: 'Mèo tam thể', note: 'Ba màu, may mắn' },
    { id: 'xamanh', name: 'Mèo xám Anh', note: 'Mặt tròn, má bánh bao' },
  ],
  dragon: [
    { id: 'do', name: 'Rồng đỏ', note: 'Rồng phương Đông' },
    { id: 'vang', name: 'Rồng vàng', note: 'Hoàng long, sừng cam' },
    { id: 'thanhlong', name: 'Thanh long', note: 'Xanh ngọc' },
    { id: 'bang', name: 'Rồng băng', note: 'Trắng xanh, lạnh lùng' },
  ],
  snake: [
    { id: 'chuong', name: 'Rắn đuôi chuông', note: 'Đến đâu kêu đến đó, đúng chuẩn nhắc deadline.' },
    { id: 'homang', name: 'Rắn hổ mang', note: 'Bạnh cổ lên là biết sắp có cuộc họp khẩn.' },
    { id: 'capnong', name: 'Rắn cạp nong', note: 'Sọc vàng đen nhìn như cảnh báo, nhưng thật ra rất hiền.' },
    { id: 'capnia', name: 'Rắn cạp nia', note: 'Sọc trắng đen, online nhưng im lặng như đang đọc không trả lời.' },
    { id: 'rao', name: 'Rắn ráo', note: 'Chạy nhanh hơn cả tiến độ dự án.' },
    { id: 'luc', name: 'Rắn lục đuôi đỏ', note: 'Xanh mướt, chỉ đỏ mỗi cái đuôi như vừa bị comment review.' },
  ],
  horse: [
    { id: 'nau', name: 'Ngựa nâu', note: 'Bờm đen, sao trắng trên trán' },
    { id: 'bach', name: 'Ngựa bạch', note: 'Trắng tuyết, bờm bạc' },
    { id: 'van', name: 'Ngựa vằn', note: 'Sọc đen trắng như bản dự toán' },
    { id: 'pony', name: 'Pony hồng', note: 'Nhỏ xinh, bờm hồng' },
  ],
  goat: [
    { id: 'trang', name: 'Dê trắng', note: 'Râu chòm hiền lành' },
    { id: 'nui', name: 'Dê núi', note: 'Sừng to có vân, leo giỏi' },
    { id: 'den', name: 'Dê đen', note: 'Đen nhánh, mắt tròn xoe' },
    { id: 'cuu', name: 'Cừu bông', note: 'Len xù như đám mây' },
  ],
  monkey: [
    { id: 'con', name: 'Khỉ con nhỏ xinh', note: 'Mắt to, tai to, mặt hồng' },
    { id: 'vang', name: 'Khỉ vàng', note: 'Mặt đỏ hồng, tóc rẽ ngôi' },
    { id: 'dot', name: 'Khỉ đột', note: 'Lực lưỡng, mày dày' },
    { id: 'dauc', name: 'Khỉ đầu chó', note: 'Mõm dài, bờm xù' },
    { id: 'duoiuoi', name: 'Đười ươi', note: 'Lông cam rực, má to' },
  ],
  rooster: [
    { id: 'trong', name: 'Gà trống', note: 'Mào đỏ, đuôi sặc sỡ' },
    { id: 'mai', name: 'Gà mái', note: 'Nâu ấm, hiền hậu' },
    { id: 'con', name: 'Gà con', note: 'Vàng chóe, bé xíu' },
    { id: 'ac', name: 'Gà ác', note: 'Lông trắng xù, mặt đen' },
  ],
  dog: [
    { id: 'shiba', name: 'Shiba', note: 'Má trắng, lông mày chấm' },
    { id: 'corgi', name: 'Corgi', note: 'Tai to, mông tròn' },
    { id: 'husky', name: 'Husky', note: 'Mặt nạ trắng, mắt xanh' },
    { id: 'dalmatian', name: 'Đốm Dalmatian', note: 'Trắng đốm đen' },
    { id: 'co', name: 'Chó cỏ', note: 'Vàng quê, trung thành' },
  ],
  pig: [
    { id: 'hong', name: 'Lợn hồng đáng yêu', note: 'Tròn xoe, má hồng' },
    { id: 'nha', name: 'Lợn nhà', note: 'Trắng hồng, tai cụp' },
    { id: 'den', name: 'Lợn đen', note: 'Đen bóng, mõm hồng' },
    { id: 'mongcai', name: 'Lợn Móng Cái', note: 'Đầu đen, thân trắng' },
    { id: 'rung', name: 'Lợn rừng', note: 'Nanh dài, bờm xù' },
  ],
};

export const LEVEL_NAMES = ['Sơ sinh', 'Nhóc con', 'Thiếu niên', 'Trưởng thành', 'Huyền thoại'];

export function speciesInfo(species: Species): SpeciesInfo {
  const info = SPECIES.find((s) => s.id === species);
  if (!info) throw new Error(`Unknown species ${species}`);
  return info;
}

export function variantInfo(species: Species, variant: Variant): VariantInfo | null {
  return VARIANTS[species]?.find((v) => v.id === variant) ?? null;
}

export function isKnownVariant(species: Species, variant: Variant): boolean {
  return variantInfo(species, variant) !== null;
}

/** "Rắn hổ mang", "Mèo tam thể". */
export function displayName(species: Species, variant: Variant): string {
  return variantInfo(species, variant)?.name ?? speciesInfo(species).name;
}

/** The troll line posted with a snake on the public feed (NT-04). */
export function trollLine(species: Species, variant: Variant): string | null {
  return species === 'snake' ? variantInfo(species, variant)?.note ?? null : null;
}

export type Rarity = 'common' | 'uncommon' | 'rare' | 'legendary';

export function rarityOf(species: Species): Rarity {
  if (species === 'dragon') return 'legendary';
  if (species === 'snake' || species === 'pig') return 'common';
  if (species === 'dog') return 'uncommon';
  return 'rare';
}

export const RARITY_LABEL: Record<Rarity, string> = {
  common: 'Phổ biến',
  uncommon: 'Khá phổ biến',
  rare: 'Hiếm',
  legendary: 'Cực hiếm',
};

export function levelName(level: number): string {
  return LEVEL_NAMES[Math.max(0, Math.min(LEVEL_NAMES.length - 1, level - 1))];
}

/** Every (species, variant) pair with its own artwork. */
export function allArtKeys(): Array<{ species: Species; variant: Variant }> {
  return SPECIES.flatMap((s) => VARIANTS[s.id].map((v) => ({ species: s.id, variant: v.id })));
}
