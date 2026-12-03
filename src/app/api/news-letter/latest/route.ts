import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth-service';
import { newsLetterErrorResponse, viewerOf } from '@/lib/news-letter/http';
import { listNewsLetterLatest } from '@/lib/news-letter/service';

/** "Bản tin" home page (owner 2026-12-03): the 3 newest published articles the viewer may read, as
 * lightweight cards (one panel each) — no content_html, so it stays cheap. */
export async function GET(request: NextRequest) {
  try {
    const user = await requireUser(request);
    return NextResponse.json({ articles: await listNewsLetterLatest(viewerOf(user), 3) });
  } catch (error) {
    return newsLetterErrorResponse(error, 'Không thể tải Bản tin.');
  }
}
