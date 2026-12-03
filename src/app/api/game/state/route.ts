import { NextResponse, type NextRequest } from 'next/server';
import { gameState } from '@/modules/game/public';
import { gameErrorResponse, gameUser } from '../game-route-utils';

/** GET /api/game/state — the signed-in player's game (also counts as "opened TTM today"). */
export async function GET(request: NextRequest) {
  try {
    const user = await gameUser(request);
    if (user instanceof NextResponse) return user;
    return NextResponse.json(await gameState(user.id));
  } catch (error) {
    return gameErrorResponse(error, 'GET state');
  }
}
