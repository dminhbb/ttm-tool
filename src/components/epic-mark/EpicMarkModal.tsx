'use client';

import * as React from 'react';
import type { Icon } from '@phosphor-icons/react';
import {
  Briefcase, Buildings, CalendarBlank, CalendarCheck, CalendarPlus, CalendarX, ChatCircleText, ChatsCircle, CheckCircle,
  CircleHalf,
  ClockCountdown, Eye, FileText, FlagCheckered, Gauge, Hash, Info, ShieldCheck, TreeStructure, Warning, WarningCircle, ListNumbers, PaperPlaneRight, SealCheck, Stack, Tag, Trash, UserCircle, UsersThree,
} from '@phosphor-icons/react';
import { JiraLinkButton } from '@/components/epic-alerts/JiraLinkButton';
import { EpicAlertTimeline } from '@/components/epic-alerts/EpicAlertTimeline';
import { EpicFailExplainGrid, EpicFailVerdictBadges } from '@/components/epic-browser/EpicFailExplain';
import { EpicIssuesTree } from '@/components/epic-browser/EpicIssuesTree';
import { TtmCalendarTab } from '@/components/epic-mark/TtmCalendarTab';
import { TableSkeleton } from '@/components/ui/Skeleton';
import type { DataReviewIssue } from '@/lib/data-review-types';
import { Badge, type BadgeProps } from '@/components/ui/Badge';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Modal } from '@/components/ui/Modal';
import { showToast } from '@/components/ui/Toast';
import { Tooltip } from '@/components/ui/Tooltip';
import { UserAvatar } from '@/components/game/UserAvatar';
import type { EpicBrowserSummary } from '@/lib/epic-browser-service';
import {
  EPIC_COMMENT_MAX_LENGTH, formatCommentStamp, normalizeCommentText, type EpicCommentEntry, type EpicTaskStatus,
} from '@/lib/epic-mark-format';
import type { ScoringNote } from '@/lib/epic-scoring-notes';
import type { FindingGroup } from '@/lib/scoring/catalog';
import { cn } from '@/lib/utils';
import { useJiraViewIssueUrl } from '@/lib/use-jira-view-issue-url';

/**
 * Popup "Thông tin Epic" (formerly "Review Notes" / "Mark & Comment", renamed 2026-11-17) of one Epic: the header
 * carries the Epic key / summary and switches — "Epic ngoại lệ" (TTM Black listed, ADMIN/SUPERADMIN), "Ẩn epic"
 * (personal Hide) and "Giao việc" (To do / Done, shared). Below, two cards: the Epic's facts grouped into
 * "Thông tin chung" / "Thông tin dự án" on the left; on the right a frame with five tabs — "Comment", "TTM Calendar",
 * "Scoring", "Duyệt Epic" (issue tree) and "Giải trình Fail TTM". `onChanged` is called once on close when something
 * was saved, so the list behind can refresh.
 * 2026-11-11 (owner): the popup gained the "Duyệt Epic" and "Giải trình Fail TTM" tabs.
 * 2026-11-20 (owner): added the "TTM Calendar" tab (reuses the TTM Calculator phase timeline for this Epic).
 * 2026-11-17 (owner): renamed to "Thông tin Epic", +20% size, added "Epic ngoại lệ" toggle, warning dot on the
 * "Giải trình Fail TTM" tab when the Epic has a missing fail reason. Replaces the "Duyệt Epic" popup everywhere.
 * 2026-12-10 (REQ-20261210-06, owner): added a last tab "Lịch sử cảnh báo" (the Epic's alert timeline, moved here from
 * the retired standalone "Epic history" popup) — "Thông tin Epic" is now the single popup for an Epic's detail.
 * `initialTab` (default 'COMMENT') lets a caller open straight onto that tab, e.g. an alert icon on an Epic with history.
 */

type FrameTabKey = 'BROWSE' | 'CALENDAR' | 'COMMENT' | 'FAIL' | 'SCORING' | 'ALERT';

/** Tab "Duyệt Epic": the issue tree, fetched once from the "Duyệt Epic" API when the tab is first shown. */
function EpicTreeTab({ epicKey }: { epicKey: string }) {
  const [root, setRoot] = React.useState<DataReviewIssue | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  React.useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch(`/api/epic-browser?epicKey=${encodeURIComponent(epicKey)}`, { signal: controller.signal });
        const data = (await response.json()) as { error?: string; root?: DataReviewIssue | null };
        if (controller.signal.aborted) return;
        if (!response.ok || !data.root) setError(data.error ?? 'Không thể tải cây Epic.');
        else setRoot(data.root);
      } catch {
        if (!controller.signal.aborted) setError('Không thể kết nối máy chủ.');
      }
    })();
    return () => controller.abort();
  }, [epicKey]);
  if (error) return <p className="m-0 text-sm text-status-danger">{error}</p>;
  if (!root) return <TableSkeleton rows={6} />;
  return <EpicIssuesTree root={root} />;
}

interface TaskState {
  status: EpicTaskStatus;
  updatedAt: string | null;
  updatedByName: string | null;
}

