import { NextResponse, type NextRequest } from 'next/server';
import { gameAvatars } from '@/modules/game/public';
import { gameErrorResponse, gameUser } from '../game-route-utils';

const MAX_IDS = 200;

/** GET /api/game/avatars?ids=1,2,3 — what each user's avatar shows (pet or original). Read-only. */
export async function GET(request: NextRequest) {
  try {
    const user = await gameUser(request, { allowViewAs: true });
    if (user instanceof NextResponse) return user;
    const ids = (request.nextUrl.searchParams.get('ids') ?? '')
      .split(',')
      .map((v) => Number(v.trim()))
      .filter((v) => Number.isInteger(v) && v > 0);
    if (ids.length > MAX_IDS) return NextResponse.json({ error: `Tối đa ${MAX_IDS} người mỗi lần.` }, { status: 400 });
    return NextResponse.json({ avatars: await gameAvatars([...new Set(ids)]) });
  } catch (error) {
    return gameErrorResponse(error, 'GET avatars');
  }
}
