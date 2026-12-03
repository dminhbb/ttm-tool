import { GocPetView } from '@/components/game/goc-pet/GocPetView';
import type { GocPetTab } from '@/components/game/goc-pet/TodayCard';

const TABS: readonly GocPetTab[] = ['chuong', 'tarot', 'feed', 'zoo'];

/** "Góc Pet" (REQ-20261201-01, brd/17-game-pet.md). Data comes from /api/game/* on the client. */
export default async function GocPetPage({ searchParams }: { searchParams: Promise<{ tab?: string | string[] }> }) {
  const { tab } = await searchParams;
  const initial = TABS.find((t) => t === tab) ?? 'chuong';
  return <GocPetView initialTab={initial} />;
}