interface MarkPayload {
  /** False under "Xem dưới quyền": the previewed user's Hide is shown but not changed for them. */
  canToggleHidden: boolean;
  /** False for an Epic reached only through "Quyền xem": read-only, no comment box. */
  canComment?: boolean;
  /** ADMIN / SUPERADMIN may toggle "Epic ngoại lệ" (TTM Black listed) — same rule as "Duyệt Epic". */
  canEditBlackList: boolean;
  /** The viewer may switch "Giao việc": a PM/SM of the Epic or ADMIN and above (never under "Xem dưới quyền"). */
  canToggleTask: boolean;
  comments: EpicCommentEntry[];
  epicName: string;
  /** The viewer hid this Epic (Hide is personal). */
  isHidden: boolean;
  ownerName: string;
  /** Tab "Scoring": the Epic's active Scoring Service badges with their explanations. */
  scoring: ScoringNote[];
  summary: EpicBrowserSummary | null;
  task: TaskState;
  /** Username of the viewer — the name their comments are saved under. */
  viewerName: string;
}

function formatDate(value: string | null | undefined): string {
  if (!value) return '-';
  const date = new Date(value.length <= 10 ? `${value}T00:00:00` : value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat('vi-VN').format(date);
}

/** Jira sends "None" for an empty crawl field (the crawl tool "NULL"). */
function crawlText(value: string | null | undefined): string {
  const text = value?.trim() ?? '';
  return text && !['none', 'null'].includes(text.toLowerCase()) ? text : '-';
}

/** Status of the Epic as a status Badge: finished → success, Cancelled → neutral, anything still open → warning. */
function StatusValue({ status }: { status: string | null | undefined }) {
  const text = status?.trim() ?? '';
  if (!text) return <>-</>;
  const normalized = text.toUpperCase();
  const variant = ['RELEASED', 'MVP DONE', 'MVPDONE', 'DONE', 'R4GOLIVE'].includes(normalized) ? 'success' : normalized === 'CANCELLED' ? 'neutral' : 'warning';
  return <Badge dot variant={variant}>{text}</Badge>;
}

/** A classification (Epic type, level) is a Tag, not a status. */
function TagValue({ text }: { text: string | null | undefined }) {
  return text ? <span className="ias-tag ias-tag-brand">{text}</span> : <>-</>;
}

/** A pass/fail verdict badge for the "Đánh giá" row — green for PASS, red for FAIL, nothing for any other verdict
 * (DATA_ANOMALY / EXCLUDED / PENDING / N_A / no row): so an Epic without a definitive pass/fail assessment leaves
 * the "Đánh giá" row's value blank. */
function VerdictBadge({ verdict, label }: { verdict: string | undefined; label?: string }) {
  const isPass = verdict === 'PASS';
  if (!isPass && verdict !== 'FAIL') return null;
  return (
    <span className={cn(
      'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold shadow-xs',
      isPass ? 'bg-status-success-soft text-status-success border-status-success' : 'bg-status-danger-soft text-status-danger border-status-danger'
    )}>
      {isPass
        ? <CheckCircle className="size-3.5 text-status-success" weight="bold" />
        : <WarningCircle className="size-3.5 text-status-danger" weight="bold" />}
      <span>{label ?? (isPass ? 'Pass' : 'Fail')}</span>
    </span>
  );
}

interface InfoRow {
  icon: Icon;
  label: string;
  value: React.ReactNode;
}

function generalRows(summary: EpicBrowserSummary | null): InfoRow[] {
  return [
    // "Đánh giá" (2026-11-17): pass/fail TTM-CNTT and TTM-E2E verdict badges; blank when neither axis has a definitive verdict.
    { icon: Gauge, label: 'Đánh giá', value: (
      <span className="flex flex-wrap items-center gap-2">
        <VerdictBadge verdict={summary?.ttmCnttVerdict} label={summary?.ttmCnttVerdictLabel} />
        <VerdictBadge verdict={summary?.ttmE2eVerdict} label={summary?.ttmE2eVerdictLabel} />
      </span>
    ) },
    { icon: CircleHalf, label: 'Trạng thái', value: <StatusValue status={summary?.status} /> },
    { icon: CalendarPlus, label: 'Ngày tạo', value: formatDate(summary?.createdDate) },
    { icon: CalendarBlank, label: 'Ngày bắt đầu (T1)', value: formatDate(summary?.startDate) },
    // Epic_Real_Start_Date of the crawl tool (V16.1, 2026-11-04).
    { icon: CalendarBlank, label: 'Actual Start Date', value: formatDate(summary?.epicRealStartDate) },
    { icon: FlagCheckered, label: 'R4G Date', value: (
      <span>
        {formatDate(summary?.r4gDate)}
        {/* "Epic extra day(s)" (REQ-20261130-06): "(+N)" bổ nghĩa cạnh R4G Date khi epic_extra_day > 0. */}
        {summary && summary.epicExtraDay != null && summary.epicExtraDay > 0 ? <span className="ttm-strip-extra">(+{summary.epicExtraDay})</span> : null}
      </span>
    ) },
    // "Epic extra day(s)" (REQ-20261130-06) — ngay dưới R4G Date vì bổ nghĩa cho nó; hiện cả khi = 0.
    { icon: CalendarPlus, label: 'Epic extra day(s)', value: summary ? String(summary.epicExtraDay ?? 0) : null },
    { icon: CalendarX, label: 'Due Date', value: formatDate(summary?.dueDate) },
    { icon: CalendarCheck, label: 'Ngày duyệt YT (T0)', value: formatDate(summary?.ideaApprovedDate) },
    // Change_ID / Change_ID_AMT (2026-11-09, rule "Thiếu Change ID").
    { icon: Hash, label: 'Change ID', value: <span className="break-all">{crawlText(summary?.changeId)}</span> },
    { icon: Hash, label: 'Change ID AMT', value: <span className="break-all">{crawlText(summary?.changeIdAmt)}</span> },
    // epic_pentest_status (2026-11-09): Done = phase PENTEST done.
    { icon: ShieldCheck, label: 'Trạng thái pentest', value: crawlText(summary?.pentestStatus) },
    // Import layer (aggregated_at) the Epic's facts come from (owner 2026-11-09).
    { icon: Stack, label: 'Lớp dữ liệu', value: formatDate(summary?.dataLayerDate) },
  ];
}

function projectRows(summary: EpicBrowserSummary | null, ownerName: string): InfoRow[] {
  const level = summary?.requirementLevel;
  return [
    { icon: Tag, label: 'Phân loại Epic', value: <TagValue text={summary?.epicType || summary?.epicComplexityType} /> },
    { icon: ListNumbers, label: 'Requirement Level', value: <TagValue text={level ? (level.startsWith('Mức') ? level : `Mức ${level}`) : null} /> },
    { icon: Briefcase, label: 'Tên dự án', value: summary?.projectName || '-' },
    { icon: UserCircle, label: 'PM/SM', value: ownerName || '-' },
    { icon: Buildings, label: 'Domain', value: summary?.domainName || '-' },
    { icon: UsersThree, label: 'Đơn vị yêu cầu', value: summary?.requestingUnit || '-' },
    { icon: SealCheck, label: 'TTM-applied', value: crawlText(summary?.ttmApplied) },
    { icon: ClockCountdown, label: 'Except-TTM-plan', value: crawlText(summary?.exceptTtmPlan) },
  ];
}

function InfoSection({ icon: SectionIcon, rows, title }: { icon: Icon; rows: InfoRow[]; title: string }) {
  return (
    <section className="px-4 py-3.5">
      <h3 className="m-0 mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-fb-text-primary">
        <SectionIcon className="size-4 text-[var(--color-text-brand)]" weight="fill" aria-hidden="true" />
        {title}
      </h3>
      <dl className="m-0 space-y-2.5 text-[13px]">
        {rows.map(({ icon: RowIcon, label, value }) => (
          <div className="flex items-center gap-2.5" key={label}>
            <dt className="flex w-40 shrink-0 items-center gap-2 text-fb-text-secondary">
              <RowIcon className="size-4 shrink-0 text-fb-text-placeholder" aria-hidden="true" />
              {label}
            </dt>
            <dd className="m-0 min-w-0 break-words font-semibold text-fb-text-primary">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** Soft avatar tones (design tokens, dark-mode aware); a user keeps the same tone everywhere. */
const AVATAR_TONES = [
  'bg-fb-blue-soft text-fb-blue',
  'bg-status-success-soft text-status-success',
  'bg-fb-accent-soft text-fb-accent',
  'bg-status-warning-soft text-status-warning',
];

function avatarTone(name: string): string {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

function CommentThread({ comments, disabled, onDelete }: { comments: EpicCommentEntry[]; disabled: boolean; onDelete: (comment: EpicCommentEntry) => void }) {
  if (comments.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 py-10 text-center text-fb-text-secondary">
        <ChatsCircle className="size-8 text-fb-text-placeholder" aria-hidden="true" />
        <p className="m-0 text-xs">Chưa có comment nào — hãy viết comment đầu tiên ở ô phía trên.</p>
      </div>
    );
  }
  return (
    <ol className="m-0 list-none space-y-4 p-0">
      {comments.map((comment) => (
        <li className="flex gap-3" key={comment.id}>
          <UserAvatar
            userId={comment.isSystem ? null : comment.userId}
            size={36}
            fallback={(
              <span aria-hidden="true" className={cn('flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-bold uppercase', avatarTone(comment.userName))}>
                {comment.userName.trim().charAt(0) || '?'}
              </span>
            )}
          />
          <div className="min-w-0 flex-1">
            <div className="text-[13px] font-bold leading-tight text-fb-text-primary">{comment.userName}</div>
            <div className="mt-0.5 text-[11px] tabular-nums text-fb-text-secondary">{formatCommentStamp(comment.createdAt)}</div>
            <div className="mt-1.5 flex items-start gap-1.5">
              <p className={cn('ttm-chat-bubble m-0 inline-block min-w-0 max-w-full break-words whitespace-pre-wrap rounded-xl rounded-tl-sm px-3 py-2 text-[13px]', (comment.isSystem || comment.isDeleted) && 'italic opacity-80')}>
                {comment.content}
              </p>
              {comment.canDelete && (
                <Tooltip className="inline-flex w-auto shrink-0" content="Xóa comment của bạn" side="top">
                  <button
                    aria-label="Xóa comment của bạn"
                    className="inline-flex size-7 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent text-fb-text-placeholder outline-none transition-colors hover:bg-fb-control hover:text-status-danger focus-visible:ring-2 focus-visible:ring-fb-blue disabled:cursor-not-allowed disabled:opacity-40"
                    disabled={disabled}
                    onClick={() => onDelete(comment)}
                    type="button"
                  >
                    <Trash className="size-4" aria-hidden="true" />
                  </button>
                </Tooltip>
              )}
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}

/** A tab of the right-hand frame ("Comment", "Scoring"). */
function FrameTab({ active, icon: TabIcon, label, onSelect, trailing }: { active: boolean; icon: Icon; label: string; onSelect: () => void; trailing?: React.ReactNode }) {
  return (
    <button
      aria-selected={active}
      className={cn(
        '-mb-px inline-flex cursor-pointer items-center gap-1.5 border-0 border-b-2 bg-transparent px-1 py-2.5 text-[13px] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-fb-blue',
        active ? 'border-[var(--color-bg-brand)] font-bold text-[var(--color-text-brand)]' : 'border-transparent font-semibold text-fb-text-secondary hover:text-fb-text-primary',
      )}
      onClick={onSelect}
      role="tab"
      type="button"
    >
      <TabIcon className="size-4" weight={active ? 'fill' : 'regular'} aria-hidden="true" />
      {label}
      {trailing}
    </button>
  );
}

/** Badge tone by finding group: failed verdict, alert, what to do, passed verdict, neutral note. */
const GROUP_BADGE_VARIANT: Record<FindingGroup, BadgeProps['variant']> = {
  ALERT: 'warning',
  FAIL: 'danger',
  NOTE: 'neutral',
  PASS: 'success',
  RECOMMENDATION: 'info',
};

/** Tab "Scoring" (owner 2026-10-28): one row per active Scoring Service badge — badge left, the Epic's own explanation right. */
function ScoringTable({ epicKey, notes }: { epicKey: string; notes: ScoringNote[] }) {
  if (notes.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 py-10 text-center text-fb-text-secondary">
        <Gauge className="size-8 text-fb-text-placeholder" aria-hidden="true" />
        <p className="m-0 text-xs">Epic chưa có badge nào từ Scoring Service (chưa được chấm, hoặc là Epic ngoại lệ).</p>
      </div>
    );
  }
  return (
    <>
      <p className="m-0 mb-2 text-xs text-fb-text-secondary">Đây là các đánh giá của hệ thống đối với epic {epicKey}:</p>
    <div className="overflow-hidden rounded-lg border border-fb-border bg-fb-surface">
      <table className="w-full border-collapse text-[13px]">
        <thead>
          <tr className="bg-fb-surface-muted text-left text-[11px] font-bold tracking-wide text-fb-text-secondary uppercase">
            <th className="w-[40%] px-3 py-2" scope="col">Badge</th>
            <th className="px-3 py-2" scope="col">Giải thích</th>
          </tr>
        </thead>
        <tbody>
          {notes.map((note) => (
            <tr className="border-t border-fb-border align-top" key={note.key}>
              <td className="px-3 py-2.5">
                <Badge className="whitespace-normal text-left" dot variant={GROUP_BADGE_VARIANT[note.group]}>{note.label}</Badge>
              </td>
              <td className="px-3 py-2.5 break-words text-fb-text-primary">{note.message}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </>
  );
}

/** The switch track itself; `onClass` is the track colour while on. */
function SwitchTrack({ checked, disabled, label, onChange, onClass = 'bg-[var(--color-bg-brand)]' }: {
  checked: boolean;
  disabled: boolean;
  label: string;
  onChange: (next: boolean) => void;
  onClass?: string;
}) {
  return (
    <button
      aria-checked={checked}
      aria-label={label}
      className={cn(
        'relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors outline-none focus-visible:ring-2 focus-visible:ring-fb-blue disabled:cursor-not-allowed disabled:opacity-50',
        checked ? onClass : 'bg-fb-border',
      )}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      role="switch"
      type="button"
    >
      <span className={cn('inline-block size-4 rounded-full bg-white shadow transition-transform', checked ? 'translate-x-[18px]' : 'translate-x-0.5')} />
    </button>
  );
}

/** The ⓘ of a header switch — the app's shared Tooltip in `multiline` mode, so long text wraps inside its frame. */
function SwitchInfo({ info, label }: { info: string; label: string }) {
  return (
    <Tooltip className="inline-flex w-auto" content={info} multiline side="bottom">
      <span className="inline-flex text-fb-text-secondary" aria-label={`Giải thích ${label}`} role="img">
        <Info className="size-4" aria-hidden="true" />
      </span>
    </Tooltip>
  );
}

const SWITCH_PILL_CLASS = 'flex items-center gap-2 rounded-full border border-fb-border bg-fb-surface px-2.5 py-1 text-xs font-semibold text-fb-text-primary shadow-xs';

/** "Ẩn epic": switch, label, ⓘ. */
function HiddenSwitch({ checked, disabled, info, onChange }: { checked: boolean; disabled: boolean; info: string; onChange: (next: boolean) => void }) {
  return (
    <div className={SWITCH_PILL_CLASS}>
      <SwitchTrack checked={checked} disabled={disabled} label="Ẩn epic" onChange={onChange} />
      <span className="whitespace-nowrap">Ẩn epic</span>
      <SwitchInfo info={info} label="Ẩn epic" />
    </div>
  );
}

interface BlackListApiErrorResponse {
  error?: string;
}

/** "Epic ngoại lệ" — the same toggle design as "Ẩn epic" (SwitchTrack in a pill): FALSE = toggle OFF, TRUE = toggle ON.
 * Only ADMIN/SUPERADMIN may change it; toggling asks for confirmation, then PATCHes /api/black-listed-epics. */
function BlackListSwitch({ canEdit, disabled, epicKey, initialValue, onValueChange }: {
  canEdit: boolean;
  disabled: boolean;
  epicKey: string;
  initialValue: boolean;
  onValueChange: (next: boolean) => void;
}) {
  const [value, setValue] = React.useState(initialValue);
  const [saving, setSaving] = React.useState(false);
  const [confirmOpen, setConfirmOpen] = React.useState(false);

  // Re-sync the local value when the parent's value changes (adjusting state during render instead of
  // in an effect, so there's no extra cascading render).
  const [syncedInitialValue, setSyncedInitialValue] = React.useState(initialValue);
  if (syncedInitialValue !== initialValue) {
    setSyncedInitialValue(initialValue);
    setValue(initialValue);
  }

  const handleToggle = async () => {
    if (!canEdit || saving) return;
    const nextValue = !value;
    const prevValue = value;
    setValue(nextValue);
    setSaving(true);
    try {
      const response = await fetch('/api/black-listed-epics', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ blackListed: nextValue, epicKey }),
      });
      const data = (await response.json()) as BlackListApiErrorResponse;
      if (!response.ok) throw new Error(data.error ?? 'Không thể lưu TTM Black listed.');
      showToast(
        nextValue
          ? `Cảnh báo: Epic ${epicKey} đã được chuyển sang Epic ngoại lệ (TTM Black listed = true) — bị loại khỏi phạm vi tính toán Time to Market!`
          : `Đã bỏ ngoại lệ cho Epic ${epicKey} (TTM Black listed = false). Epic được đưa trở lại tính toán Time to Market.`,
        7000
      );
      onValueChange(nextValue);
    } catch (requestError: unknown) {
      setValue(prevValue);
      showToast(requestError instanceof Error ? requestError.message : 'Không thể kết nối API.', 5000);
    } finally {
      setSaving(false);
    }
  };

  const info = canEdit
    ? 'Đánh dấu Epic này ngoại lệ sẽ loại khỏi tất cả các tính toán và cảnh báo Time to Market. FALSE = tắt, TRUE = bật. Chỉ ADMIN/SUPERADMIN được đổi.'
    : 'Chỉ ADMIN/SUPERADMIN được đổi trạng thái Epic ngoại lệ.';

  return (
    <>
      <div className={SWITCH_PILL_CLASS}>
        <SwitchTrack checked={value} disabled={disabled || !canEdit || saving} label="Epic ngoại lệ" onChange={() => setConfirmOpen(true)} />
        <span className="whitespace-nowrap">Epic ngoại lệ</span>
        <SwitchInfo info={info} label="Epic ngoại lệ" />
      </div>
      <ConfirmDialog
        cancelLabel="Hủy"
        confirmLabel="Đồng ý"
        description={value
          ? 'Epic sẽ được đưa trở lại các tính toán và cảnh báo Time to Market, bạn có đồng ý không?'
          : 'Đánh dấu Epic này ngoại lệ sẽ loại bỏ khỏi tất cả các tính toán và cảnh báo Time to Market, bạn có đồng ý không?'}
        isOpen={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false);
          void handleToggle();
        }}
        title={value ? 'Xác nhận đưa Epic trở lại TTM' : 'Xác nhận chuyển sang Epic ngoại lệ'}
      />
    </>
  );
}

/** "Giao việc" (owner 2026-10-27): "To do ◯ Done ⓘ" — the current side is bold navy, the other muted; Done turns the track green. */
function TaskSwitch({ disabled, done, info, onChange }: { disabled: boolean; done: boolean; info: string; onChange: (done: boolean) => void }) {
  const sideLabel = (active: boolean, text: string, value: boolean) => (
    <button
      className={cn(
        'cursor-pointer border-0 bg-transparent p-0 text-[13px] whitespace-nowrap transition-colors disabled:cursor-not-allowed',
        active ? 'font-bold text-[var(--color-text-brand)]' : 'font-medium text-fb-text-secondary hover:text-fb-text-primary',
      )}
      disabled={disabled || active}
      onClick={() => onChange(value)}
      tabIndex={-1}
      type="button"
    >
      {text}
    </button>
  );
  return (
    <div className={cn(SWITCH_PILL_CLASS, 'gap-2.5 px-3')}>
      {sideLabel(!done, 'Giao việc: To do', false)}
      <SwitchTrack checked={done} disabled={disabled} label={`Giao việc: ${done ? 'Done' : 'To do'}`} onChange={onChange} onClass="bg-status-success" />
      {sideLabel(done, 'Done', true)}
      <SwitchInfo info={info} label="Giao việc" />
    </div>
  );
}

export function EpicMarkModal({ epicKey, onChanged, onClose, viewAsUserId, initialTab = 'COMMENT' }: { epicKey: string; onChanged?: () => void; onClose: () => void; viewAsUserId?: string; initialTab?: FrameTabKey }) {
  const [payload, setPayload] = React.useState<MarkPayload | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [text, setText] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [tab, setTab] = React.useState<FrameTabKey>(initialTab);
  const [deleting, setDeleting] = React.useState<EpicCommentEntry | null>(null);
  const changedRef = React.useRef(false);
  const viewIssueBaseUrl = useJiraViewIssueUrl();
  const url = `/api/epic-marks/${encodeURIComponent(epicKey)}`;
  // "Xem dưới quyền": read the previewed user's Hide state; writes (comments) still go to `url` as the signed-in user.
  const readUrl = viewAsUserId ? `${url}?viewAsUserId=${encodeURIComponent(viewAsUserId)}` : url;

  React.useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch(readUrl, { signal: controller.signal });
        const data = await response.json();
        if (controller.signal.aborted) return;
        if (!response.ok) setError(data.error ?? 'Không thể tải Review Notes.');
        else setPayload(data);
      } catch {
        if (!controller.signal.aborted) setError('Không thể kết nối máy chủ.');
      }
    })();
    return () => controller.abort();
  }, [readUrl]);

  const request = async (method: 'DELETE' | 'PATCH' | 'POST', body: unknown): Promise<Record<string, unknown> | null> => {
    setSaving(true);
    try {
      const response = await fetch(url, { body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' }, method });
      const data = await response.json();
      if (!response.ok) {
        showToast(data.error ?? 'Không thể lưu.');
        return null;
      }
      changedRef.current = true;
      return data;
    } catch {
      showToast('Không thể kết nối máy chủ.');
      return null;
    } finally {
      setSaving(false);
    }
  };

  const reloadComments = async () => {
    const response = await fetch(readUrl);
    if (response.ok) setPayload(await response.json());
  };

  const handleSend = async () => {
    // Same filter the server applies (epic-mark-format.ts): what is sent is already clean.
    if (text.trim() === '' || saving) return;
    const comment = normalizeCommentText(text);
    if (!comment) {
      showToast('Comment không hợp lệ sau khi lọc ký tự không an toàn — vui lòng nhập lại.');
      return;
    }
    if (await request('POST', { comment })) {
      setText('');
      await reloadComments();
    }
  };

  const handleDeleteConfirmed = async () => {
    const target = deleting;
    setDeleting(null);
    if (!target) return;
    const data = await request('DELETE', { commentId: target.id });
    if (data) {
      setPayload((prev) => (prev ? { ...prev, comments: data.comments as EpicCommentEntry[] } : prev));
      showToast('Đã xóa comment.');
    }
  };

  const handleHiddenToggle = async (hidden: boolean) => {
    if (!payload?.canToggleHidden) return;
    const data = await request('PATCH', { hidden });
    if (data) {
      setPayload((prev) => (prev ? { ...prev, comments: data.comments as EpicCommentEntry[], isHidden: data.isHidden as boolean } : prev));
      showToast(hidden ? `Đã ẩn Epic ${epicKey} khỏi danh sách Quản trị Epic của bạn.` : `Đã bỏ ẩn Epic ${epicKey}.`);
    }
  };

  const handleTaskToggle = async (done: boolean) => {
    if (!payload?.canToggleTask) return;
    const data = await request('PATCH', { taskStatus: done ? 'DONE' : 'TODO' });
    if (data) {
      setPayload((prev) => (prev ? { ...prev, task: data.task as TaskState } : prev));
      showToast(done ? `Đã báo hoàn thành việc được giao ở Epic ${epicKey}.` : `Epic ${epicKey} chuyển lại To do.`);
    }
  };

  const handleClose = () => {
    if (changedRef.current) onChanged?.();
    onClose();
  };

  const taskDone = payload?.task.status === 'DONE';
  // Plain text with line breaks: the shared Tooltip's `multiline` mode wraps it inside its own capped width.
  const taskInfo = payload ? [
    'Giao việc: Epic có comment được coi là đã giao việc cho PM/SM. PM/SM chuyển Done để báo người giao rằng việc đã hoàn thành; mặc định To do.',
    `Chỉ PM/SM của Epic và ADMIN trở lên được đổi.${payload.canToggleTask ? '' : ' Bạn chỉ xem được trạng thái.'}`,
    payload.task.updatedByName && payload.task.updatedAt ? `Cập nhật gần nhất: ${payload.task.updatedByName} — ${formatCommentStamp(payload.task.updatedAt)}` : '',
  ].filter(Boolean).join('\n') : '';

  const title = (
    <span className="flex min-w-0 flex-col">
      {/* REQ-20261130-05: "Thông tin epic {key}" dòng 1 (đậm — h2 Modal font-bold). Phần từ {combo} trở đi xuống
          dòng 2, not bold (bọc font-normal), không truncate để hiện đủ ngày R4G mục tiêu:
          "{combo} . TTM-CNTT/E2E: {x}/{y} . Start date: {start} -> R4G Date mục tiêu {baseline}". */}
      <span className="truncate">Thông tin epic {epicKey}</span>
      {(() => {
        const combo = payload?.summary?.epicComplexityType?.trim() || null;
        if (!combo) return null;
        const cntt = payload?.summary?.ttmCnttBudgetWorkingDays;
        const e2e = payload?.summary?.ttmE2eBudgetWorkingDays;
        return (
          // `whitespace-normal` đè h2 Modal đang `truncate` (nowrap) để dòng combo xuống dòng và hiện đủ.
          <span className="block whitespace-normal font-normal">
            {`${combo}  .  TTM-CNTT/E2E: ${cntt != null ? cntt : '-'}/${e2e != null ? e2e : '-'}  .  Start date: ${formatDate(payload?.summary?.startDate)} -> R4G Date mục tiêu ${formatDate(payload?.summary?.targetR4gDate)}`}
          </span>
        );
      })()}
      {payload && (
        <span className="flex min-w-0 items-center gap-1 text-xs font-medium text-fb-text-secondary">
          <span className="truncate">{[payload.summary?.projectName, payload.epicName].filter(Boolean).join(' / ')}</span>
          <JiraLinkButton epicKey={epicKey} viewIssueBaseUrl={viewIssueBaseUrl} />
        </span>
      )}
    </span>
  );

  const switches = payload && (
    <div className="flex items-center gap-2">
      {payload.summary && (
        <BlackListSwitch
          canEdit={payload.canEditBlackList}
          disabled={saving}
          epicKey={epicKey}
          initialValue={Boolean(payload.summary.ttmBlackListed)}
          onValueChange={(nextVal) => {
            changedRef.current = true;
            setPayload((prev) =>
              prev?.summary ? { ...prev, summary: { ...prev.summary, ttmBlackListed: nextVal } } : prev
            );
          }}
        />
      )}
      <HiddenSwitch
        checked={payload.isHidden}
        disabled={saving || !payload.canToggleHidden}
        info={payload.canToggleHidden
          ? 'Ẩn Epic khỏi danh sách Quản trị Epic của riêng bạn — người khác vẫn thấy bình thường. Tắt để hiện lại.'
          : 'Đang xem dưới quyền người khác: chỉ hiển thị trạng thái ẩn của người đó, không ẩn hộ được.'}
        onChange={(next) => void handleHiddenToggle(next)}
      />
      {/* REQ-20261130-05: chỉ hiện toggle "Giao việc" khi Epic đã được giao việc bằng comment (có ≥1 comment =
          cờ giao việc đã dựng); Epic chưa giao việc thì ẩn toggle. */}
      {payload.comments.length > 0 && (
        <TaskSwitch
          disabled={saving || !payload.canToggleTask}
          done={taskDone}
          info={taskInfo}
          onChange={(next) => void handleTaskToggle(next)}
        />
      )}
    </div>
  );

  return (
    // 2026-11-17: 1318px + 20% = ~1582px; the right frame takes 70% of the body (grid 3fr / 7fr below).
    <Modal actions={switches} icon={ChatCircleText} isOpen maxWidth="xl" maxWidthClassName="max-w-[1582px]" onClose={handleClose} title={title}>
      {error ? (
        <p className="m-0 text-sm text-status-danger">{error}</p>
      ) : !payload ? (
        <p className="m-0 text-sm text-fb-text-secondary">Đang tải…</p>
      ) : (
        // Fixed body height (owner 2026-10-28: +5% over the old natural ~538px; 2026-11-17: +20% to ~678px;
        // 2026-11-17 late: +10% more to ~746px), so switching tabs never resizes the popup.
        <div className="grid grid-cols-1 gap-4 md:h-[min(746px,65dvh)] md:grid-cols-[minmax(0,3fr)_minmax(0,7fr)]">
          <div className="divide-y divide-fb-border overflow-hidden rounded-xl border border-fb-border bg-fb-surface md:overflow-y-auto">
            <InfoSection icon={FileText} rows={generalRows(payload.summary)} title="Thông tin chung" />
            <InfoSection icon={Briefcase} rows={projectRows(payload.summary, payload.ownerName)} title="Thông tin dự án" />
          </div>

          {/* Chat frame (owner 2026-10-27): light grey, the input on top, newest comment first below it. */}
          <div className="ttm-chat-frame flex min-h-[441px] flex-col overflow-hidden rounded-xl border border-fb-border md:h-full md:min-h-0">
            <div className="flex shrink-0 gap-4 border-b border-fb-border px-4" role="tablist" aria-label="Thông tin Epic">
              <FrameTab active={tab === 'COMMENT'} icon={ChatCircleText} label={`Comment (${payload.comments.length})`} onSelect={() => setTab('COMMENT')} />
              <FrameTab active={tab === 'CALENDAR'} icon={CalendarBlank} label="TTM Calendar" onSelect={() => setTab('CALENDAR')} />
              <FrameTab active={tab === 'SCORING'} icon={Gauge} label={`Scoring (${payload.scoring.length})`} onSelect={() => setTab('SCORING')} />
              <FrameTab active={tab === 'BROWSE'} icon={TreeStructure} label="Duyệt Epic" onSelect={() => setTab('BROWSE')} />
              <FrameTab active={tab === 'FAIL'} icon={WarningCircle} label="Giải trình Fail TTM" onSelect={() => setTab('FAIL')} trailing={
                payload.summary?.hasMissingFailReason
                  ? <span className="ml-1 inline-flex size-4 items-center justify-center rounded-full bg-status-danger text-white" title="Epic bị đánh giá Thiếu lý do Fail TTM"><Warning className="size-2.5" weight="fill" aria-hidden="true" /></span>
                  : undefined
              } />
              {/* "Lịch sử cảnh báo" (REQ-20261210-06, owner 10/12/2026): tab cuối — the Epic's alert timeline,
                  moved here from the retired standalone "Epic history" popup so "Thông tin Epic" is the single detail popup. */}
              <FrameTab active={tab === 'ALERT'} icon={ClockCountdown} label="Lịch sử cảnh báo" onSelect={() => setTab('ALERT')} />
            </div>
            {tab === 'CALENDAR' ? (
              <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4" role="tabpanel">
                <TtmCalendarTab summary={payload.summary} />
              </div>
            ) : tab === 'SCORING' ? (
              <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4" role="tabpanel">
                <ScoringTable epicKey={epicKey} notes={payload.scoring} />
              </div>
            ) : tab === 'BROWSE' ? (
              <div className="min-h-0 flex-1 overflow-auto px-4 py-4" role="tabpanel">
                <EpicTreeTab epicKey={epicKey} />
              </div>
            ) : tab === 'FAIL' ? (
              <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4" role="tabpanel">
                <EpicFailVerdictBadges summary={payload.summary} />
                <EpicFailExplainGrid summary={payload.summary} />
              </div>
            ) : tab === 'ALERT' ? (
              <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4" role="tabpanel">
                <EpicAlertTimeline epicKey={epicKey} />
              </div>
            ) : (<>
            {payload.canComment === false ? (
              // "Quyền xem" Epic (owner 2026-11-01): read-only — no comment box.
              <div className="flex shrink-0 items-center gap-2 border-b border-fb-border px-4 py-3 text-xs text-fb-text-secondary" role="tabpanel">
                <Eye className="size-4 shrink-0" aria-hidden="true" />
                Epic này chỉ nằm trong Quyền xem của bạn — xem được comment và Scoring, không comment được.
              </div>
            ) : (
            <div className="shrink-0 border-b border-fb-border px-4 py-3" role="tabpanel">
              <div className="flex items-center gap-2">
                <label className="sr-only" htmlFor="epic-mark-comment">Comment của {payload.viewerName}</label>
                <input
                  className="ui-input form-control-compact min-w-0 flex-1 rounded-lg placeholder:text-fb-text-placeholder"
                  id="epic-mark-comment"
                  maxLength={EPIC_COMMENT_MAX_LENGTH}
                  onChange={(event) => setText(event.target.value)}
                  onKeyDown={(event) => {
                    // Enter sends; ignored while a Vietnamese IME is still composing the word.
                    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                      event.preventDefault();
                      void handleSend();
                    }
                  }}
                  placeholder={`Nhập comment (tối đa ${EPIC_COMMENT_MAX_LENGTH} ký tự)…`}
                  readOnly={saving}
                  value={text}
                />
                <button
                  aria-label="Gửi comment"
                  className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-[var(--color-bg-brand)] text-white transition-opacity outline-none hover:opacity-90 focus-visible:ring-2 focus-visible:ring-fb-blue disabled:cursor-not-allowed disabled:opacity-40"
                  disabled={saving || text.trim() === ''}
                  onClick={() => void handleSend()}
                  type="button"
                >
                  <PaperPlaneRight className="size-4" weight="fill" aria-hidden="true" />
                </button>
              </div>
              <div className="mt-1 flex justify-between text-[11px] text-fb-text-placeholder">
                <span>Comment với tên <strong className="text-fb-text-secondary">{payload.viewerName}</strong> · Enter để gửi</span>
                <span className="tabular-nums">{text.length}/{EPIC_COMMENT_MAX_LENGTH}</span>
              </div>
            </div>
            )}
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
              <CommentThread comments={payload.comments} disabled={saving} onDelete={setDeleting} />
            </div>
            </>)}
          </div>
        </div>
      )}
      <ConfirmDialog
        confirmLabel="Xóa"
        description="Nội dung comment sẽ được thay bằng dòng ~~deleted~~ và không thể khôi phục hay xóa tiếp. Bạn có chắc muốn xóa?"
        isOpen={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={() => void handleDeleteConfirmed()}
        title="Xóa comment của bạn?"
      />
    </Modal>
  );
}
