'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';
import { ArrowCounterClockwise, MessengerLogo, PaperPlaneTilt, Trash, X } from '@phosphor-icons/react';
import { cn } from '@/lib/utils';
import type { UserRole } from '@/lib/auth-types';
import {
  SHOUT_BOX_COOLDOWN_MS,
  SHOUT_BOX_MAX_LENGTH,
  SHOUT_BOX_POLL_MS,
  SHOUT_BOX_RECALL_WINDOW_MS,
  isValidShoutBoxContent,
  sanitizeShoutBoxContent,
} from '@/lib/shout-box';
import type { ShoutBoxMessage } from '@/lib/shout-box-types';

/** Roles that may permanently delete a message (moderation) — mirrors the DELETE route gate. */
const SHOUT_BOX_MODERATOR_ROLES: readonly UserRole[] = ['SUPERADMIN', 'ADMIN'];

/** Messenger blue — the QLDALÔ accent. */
const MESSENGER_BLUE = '#0084FF';

/** Matches a `@username` token (bare username, no leading dot) — used both to render underlines and to
 * re-locate the `@` being typed for the suggestion popup. */
const MENTION_TOKEN_RE = /@([a-z0-9._-]{1,100})/gi;

function timeOf(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

/**
 * Render `content` as React nodes with every `@username` that is one of `mentions` underlined (and tinted
 * Messenger-blue). Anything else (including a `@abcxyz` that doesn't exist) renders as plain text. Content is
 * escaped by React (no dangerouslySetInnerHTML) — this only adds an underline span around known mentions.
 */
function renderContent(content: string, mentions: readonly string[]): React.ReactNode[] {
  const known = new Set(mentions.map((name) => name.toLowerCase()));
  MENTION_TOKEN_RE.lastIndex = 0;
  const nodes: React.ReactNode[] = [];
  let last = 0;
  let key = 0;
  for (const match of content.matchAll(MENTION_TOKEN_RE)) {
    const index = match.index ?? 0;
    if (index > last) nodes.push(content.slice(last, index));
    const username = match[1].toLowerCase();
    if (known.has(username)) {
      nodes.push(
        <span key={key++} className="underline" style={{ color: MESSENGER_BLUE }}>
          {match[0]}
        </span>,
      );
    } else {
      nodes.push(match[0]);
    }
    last = index + match[0].length;
  }
  if (last < content.length) nodes.push(content.slice(last));
  return nodes;
}

/** The `@username` the cursor is currently inside (the token immediately before the caret), or null. Mirrors the
 * server's MENTION_RE: the `@` must not be immediately preceded by a username char (so `a@b` is an email, not a
 * mention). */
function mentionAtCaret(value: string, caret: number): string | null {
  const before = value.slice(0, caret);
  const at = before.lastIndexOf('@');
  if (at === -1) return null;
  const tail = before.slice(at + 1);
  if (!/^[a-z0-9._-]*$/.test(tail)) return null;
  if (at > 0 && /[a-z0-9_.-]/.test(before[at - 1])) return null;
  return tail.toLowerCase();
}

/**
 * "QLDALÔ" (upgraded Shout box, owner 2026-12-11, REQ-20261211-01 + -02) — a floating Messenger-style chat for
 * every signed-in user, mounted once in AppShell (hidden while "Xem dưới quyền" viewAs). The white float button
 * (Phosphor `MessengerLogo` in Messenger blue, title "QLDALÔ") sits just ABOVE the "Tìm nhanh Epic" button (cleared
 * of overlap). Opening it shows a popup anchored to the corner, capped at 80% of the viewport height; the message
 * list fills the space above a composer (input + Send). Features (REQ-02): messages show "{username}:{content}" inline
 * (no line break), the
 * viewer's own messages right-aligned and others left, smaller font, no per-message border, timestamp OUTSIDE the
 * colored bubble (paler than the text); bubble background: none for recalled messages, grey for the viewer's own,
 * elevated surface for others; a bubble whose message @-tags the viewer gets a red outline; recall own messages
 * within 24 h (→ ~~Đã thu hồi~~); `@` typing opens a username suggestion popup (↑/↓ + Enter) and stored mentions
 * are underlined; a mention_flag for the current user auto-opens the popup and scrolls to the tagged message. While
 * the 5 s cooldown blocks sending, the Send button keeps its icon and reads "WAIT" with a right-to-left "charging"
 * fill that completes into the enabled "SEND".
 */
export function ShoutBox({ role, username }: { role: UserRole; username: string }) {
  const [open, setOpen] = React.useState(false);
  const [messages, setMessages] = React.useState<ShoutBoxMessage[]>([]);
  const [value, setValue] = React.useState('');
  const [sending, setSending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  // Milliseconds the user is still locked out of sending (cooldown) — 0 means allowed now. Kept as a plain
  // countdown (not an epoch timestamp) so render never calls Date.now() (React Compiler purity rule). The countdown
  // is no longer shown to the user (REQ-…): the Send button just stays disabled until it clears.
  const [cooldownMs, setCooldownMs] = React.useState(0);
  const listRef = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  // Mention suggestion state: the matched usernames and the highlighted index. A non-empty list renders the
  // suggestion popup above the composer (prefix is derived from the caret, not stored).
  const [mentionSuggestions, setMentionSuggestions] = React.useState<string[]>([]);
  const [mentionIndex, setMentionIndex] = React.useState(0);
  // Current wall-clock ms, ticked while the box is open, so recall-eligibility (24 h window) can be computed
  // without calling Date.now() during render (React Compiler purity rule).
  const [nowMs, setNowMs] = React.useState(() => Date.now());
  // Guard so the auto-open-on-mention check runs once per mount (session), not on every poll/open.
  const mentionCheckDone = React.useRef(false);
  // Id of the tagged message the popup was auto-opened for; consumed (scroll + clear flag) once the list has rendered.
  const pendingMentionRef = React.useRef<number | null>(null);
  const canModerate = SHOUT_BOX_MODERATOR_ROLES.includes(role);

  const close = React.useCallback(() => {
    setOpen(false);
    setError(null);
  }, []);

  const load = React.useCallback(async () => {
    try {
      const response = await fetch('/api/shout-box', { cache: 'no-store' });
      if (!response.ok) return;
      const data = (await response.json().catch(() => ({}))) as { messages?: ShoutBoxMessage[] };
      if (Array.isArray(data.messages)) setMessages(data.messages);
    } catch {
      /* keep the last list on a transient failure */
    }
  }, []);

  // Load once when opening, then poll every SHOUT_BOX_POLL_MS while open (and the tab is visible). The first load is
  // deferred off the effect body (Promise.resolve().then) to satisfy the "no setState synchronously in an effect" rule.
  React.useEffect(() => {
    if (!open) return;
    void Promise.resolve().then(() => void load());
    const id = window.setInterval(() => {
      if (!document.hidden) void load();
    }, SHOUT_BOX_POLL_MS);
    return () => window.clearInterval(id);
  }, [open, load]);

  // Cooldown ticker: step the (hidden) countdown down by one second while locked.
  React.useEffect(() => {
    if (cooldownMs <= 0) return;
    const id = window.setInterval(() => {
      setCooldownMs((current) => (current <= 1000 ? 0 : current - 1000));
    }, 1000);
    return () => window.clearInterval(id);
  }, [cooldownMs]);

  // After each render with a new list: when a mention is waiting (set by the auto-open check below), scroll to the
  // tagged message and clear its flag; otherwise scroll to the newest message. Done here (after React rendered the
  // list), not right after the fetch, so the tagged row exists in the DOM and the "newest" scroll cannot override it.
  React.useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const target = pendingMentionRef.current;
    if (open && target !== null && messages.length > 0) {
      pendingMentionRef.current = null;
      const row = el.querySelector(`[data-message-id="${target}"]`);
      if (row) {
        row.scrollIntoView({ block: 'center' });
      } else {
        // The tagged message is older than the newest messages shown: nothing to scroll to, go to the bottom.
        el.scrollTop = el.scrollHeight;
      }
      // Seen (or not reachable): clear the flag so the popup does not open for it again.
      void fetch(`/api/shout-box/mention?messageId=${target}`, { method: 'DELETE' }).catch(() => undefined);
      return;
    }
    el.scrollTop = el.scrollHeight;
  }, [messages, open]);

  React.useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  // Auto-open on a mention_flag (REQ-20261211-02, REQ-20261212-01): once per mount, ask the server for the newest unread
  // mention of the current user (each user has at most one flag). If there is one, remember it and open the popup (even
  // if it was closed); opening loads the messages, and the effect above then scrolls to the tagged message and clears
  // the flag. Runs off the effect body to satisfy the no-setState-in-effect rule.
  React.useEffect(() => {
    if (mentionCheckDone.current) return;
    mentionCheckDone.current = true;
    void (async () => {
      try {
        const response = await fetch('/api/shout-box/mention', { cache: 'no-store' });
        if (!response.ok) return;
        const data = (await response.json().catch(() => ({}))) as { messageId?: number | null };
        const messageId = typeof data.messageId === 'number' ? data.messageId : null;
        if (messageId === null) return;
        pendingMentionRef.current = messageId;
        setOpen(true);
      } catch {
        /* a failed mention check must not break the chat */
      }
    })();
  }, []);

  const canSend = !sending && cooldownMs === 0 && isValidShoutBoxContent(sanitizeShoutBoxContent(value));
  // True while the anti-spam cooldown still blocks sending. The Send button then reads "WAIT" over a fill that
  // "charges" right-to-left as the cooldown drains.
  const timeoutActive = cooldownMs > 0;
  // Fraction (0..1) of the cooldown still REMAINING — used as the width of a translucent overlay that covers the
  // LEFT of the button. It shrinks each tick (cooldownMs→0) so the button's primary colour spreads right→left.
  const remainingCooldownRatio = timeoutActive ? cooldownMs / SHOUT_BOX_COOLDOWN_MS : 0;

  const handleSend = React.useCallback(async () => {
    const content = sanitizeShoutBoxContent(value);
    if (!isValidShoutBoxContent(content) || sending || cooldownMs > 0) return;
    setSending(true);
    setError(null);
    try {
      const response = await fetch('/api/shout-box', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        code?: 'COOLDOWN' | 'RATE_LIMIT' | 'VIEW_AS';
        error?: string;
        retryAfterMs?: number;
      };
      if (response.ok) {
        setValue('');
        setCooldownMs(SHOUT_BOX_COOLDOWN_MS);
        await load();
      } else if (response.status === 429 && data.code === 'COOLDOWN') {
        setCooldownMs(data.retryAfterMs ?? SHOUT_BOX_COOLDOWN_MS);
        setError(data.error ?? 'Chờ giây lát rồi gửi tiếp.');
      } else if (response.status === 429 && data.code === 'RATE_LIMIT') {
        setCooldownMs(SHOUT_BOX_COOLDOWN_MS);
        setError(data.error ?? 'Giới hạn 3 tin mỗi phút.');
      } else {
        setError(data.error ?? 'Không thể gửi tin nhắn.');
      }
    } catch {
      setError('Không thể kết nối máy chủ.');
    } finally {
      setSending(false);
    }
  }, [cooldownMs, load, sending, value]);

  const handleDelete = React.useCallback(async (id: number) => {
    try {
      const response = await fetch(`/api/shout-box/${id}`, { method: 'DELETE' });
      if (response.ok) setMessages((current) => current.filter((message) => message.id !== id));
    } catch {
      /* ignore a failed delete; the poll will pick the truth back up */
    }
  }, []);

  const handleRecall = React.useCallback(async (id: number) => {
    try {
      const response = await fetch(`/api/shout-box/${id}/recall`, { method: 'DELETE' });
      if (response.ok) await load();
      else {
        const data = (await response.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? 'Không thể thu hồi tin nhắn.');
      }
    } catch {
      setError('Không thể kết nối máy chủ.');
    }
  }, [load]);

  // Update the @-suggestion list as the user types / moves the caret.
  React.useEffect(() => {
    const input = inputRef.current;
    const caret = input?.selectionStart ?? value.length;
    const prefix = mentionAtCaret(value, caret);
    if (prefix === null) {
      setMentionSuggestions([]);
      setMentionIndex(0);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch(`/api/shout-box/usernames?q=${encodeURIComponent(prefix)}`, { cache: 'no-store' });
        if (!response.ok) return;
        const data = (await response.json().catch(() => ({}))) as { usernames?: string[] };
        if (cancelled) return;
        setMentionSuggestions(Array.isArray(data.usernames) ? data.usernames : []);
        setMentionIndex(0);
      } catch {
        /* ignore a failed suggestion lookup */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [value]);

  // Tick `nowMs` while the box is open (every 30 s) so the recall 24 h window degrades correctly without
  // calling Date.now() in render.
  React.useEffect(() => {
    if (!open) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, [open]);

  const applyMention = React.useCallback(
    (suggestion: string) => {
      const input = inputRef.current;
      const caret = input?.selectionStart ?? value.length;
      const before = value.slice(0, caret);
      const at = before.lastIndexOf('@');
      if (at === -1) return;
      const after = value.slice(caret);
      const next = `${before.slice(0, at + 1)}${suggestion} ${after}`;
      setValue(next);
      setMentionSuggestions([]);
      requestAnimationFrame(() => {
        const pos = at + 1 + suggestion.length + 1;
        inputRef.current?.focus();
        inputRef.current?.setSelectionRange(pos, pos);
      });
    },
    [value],
  );

  const onComposerKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (mentionSuggestions.length > 0) {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setMentionIndex((current) => (current + 1) % mentionSuggestions.length);
        return;
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        setMentionIndex((current) => (current - 1 + mentionSuggestions.length) % mentionSuggestions.length);
        return;
      }
      if (event.key === 'Enter') {
        event.preventDefault();
        applyMention(mentionSuggestions[mentionIndex] ?? mentionSuggestions[0]);
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        setMentionSuggestions([]);
        return;
      }
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      void handleSend();
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
    }
  };

  const isOwn = (message: ShoutBoxMessage): boolean => message.username.toLowerCase() === username.toLowerCase();
  // A message is recallable by its sender only within the 24 h window from creation (server enforces the same
  // boundary; this mirrors it so the button only shows while recall is still possible). Uses the ticked `nowMs`,
  // never Date.now(), to stay pure in render.
  const recallAllowed = (message: ShoutBoxMessage): boolean =>
    isOwn(message) &&
    message.recalled_at === null &&
    nowMs - new Date(message.created_at).getTime() <= SHOUT_BOX_RECALL_WINDOW_MS;

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Mở QLDALÔ"
          title="QLDALÔ"
          className="group fixed right-5 bottom-16 z-[60] grid size-10 cursor-pointer place-items-center rounded-full border border-fb-border bg-white shadow-[0_8px_24px_-6px_rgba(0,132,255,0.5)] outline-none transition-transform hover:scale-105 focus-visible:ring-2 focus-visible:ring-fb-blue"
        >
          <MessengerLogo className="size-6" weight="fill" aria-hidden="true" style={{ color: MESSENGER_BLUE }} />
        </button>
      )}
      {open && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[80]" onMouseDown={close} role="presentation">
          {/* Light frosted blur outside the popup (~30%): the page stays readable but blurred behind it. */}
          <div aria-hidden="true" className="absolute inset-0 bg-fb-text-primary/30 backdrop-blur-xs" />
          <div
            aria-label="QLDALÔ"
            aria-modal="true"
            className="absolute bottom-16 right-5 flex max-h-[80dvh] w-[min(26.4rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-xl border border-fb-border bg-fb-surface shadow-2xl"
            onMouseDown={(event) => event.stopPropagation()}
            role="dialog"
          >
            <div className="flex items-center gap-2 border-b border-fb-border bg-fb-surface px-4 py-2.5">
              <span className="relative flex size-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60" style={{ backgroundColor: MESSENGER_BLUE }} />
                <span className="relative inline-flex size-2.5 rounded-full" style={{ backgroundColor: MESSENGER_BLUE }} />
              </span>
              <p className="flex-1 truncate text-sm font-bold text-fb-text-primary">QLDALÔ</p>
              <button
                type="button"
                aria-label="Đóng QLDALÔ"
                onClick={close}
                className="inline-flex size-8 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-fb-text-secondary transition-colors hover:bg-fb-control hover:text-fb-text-primary"
              >
                <X className="size-5" weight="bold" aria-hidden="true" />
              </button>
            </div>

            {/* Message list — fills the popup (which itself caps at 80% of the viewport height), the rest of the
                space going to the composer below. */}
            <div ref={listRef} className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-3 py-3">
              {messages.length === 0 && (
                <p className="px-2 py-6 text-center text-xs text-fb-text-secondary">Chưa có tin nhắn nào. Hãy là người đầu tiên nhắn!</p>
              )}
              {messages.map((message) => {
                const own = isOwn(message);
                // True when this message @-tags the viewer — its bubble gets a red outline (REQ-20261211-03).
                const mentioned = message.mentions.some((name) => name.toLowerCase() === username.toLowerCase());
                return (
                  <div
                    key={message.id}
                    data-message-id={message.id}
                    className={cn('group flex items-center gap-1.5', own ? 'justify-end' : 'justify-start')}
                  >
                    {/* Inline "{username}:{content}" — no line break; own messages right-aligned, others left.
                        Smaller font (text-xs), no per-message border (background only). The timestamp sits OUTSIDE the
                        colored bubble (no background) so it reads as plain meta, not part of the chat text. Bubble
                        background: none for recalled messages, grey for the viewer's own, elevated surface for others;
                        a red outline when the message @-tags the viewer. */}
                    {own && <span className="shrink-0 text-xs text-fb-text-secondary opacity-60">{timeOf(message.created_at)}</span>}
                    <div
                      className={cn(
                        'inline-block max-w-[85%] rounded-lg px-3 py-1.5 text-xs leading-snug text-fb-text-primary',
                        message.recalled_at !== null
                          ? 'bg-transparent'
                          : own
                            ? 'rounded-tr-none bg-fb-control'
                            : 'rounded-tl-none bg-fb-surface-muted',
                        mentioned && 'ring-2 ring-status-danger',
                      )}
                    >
                      <span className={cn('font-bold', own ? 'text-fb-blue' : 'text-[var(--color-text-brand)]')}>{message.username}</span>
                      <span className="text-fb-text-primary">{': '}</span>
                      <span className="break-words text-fb-text-primary">{renderContent(message.content, message.mentions)}</span>
                    </div>
                    {!own && <span className="shrink-0 text-xs text-fb-text-secondary opacity-60">{timeOf(message.created_at)}</span>}
                    {recallAllowed(message) && (
                      <button
                        type="button"
                        aria-label="Thu hồi tin nhắn"
                        title="Thu hồi tin nhắn"
                        onClick={() => void handleRecall(message.id)}
                        className="grid size-6 shrink-0 cursor-pointer place-items-center rounded-full border-0 bg-transparent text-fb-text-secondary opacity-0 transition-opacity hover:bg-fb-control hover:text-status-danger focus-visible:opacity-100 group-hover:opacity-100"
                      >
                        <ArrowCounterClockwise className="size-3.5" aria-hidden="true" />
                      </button>
                    )}
                    {canModerate && (
                      <button
                        type="button"
                        aria-label="Xoá tin nhắn"
                        title="Xoá tin nhắn"
                        onClick={() => void handleDelete(message.id)}
                        className="grid size-6 shrink-0 cursor-pointer place-items-center rounded-full border-0 bg-transparent text-fb-text-secondary opacity-0 transition-opacity hover:bg-fb-control hover:text-status-danger focus-visible:opacity-100 group-hover:opacity-100"
                      >
                        <Trash className="size-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Composer — ~10% of the popup height, with the @-suggestion popup above the input. */}
            <div className="border-t border-fb-border bg-fb-surface px-3 py-2.5">
              <div className="relative">
                {mentionSuggestions.length > 0 && (
                  <div className="absolute bottom-full left-0 mb-1 w-full overflow-hidden rounded-lg border border-fb-border bg-fb-surface shadow-2xl">
                    {mentionSuggestions.map((suggestion, index) => (
                      <button
                        key={suggestion}
                        type="button"
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => applyMention(suggestion)}
                        onMouseEnter={() => setMentionIndex(index)}
                        className={cn(
                          'block w-full cursor-pointer truncate px-3 py-1.5 text-left text-xs',
                          index === mentionIndex ? 'bg-fb-blue-soft text-fb-blue' : 'text-fb-text-primary hover:bg-fb-control',
                        )}
                      >
                        @{suggestion}
                      </button>
                    ))}
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <input
                    ref={inputRef}
                    value={value}
                    onChange={(event) => setValue(event.target.value)}
                    onKeyDown={onComposerKeyDown}
                    maxLength={SHOUT_BOX_MAX_LENGTH}
                    placeholder="Nhập tin nhắn… dùng @ để tag"
                    aria-label="Tin nhắn"
                    className="min-w-0 flex-1 rounded-full border border-fb-border bg-fb-surface-muted px-3.5 py-2 text-sm text-fb-text-primary outline-none placeholder:text-fb-text-secondary focus:border-fb-blue"
                  />
                  <button
                    type="button"
                    onClick={() => void handleSend()}
                    disabled={!canSend}
                    aria-label="Gửi"
                    className={cn(
                      'relative inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 overflow-hidden rounded-full border-0 px-3.5 text-sm font-bold text-white transition-opacity focus-visible:ring-2 focus-visible:ring-fb-blue',
                      canSend ? 'hover:opacity-90' : 'cursor-not-allowed',
                    )}
                    style={{ backgroundColor: MESSENGER_BLUE }}
                  >
                    {/* Cooldown fill: while WAIT, a translucent overlay covers the left of the button and shrinks
                        each tick, so the primary colour visibly spreads from the right toward the left as the
                        5 s cooldown drains. When it reaches 0 the overlay unmounts → the button is fully blue and
                        enabled (SEND). */}
                    {timeoutActive && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-y-0 left-0 bg-white/30"
                        style={{ width: `${remainingCooldownRatio * 100}%`, transition: 'width 1s linear' }}
                      />
                    )}
                    <span className="relative z-10 inline-flex items-center gap-1.5">
                      <PaperPlaneTilt className="size-4" weight="bold" aria-hidden="true" />
                      {timeoutActive ? 'WAIT' : 'SEND'}
                    </span>
                  </button>
                </div>
              </div>
              {error && !cooldownMs && <p className="mt-1.5 px-1 text-xs text-status-danger">{error}</p>}
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
