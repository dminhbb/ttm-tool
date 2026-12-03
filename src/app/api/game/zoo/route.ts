import { NextResponse, type NextRequest } from 'next/server';
import { gameZoo } from '@/modules/game/public';
import { gameErrorResponse, gameUser } from '../game-route-utils';

/** GET /api/game/zoo — pets at home of every player, for the shared lawn (Sở thú). Read-only. */
export async function GET(request: NextRequest) {
  try {
    const user = await gameUser(request, { allowViewAs: true });
    if (user instanceof NextResponse) return user;
    return NextResponse.json(await gameZoo(user.id));
  } catch (error) {
    return gameErrorResponse(error, 'GET zoo');
  }
}
