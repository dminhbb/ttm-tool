import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { gameFeed, gameUpdateFeed } from '@/modules/game/public';
import { gameErrorResponse, gameUser, readJson } from '../game-route-utils';

const Body = z.discriminatedUnion('op', [
  z.object({ op: z.literal('markSeen') }).strict(),
  z.object({ op: z.literal('toggleType'), type: z.enum(['hatch', 'legend']) }).strict(),
  z.object({ op: z.literal('toggleUser'), userId: z.number().int().positive() }).strict(),
]);

/** GET /api/game/feed — public entries + the viewer's own private notices, after the viewer's settings. */
export async function GET(request: NextRequest) {
  try {
    const user = await gameUser(request);
    if (user instanceof NextResponse) return user;
    return NextResponse.json(await gameFeed(user.id));
  } catch (error) {
    return gameErrorResponse(error, 'GET feed');
  }
}

/** POST /api/game/feed — mark as read, mute a public type, hide / unhide a person. */
export async function POST(request: NextRequest) {
  try {
    const user = await gameUser(request);
    if (user instanceof NextResponse) return user;
    const body = Body.safeParse(await readJson(request));
    if (!body.success) return NextResponse.json({ error: 'Dữ liệu không hợp lệ.' }, { status: 400 });
    await gameUpdateFeed(user.id, body.data);
    return NextResponse.json(await gameFeed(user.id));
  } catch (error) {
    return gameErrorResponse(error, 'POST feed');
  }
}
