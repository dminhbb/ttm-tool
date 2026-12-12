import { NextResponse, type NextRequest } from 'next/server';
import { gamePairCommand, gamePairs } from '@/modules/game/public';
import { PairBody } from '../game-schemas';
import { gameErrorResponse, gameUser, readJson } from '../game-route-utils';

/** GET /api/game/pairs — pairing requests and pairs of the signed-in player (Noel, REQ-20261209-01). Read-only. */
export async function GET(request: NextRequest) {
  try {
    const user = await gameUser(request, { allowViewAs: true });
    if (user instanceof NextResponse) return user;
    return NextResponse.json(await gamePairs(user.id));
  } catch (error) {
    return gameErrorResponse(error, 'GET pairs');
  }
}

/** POST /api/game/pairs — request, accept or end a pairing. Rule refusals answer 400 with a message. */
export async function POST(request: NextRequest) {
  try {
    const user = await gameUser(request);
    if (user instanceof NextResponse) return user;
    const body = PairBody.safeParse(await readJson(request));
    if (!body.success) return NextResponse.json({ error: 'Thao tác không hợp lệ.' }, { status: 400 });
    return NextResponse.json(await gamePairCommand(user.id, body.data));
  } catch (error) {
    return gameErrorResponse(error, 'POST pairs');
  }
}
