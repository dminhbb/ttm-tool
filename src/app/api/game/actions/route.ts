import { NextResponse, type NextRequest } from 'next/server';
import { gameAction } from '@/modules/game/public';
import { ActionBody } from '../game-schemas';
import { gameErrorResponse, gameUser, readJson } from '../game-route-utils';

/** POST /api/game/actions — player actions on the egg, pets and Tarot. Rule refusals answer 400 with a message. */
export async function POST(request: NextRequest) {
  try {
    const user = await gameUser(request);
    if (user instanceof NextResponse) return user;
    const body = ActionBody.safeParse(await readJson(request));
    if (!body.success) return NextResponse.json({ error: 'Thao tác không hợp lệ.' }, { status: 400 });
    return NextResponse.json(await gameAction(user.id, body.data));
  } catch (error) {
    return gameErrorResponse(error, 'POST actions');
  }
}
