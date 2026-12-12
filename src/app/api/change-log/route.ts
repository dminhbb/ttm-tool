import { NextRequest, NextResponse } from 'next/server';
import { AuthError, requireUser } from '@/lib/auth-service';
import { getChangeLogPage } from '@/lib/change-log/service';
import { positiveInt } from '@/lib/news-letter/http';

/** "Change log" / Release Notes (owner 2026-12-03) — only ADMIN and above may read it. */
const CHANGE_LOG_ROLES = ['SUPERADMIN', 'ADMIN'] as const;

export async function GET(request: NextRequest) {
  try {
    const user = await requireUser(request, [...CHANGE_LOG_ROLES]);
    void user;
    const page = positiveInt(request.nextUrl.searchParams.get('page')) ?? 1;
    const q = request.nextUrl.searchParams.get('q')?.trim() || undefined;
    return NextResponse.json(await getChangeLogPage(page, q));
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { error: error.code === 'FORBIDDEN' ? 'Bạn không có quyền xem Release Notes.' : 'Chưa đăng nhập.' },
        { status: error.code === 'FORBIDDEN' ? 403 : 401 },
      );
    }
    console.error('Không thể tải Change log.', error);
    return NextResponse.json({ error: 'Không thể tải Change log.' }, { status: 500 });
  }
}
