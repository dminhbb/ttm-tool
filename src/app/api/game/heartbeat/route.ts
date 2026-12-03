import { NextResponse, type NextRequest } from 'next/server';
import { gameHeartbeat } from '@/modules/game/public';
import { HeartbeatBody } from '../game-schemas';
import { gameErrorResponse, gameUser, readJson } from '../game-route-utils';

/** POST /api/game/heartbeat — every 30 s from an open TTM tab. The server decides the seconds credited. */
export async function POST(request: NextRequest) {
  try {
    const user = await gameUser(request);
    if (user instanceof NextResponse) return user;
    const body = HeartbeatBody.safeParse(await readJson(request));
    if (!body.success) return NextResponse.json({ error: 'Dữ liệu không hợp lệ.' }, { status: 400 });
    return NextResponse.json(await gameHeartbeat(user.id, body.data));
  } catch (error) {
    return gameErrorResponse(error, 'POST heartbeat');
  }
}
