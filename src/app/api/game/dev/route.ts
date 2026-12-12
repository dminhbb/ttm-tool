import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { gameDev, isGameDevToolsEnabled } from '@/modules/game/public';
import { gameErrorResponse, gameUser, readJson } from '../game-route-utils';

const Body = z.discriminatedUnion('op', [
  z.object({ op: z.literal('minutes'), minutes: z.number().int().min(1).max(60) }).strict(),
  z.object({ op: z.literal('endDay') }).strict(),
  z.object({ op: z.literal('skipTomorrow') }).strict(),
  z.object({ op: z.literal('almostHatch') }).strict(),
  z.object({ op: z.literal('almostLevel3') }).strict(),
  z.object({ op: z.literal('tarotTicket') }).strict(),
  z.object({ op: z.literal('noelTicket') }).strict(),
  z.object({ op: z.literal('reset') }).strict(),
]);

/** POST /api/game/dev — day simulator for local testing. 404 in a production build or with GAME_STORE=db. */
export async function POST(request: NextRequest) {
  try {
    if (!isGameDevToolsEnabled()) return NextResponse.json({ error: 'Không tìm thấy.' }, { status: 404 });
    const user = await gameUser(request);
    if (user instanceof NextResponse) return user;
    const body = Body.safeParse(await readJson(request));
    if (!body.success) return NextResponse.json({ error: 'Dữ liệu không hợp lệ.' }, { status: 400 });
    return NextResponse.json(await gameDev(user.id, body.data));
  } catch (error) {
    return gameErrorResponse(error, 'POST dev');
  }
}
