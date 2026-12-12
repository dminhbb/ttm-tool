import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/modules/iam/public';
import { clearMentionFlag, listPendingMentionFlagForUser } from '@/lib/shout-box-service';
import { positiveInt, shoutBoxErrorResponse } from '@/lib/shout-box/http';

/**
 * GET /api/shout-box/mention — the id of the newest message that @tagged the current user and that they have
 * not yet seen, or null. QLDALÔ polls this when it opens so it can auto-open + scroll to the mention and then
 * clear the flag. Any signed-in user; never while "Xem dưới quyền" (viewAs).
 *
 * DELETE /api/shout-box/mention?messageId=<id> — clear the current user's mention flag for that message (after
 * they saw + scrolled to it).
 */
export async function GET(request: NextRequest) {
  try {
    const user = await requireUser(request);
    if (user.viewAs) return NextResponse.json({ error: 'QLDALÔ không dùng khi đang xem dưới quyền người khác.' }, { status: 403 });
    const messageId = await listPendingMentionFlagForUser(user.id);
    return NextResponse.json({ messageId });
  } catch (error) {
    return shoutBoxErrorResponse(error, 'Không thể kiểm tra mention.');
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await requireUser(request);
    if (user.viewAs) return NextResponse.json({ error: 'QLDALÔ không dùng khi đang xem dưới quyền người khác.' }, { status: 403 });
    const messageId = positiveInt(request.nextUrl.searchParams.get('messageId') ?? '');
    if (messageId === null) return NextResponse.json({ error: 'Mã tin nhắn không hợp lệ.' }, { status: 400 });
    await clearMentionFlag(user.id, messageId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return shoutBoxErrorResponse(error, 'Không thể xoá mention.');
  }
}
