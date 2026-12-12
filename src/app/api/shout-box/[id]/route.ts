import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/modules/iam/public';
import { softDeleteShoutBoxMessage } from '@/lib/shout-box-service';
import { positiveInt, shoutBoxErrorResponse } from '@/lib/shout-box/http';

/** One message — SUPERADMIN/ADMIN only. Soft-deletes (is_deleted=true, deleted_at, deleted_by). */
type RouteContext = { params: Promise<{ id: string }> };

/**
 * DELETE /api/shout-box/[id] — soft-delete a chat message (moderation). Only SUPERADMIN/ADMIN may delete; the
 * row stays in the table (is_deleted=true) so the trail is kept. Already-deleted or missing → 404.
 */
export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const user = await requireUser(request, ['SUPERADMIN', 'ADMIN']);
    const id = positiveInt((await context.params).id);
    if (id === null) return NextResponse.json({ error: 'Mã tin nhắn không hợp lệ.' }, { status: 400 });
    const deleted = await softDeleteShoutBoxMessage(id, user.id);
    if (!deleted) return NextResponse.json({ error: 'Không tìm thấy tin nhắn.' }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return shoutBoxErrorResponse(error, 'Không thể xoá tin nhắn.');
  }
}
