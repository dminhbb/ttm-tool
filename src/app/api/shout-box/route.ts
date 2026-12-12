import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireUser } from '@/modules/iam/public';
import {
  buildRateWindowStart,
  cooldownRemainingMs,
  extractMentions,
  isValidShoutBoxContent,
  rateLimitExceeded,
  sanitizeShoutBoxContent,
} from '@/lib/shout-box';
import { countRecentForUser, createShoutBoxMessage, lastMessageAtForUser, listShoutBoxMessages, setMentionFlags } from '@/lib/shout-box-service';
import { extractUsername } from '@/lib/username';
import { shoutBoxErrorResponse } from '@/lib/shout-box/http';
import type { ShoutBoxCooldownResponse, ShoutBoxRateLimitResponse } from '@/lib/shout-box-types';

const Body = z.object({ content: z.string() }).strict();

function readJson(request: NextRequest): Promise<unknown> {
  return request.json().catch(() => null);
}

/**
 * GET /api/shout-box — newest messages for the shared chat (any signed-in user). The client polls this
 * while the box is open. Anti-spam stays in POST; reads are cheap (indexed, LIMIT 50).
 */
export async function GET(request: NextRequest) {
  try {
    const user = await requireUser(request);
    void user;
    return NextResponse.json({ messages: await listShoutBoxMessages() });
  } catch (error) {
    return shoutBoxErrorResponse(error, 'Không thể tải Shout box.');
  }
}

/**
 * POST /api/shout-box — send a message. Signed-in user only, never while "Xem dưới quyền" (viewAs). Server is the
 * source of truth for anti-spam: content ≤ 100 chars (else 400), two messages ≥ 5 s apart (else 429 COOLDOWN with
 * retryAfterMs), at most 3 per rolling minute (else 429 RATE_LIMIT). A direct API call is refused just like the UI.
 * @username mentions are extracted from content and stored into `mentions`; each tagged active user gets a
 * mention_flag row (REQ-20261211-02) so their QLDALÔ popup auto-opens to the new message.
 */
export async function POST(request: NextRequest) {
  try {
    const user = await requireUser(request);
    if (user.viewAs) {
      return NextResponse.json({ error: 'Shout box không dùng khi đang xem dưới quyền người khác.', code: 'VIEW_AS' }, { status: 403 });
    }
    const parsed = Body.safeParse(await readJson(request));
    if (!parsed.success) return NextResponse.json({ error: 'Dữ liệu không hợp lệ.' }, { status: 400 });
    const content = sanitizeShoutBoxContent(parsed.data.content);
    if (!isValidShoutBoxContent(content)) {
      return NextResponse.json({ error: 'Tin nhắn phải từ 1 đến 100 ký tự và không chỉ toàn khoảng trắng.' }, { status: 400 });
    }

    const now = Date.now();
    // 3 per minute, checked before insert.
    const countInWindow = await countRecentForUser(user.id, buildRateWindowStart(now));
    if (rateLimitExceeded(countInWindow)) {
      const body: ShoutBoxRateLimitResponse = { error: 'Giới hạn 3 tin mỗi phút.', code: 'RATE_LIMIT' };
      return NextResponse.json(body, { status: 429 });
    }
    // 5 s cooldown, checked before insert.
    const lastSentAtMs = await lastMessageAtForUser(user.id);
    const remaining = lastSentAtMs === null ? 0 : cooldownRemainingMs(lastSentAtMs, now);
    if (remaining > 0) {
      const body: ShoutBoxCooldownResponse = { error: 'Chờ giây lát rồi gửi tiếp.', code: 'COOLDOWN', retryAfterMs: remaining };
      return NextResponse.json(body, { status: 429 });
    }

    const mentions = extractMentions(content);
    const messageId = await createShoutBoxMessage(user.id, extractUsername(user.email), user.fullName, content, mentions);
    if (mentions.length > 0) await setMentionFlags(mentions, messageId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return shoutBoxErrorResponse(error, 'Không thể gửi tin nhắn.');
  }
}
