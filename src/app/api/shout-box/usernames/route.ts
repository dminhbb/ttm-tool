import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/modules/iam/public';
import { searchUsernames } from '@/lib/shout-box-service';
import { shoutBoxErrorResponse } from '@/lib/shout-box/http';

/**
 * GET /api/shout-box/usernames?q=<prefix> — active usernames whose lowercase local-part starts with `q`, for the
 * @-suggestion popup in QLDALÔ. Any signed-in user; never while "Xem dưới quyền" (viewAs). `q` is optional and
 * trimmed/lowercased server-side; capped at 10 results.
 */
export async function GET(request: NextRequest) {
  try {
    const user = await requireUser(request);
    if (user.viewAs) return NextResponse.json({ error: 'QLDALÔ không dùng khi đang xem dưới quyền người khác.' }, { status: 403 });
    const raw = request.nextUrl.searchParams.get('q') ?? '';
    const query = raw.trim().slice(0, 100);
    return NextResponse.json({ usernames: await searchUsernames(query) });
  } catch (error) {
    return shoutBoxErrorResponse(error, 'Không thể tìm username.');
  }
}
