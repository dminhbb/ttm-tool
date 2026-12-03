import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { AuthError, requireUser, type AuthUser } from '@/modules/iam/public';
import { GameError, isGameEnabled } from '@/modules/game/public';

/** Shared guard of /api/game/*: feature switch, signed-in user, no game while impersonating ("Xem dưới quyền"). */
export async function gameUser(request: NextRequest, { allowViewAs = false } = {}): Promise<AuthUser | NextResponse> {
  if (!isGameEnabled()) return NextResponse.json({ error: 'Không tìm thấy.' }, { status: 404 });
  const user = await requireUser(request);
  if (user.viewAs && !allowViewAs) {
    return NextResponse.json({ error: 'Góc Pet không dùng khi đang xem dưới quyền người khác.', code: 'VIEW_AS' }, { status: 403 });
  }
  return user;
}

export function gameErrorResponse(error: unknown, where: string): NextResponse {
  if (error instanceof AuthError) {
    return NextResponse.json({ error: error.code === 'FORBIDDEN' ? 'Bạn không có quyền.' : 'Chưa đăng nhập.' }, { status: error.code === 'FORBIDDEN' ? 403 : 401 });
  }
  if (error instanceof GameError) return NextResponse.json({ error: error.message }, { status: 400 });
  console.error(`[game] ${where}`, error);
  return NextResponse.json({ error: 'Không xử lý được yêu cầu Góc Pet.' }, { status: 500 });
}

export async function readJson(request: NextRequest): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}
