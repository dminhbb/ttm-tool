import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/modules/iam/public';
import { recallShoutBoxMessage } from '@/lib/shout-box-service';
import { positiveInt, shoutBoxErrorResponse } from '@/lib/shout-box/http';

/** One message — the sender recalls their own message within 24 h. */
type RouteContext = { params: Promise<{ id: string }> };

/**
 * DELETE /api/shout-box/[id]/recall — recall (thu hồi) a message the caller owns, within 24 h of its creation
 * (REQ-20261211-02). Rewrites content to '~~Đã thu hồi~~' + sets recalled_at (row stays; SUPERADMIN/ADMIN's
 * permanent soft-delete is separate). Any signed-in user; never while "Xem dưới quyền" (viewAs). Refused (404)
 * when the message is not the caller's, already recalled, soft-deleted, or past 24 h.
 */
export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const user = await requireUser(request);
    if (user.viewAs) return NextResponse.json({ error: 'QLDALÔ không dùng khi đang xem dưới quyền người khác.' }, { status: 403 });
    const id = positiveInt((await context.params).id);
    if (id === null) return NextResponse.json({ error: 'Mã tin nhắn không hợp lệ.' }, { status: 400 });
    const recalled = await recallShoutBoxMessage(id, user.id);
    if (!recalled) {
      return NextResponse.json({ error: 'Không thể thu hồi tin nhắn (không phải tin của bạn, đã thu hồi, hoặc quá 24 giờ).' }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return shoutBoxErrorResponse(error, 'Không thể thu hồi tin nhắn.');
  }
}
