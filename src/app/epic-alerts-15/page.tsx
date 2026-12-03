'use client';

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import './epic-alerts-15.css';
import { EmptyState } from '@/components/ui/EmptyState';
import { Modal } from '@/components/ui/Modal';
import { StatusColorLegend } from '@/components/ui/StatusColorLegend';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { Table, TableContainer, TBody, TD, TH, THead, TR } from '@/components/ui/Table';
import { Tooltip } from '@/components/ui/Tooltip';
import { SearchableMultiSelect, ToolbarMultiSelect } from '@/components/ui/ToolbarMultiSelect';
import { PopupMenuButton } from '@/components/ui/PopupMenuButton';
import { EpicMarkCell } from '@/components/epic-mark/EpicMarkCell';
import { JiraLinkButton } from '@/components/epic-alerts/JiraLinkButton';
import { EpicMarkModal } from '@/components/epic-mark/EpicMarkModal';
import { EpicAlertTimeline } from '@/components/epic-alerts/EpicAlertTimeline';
import { EpicStatWidgets } from '@/components/epic-alerts/EpicStatWidgets';
import { DataAnomalyList } from '@/components/epic-alerts/DataAnomalyDetail';
import { EpicCommentCell, TtmCnttPassCell } from '@/components/epic-alerts/EpicCommentCell';
import { ALERT_FILTER_SELECT_OPTIONS, ALERT_FILTER_VALUES, PINNED_ALERT_FILTER_VALUES, matchesAlertFilter, matchesMarkFilter } from '@/lib/epic-row-verdicts';
import type { AlertFilterValue } from '@/lib/epic-row-verdicts';
import { matchesPmSmFilter, splitOwnerNames, UNASSIGNED_PM_SM } from '@/lib/epic-pm-sm-assignment';
import { VALID_EPIC_COMPLEXITIES_LIST } from '@/lib/epic-complexity';
import { InfoBannerDisplay } from '@/components/layout/InfoBannerDisplay';
import type { EpicAlertAccessRole, EpicAlertPhasedResponse, EpicAlertRowPhased, PhaseCell } from '@/lib/epic-alert-types';
import type { ProjectComponent } from '@/lib/master-data-types';
import { formatTtmPassPct } from '@/lib/ttm-cntt-qa';
import type { TtmCnttSummary } from '@/lib/ttm-cntt-qa';
import { useEpicHeaderWidgets } from '@/lib/epic-header-widgets-context';
import { EARLY_START_REPORT_HREF, earlyStartActualTooltip, useCompanyTtmIndex } from '@/lib/use-early-start-actual-index';
import { EPIC_COMPLEXITY_TYPES } from '@/lib/status-alert-rule-types';
import { EXPORT_HEADERS, exportRowFields, sortExportRows } from '@/lib/epic-row-export';
import type { EpicAlertRowExport, ExportRowCells } from '@/lib/epic-row-export';
import { exportTable } from '@/lib/table-export-client';
import { ArrowBendUpRight, ArrowCounterClockwise, CheckCircle, ArrowsInLineHorizontal, ArrowsOutLineHorizontal, CaretDown, CaretLineRight, CaretRight, Check, Checks, ClockCountdown, DownloadSimple, Eye, EyeSlash, FilePdf, FileXls, FlagBanner, FloppyDisk, FolderSimple, HourglassMedium, ListChecks, UserFocus, Prohibit, Sparkle, Swap, Warning, WarningOctagon, XCircle } from '@phosphor-icons/react';
import type { Icon as PhosphorIcon } from '@phosphor-icons/react';
import { epicWorkflowStatusIndex, normalizeEpicWorkflowStatus } from '@/lib/ttm-phase-rules';
import { compareEpicListRows } from '@/lib/epic-alert-sort-rules';
import { compareWorkflowStatus, isPhaseExcusedByLater } from '@/lib/scoring/derive';
import type { TtmPhaseKey } from '@/lib/scoring/types';
import { isCancelledStatus } from '@/lib/issue-status-rules';
import { useJiraViewIssueUrl } from '@/lib/use-jira-view-issue-url';
import { trackDataUsage } from '@/lib/usage-tracking';
import { showToast } from '@/components/ui/Toast';

const SAVED_FILTER_STORAGE_KEY = 'ttm_epic_alerts_15_saved_filters';
const EXCLUDED_NOT_IN_PO = new Set(['CANCELLED', 'TO DO', 'IN PO', 'RELEASED']);

interface SavedFilterConfig {
  activeQuickFilter: 'PENDING' | 'IN_PO' | 'NOT_IN_PO' | null;
  /** Pre-multi-select saves stored a single value — still read on restore. */
  alertFilter?: AlertFilterValue;
  alertFilters?: AlertFilterValue[];
  componentFilters: string[];
  createdDateFrom?: string;
  dataIssueFilter: boolean;
  domainFilter?: string;
  dueDateFromFilter?: string;
  pmSmFilter?: string | string[];
  pmSmFilters?: string[];
  projectFilters: string[];
  /** Pre-2026-10 saved filters stored a single unit here. */
  requestingUnitFilter?: string;
  requestingUnitFilters?: string[];
  ruleGroupFilters?: string[];
  search: string;
  selectedLayerAnchor?: string;
  startDateFromFilter?: string;
  statusFilters: string[];
  typeFilter?: string;
  typeFilters?: string[];
}

function loadSavedFilters(): SavedFilterConfig | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(SAVED_FILTER_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as SavedFilterConfig;
  } catch {
    return null;
  }
}

const PAGE_SIZE = 20;

const EMPTY_ROWS: EpicAlertRowPhased[] = [];
const EMPTY_LAYER_DATES: string[] = [];
// "Chọn lớp dữ liệu" only shows the newest 5 as quick-pick chips — everything older lives in a
// dropdown right after them, so any recorded layer stays reachable without the button row growing
// unbounded (availableLayerDates now returns up to 365 dates, not just 7).
const RECENT_LAYER_CHIP_COUNT = 5;

function formatDate(value: string | null): string {
  if (!value) return '-';
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${date.getFullYear()}`;
}

/** dd/mm/yy — the TTM-CNTT / TTM-E2E strips in compact mode (full dates stay in the strip's tooltip). */
function formatShortDate(value: string | null): string {
  const full = formatDate(value);
  return /^\d{2}\/\d{2}\/\d{4}$/.test(full) ? `${full.slice(0, 6)}${full.slice(8)}` : full;
}

function formatDateTime(value: string | null): string {
  if (!value) return 'Chưa có dữ liệu';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const hour = String(date.getHours()).padStart(2, '0');
  const minute = String(date.getMinutes()).padStart(2, '0');
  return `${day}/${month}/${date.getFullYear()} ${hour}:${minute}`;
}

/**
 * Deep-link filters read once from the URL a caller (e.g. a Dashboard widget) navigated here with —
 * see buildEpicAlertsDeepLink in epic-alerts-deep-link.ts, the single place that builds these query
 * strings so this parsing side never drifts out of sync with it. Comma-separated lists match
 * multi-select filters (projects/status); everything else is a single value.
 */
interface EpicAlertsDeepLinkFilters {
  alerts: AlertFilterValue[];
  components: string[];
  dataIssue: boolean;
  domain: string;
  hasAny: boolean;
  /** "My assigned epics" quick filter switched on by the login notice (?markFilter=MINE). */
  markMine: boolean;
  /** "Epic đã chuyển type" quick filter (?retyped=1) — list only Epics with new_epic_type set. */
  retyped: boolean;
  /** Dashboard ticker drill-down: the new Fail TTM-CNTT Epics of this dashboard scope key. */
  newFailScope: string;
  pmSm: string[];
  projects: string[];
  requestingUnits: string[];
  /** "Nhóm rule" (Rule Management) names. */
  ruleGroups: string[];
  search: string;
  status: string[];
  /** "Phạm vi dữ liệu cho TTM" override (Dashboard 2's Advanced Filters) — undefined = key absent
   * from the URL, use this screen's own admin default; null = key present but empty ("no bound",
   * an explicit override). See buildEpicAlertsDeepLink's doc comment. */
  ttmScopeCnttFrom: string | null | undefined;
  ttmScopeCnttTo: string | null | undefined;
  ttmScopeQaFrom: string | null | undefined;
  ttmScopeQaTo: string | null | undefined;
  types: string[];
}

function parseDeepLinkFilters(searchParams: URLSearchParams): EpicAlertsDeepLinkFilters {
  const splitList = (key: string) => (searchParams.get(key) ?? '').split(',').map((value) => value.trim()).filter(Boolean);
  const alerts = splitList('alert').filter((value): value is Exclude<AlertFilterValue, ''> => ALERT_FILTER_VALUES.has(value as AlertFilterValue) && value !== '');
  const projects = splitList('projects');
  // Only meaningful with projects: the Components filter lists the selected projects' components.
  const components = projects.length > 0 ? splitList('components') : [];
  const status = splitList('status');
  const types = splitList('type').filter((value) => (EPIC_COMPLEXITY_TYPES as readonly string[]).includes(value));
  const pmSm = splitList('pmSm');
  const requestingUnits = searchParams.getAll('requestingUnit').map((value) => value.trim()).filter(Boolean);
  const ruleGroups = searchParams.getAll('ruleGroup').map((value) => value.trim()).filter(Boolean);
  const dataIssue = searchParams.get('dataIssue') === '1';
  const search = searchParams.get('search') ?? '';
  const domain = searchParams.get('domain') ?? '';
  const markMine = searchParams.get('markFilter') === 'MINE';
  const retyped = searchParams.get('retyped') === '1';
  const newFailScope = searchParams.get('newFailScope') ?? '';
  const dateOrNull = (key: string) => (searchParams.has(key) ? (searchParams.get(key) || null) : undefined);
  return {
    alerts,
    components,
    dataIssue,
    domain,
    hasAny: Boolean(
      alerts.length || projects.length || status.length || types.length || pmSm.length || requestingUnits.length || ruleGroups.length || dataIssue || search || domain || markMine || newFailScope
      || dateOrNull('cnttFrom') !== undefined || dateOrNull('cnttTo') !== undefined
      || dateOrNull('qaFrom') !== undefined || dateOrNull('qaTo') !== undefined,
    ),
    markMine,
    retyped,
    newFailScope,
    pmSm,
    projects,
    requestingUnits,
    ruleGroups,
    search,
    status,
    ttmScopeCnttFrom: dateOrNull('cnttFrom'),
    ttmScopeCnttTo: dateOrNull('cnttTo'),
    ttmScopeQaFrom: dateOrNull('qaFrom'),
    ttmScopeQaTo: dateOrNull('qaTo'),
    types,
  };
}

const ACCESS_ROLE_LABEL: Record<EpicAlertAccessRole, string> = {
  CBQL_PHONG: 'CBQL Phòng',
  LEAD: 'Lead',
  PM_SM: 'PM-SM',
};


/**
 * light green (pass) — đã hoàn thành (isDone), hoặc Epic đã hoàn thành một pha sau (R4GOLIVE / Released —
 * `laterPhaseDone`, owner 2026-11-09: nền xanh cho mọi pha trước, còn icon vẫn theo rule riêng của pha);
 * light red (fail) — chưa hoàn thành và đã tới/quá baseline (Cảnh báo muộn); light yellow (warning) — Cảnh báo sớm;
 * không màu — chưa hoàn thành, chưa tới baseline.
 */
function phaseCellColorClass(cell: PhaseCell, laterPhaseDone = false): string {
  if (cell.isDone || laterPhaseDone) return 'pass';
  if (cell.alertLevel === 'LATE') return 'fail';
  if (cell.alertLevel === 'EARLY') return 'warning';
  return '';
}

/** Tooltip of a phase coloured done only because the Epic already reached R4GOLIVE / Released. */
const LATER_PHASE_DONE_NOTE = 'Nền xanh vì Epic đã hoàn thành một pha sau (PENTEST / R4GOLIVE / Released) — pha này chưa đạt điều kiện hoàn thành riêng (icon giữ nguyên)';

/** The Epic finished a later phase (owner 2026-11-09): any later phase (DESIGN→DEV/TEST/PENTEST/R4GOLIVE, DEV→TEST/PENTEST/R4GOLIVE,
 * TEST→PENTEST/R4GOLIVE, PENTEST→R4GOLIVE) or Released. Background only — the icon still follows the phase's own rule. */
function laterPhaseDoneFor(row: EpicAlertRowPhased, index: number): boolean {
  const isDone: Record<TtmPhaseKey, boolean> = {
    DESIGN: row.stages.design.isDone,
    DEV: row.stages.dev.isDone,
    TEST: row.stages.test.isDone,
    PENTEST: row.stages.pentest.isDone,
    R4GOLIVE: row.stages.r4golive.isDone,
  };
  return isPhaseExcusedByLater(isDone, index, row.stages.release.isDone);
}

/** Two-line cell: baseline (top, computed from the phase-division rule) vs — only for phases that
 * have a real recorded date (R4GOLIVE's R4G Date, Release's Due Date) — that date (bottom).
 * Completion itself is shown purely via the cell's background color (phaseCellColorClass); other
 * phases no longer have a recorded completion date at all, so their bottom line stays empty. */
function PhaseStageCell({ actualDateText, actualDateSuffix, cell, laterPhaseDone = false }: { actualDateText?: string | null; actualDateSuffix?: string; cell: PhaseCell; laterPhaseDone?: boolean }) {
  const colorClass = phaseCellColorClass(cell, laterPhaseDone);
  const baselineSource = cell.baselineSourceLabel
    ? `Tính từ ${cell.baselineSourceLabel}: ${formatDate(cell.baselineSourceDate)}`
    : 'Baseline chuẩn theo rule phân chia giai đoạn (tính từ Start Date)';
  // Story share / Pentest subtasks behind the cell's color (scoring/story-phase.ts) — rows cached before
  // that rule have no note.
  const baselineTitle = [cell.isDone ? 'Pha đã hoàn thành' : laterPhaseDone ? LATER_PHASE_DONE_NOTE : null, baselineSource, cell.progressNote].filter(Boolean).join('\n');
  return (
    <TD className={`w-[1%] ttm-phase-cell whitespace-nowrap text-left align-top px-1.5${colorClass ? ` ${colorClass}` : ''}`}>
      {cell.isCurrentStage && <span className="ttm-phase-current-dot" title="Giai đoạn hiện tại của Epic" aria-hidden="true" />}
      <span className="ttm-phase-baseline" title={baselineTitle}>
        {cell.isDone
          ? <CheckCircle className="ttm-phase-done-icon size-3 shrink-0" weight="fill" aria-label="Pha đã hoàn thành" />
          : <ArrowBendUpRight className="size-3 shrink-0" weight="bold" />}
        <span>{formatDate(cell.baselineDate)}</span>
      </span>
      {actualDateText ? (
        <span className="ttm-phase-actual">
          <Checks className="size-3 shrink-0" weight="bold" />
          <span>{formatDate(actualDateText)}</span>
          {actualDateSuffix ? <span className="ttm-strip-extra">{actualDateSuffix}</span> : null}
        </span>
      ) : null}
    </TD>
  );
}

/** START-E2E / START-DATE and DESIGN/DEV/TEST/PENTEST can be individually collapsed to save horizontal space (the table
 * has grown to 13 columns) — R4GOLIVE/Release stay always-expanded since their bottom line carries a real recorded date
 * (R4G Date / Due Date), not just the baseline. By default (owner 2026-11-10) START-E2E (T0), START-DATE (T1) and
 * PENTEST are collapsed, DESIGN / DEV / TEST expanded. */
type CollapsiblePhase = 'START_E2E' | 'START_DATE' | 'DESIGN' | 'DEV' | 'TEST' | 'PENTEST';

const DEFAULT_COLLAPSED_COLUMNS: readonly CollapsiblePhase[] = ['START_E2E', 'START_DATE', 'PENTEST'];

const PHASE_COLUMN_META: Record<CollapsiblePhase, { char: string; label?: string; title: string; widthClass?: string }> = {
  START_E2E: { char: 'T0', label: 'START-E2E', title: 'T0 = Idea Approved Date, hoặc ngày tạo Jira nếu không có — điểm bắt đầu chu kỳ TTM-E2E', widthClass: 'ttm-cw-start w-[1%] min-w-[74px]' },
  START_DATE: { char: 'T1', label: 'START-DATE', title: 'T1 = issues.start_date', widthClass: 'ttm-cw-start w-[1%] min-w-[74px]' },
  DESIGN: { char: 'D', title: 'Baseline = Start Date + 20% TTM-CNTT (QLDA) (làm tròn ngày)\nHoàn thành: status Epic = In Progress hoặc mọi subtask BA Done' },
  DEV: { char: 'V', title: 'Baseline = Start Date + (20%+30%) TTM-CNTT (QLDA) (làm tròn ngày)\nHoàn thành: ≥ 80% story từ Dev Done trở đi (hoặc Epic ≥ 3 story còn tối đa 1 story chưa tới); bỏ qua story Cancelled/Pending' },
  TEST: { char: 'T', title: 'Baseline = Start Date + (20%+30%+30%) TTM-CNTT (QLDA) (làm tròn ngày)\nHoàn thành: ≥ 80% story từ UAT Done trở đi (hoặc Epic ≥ 3 story còn tối đa 1 story chưa tới)' },
  PENTEST: { char: 'P', title: 'Baseline = Start Date + (20%+30%+30%+10%) TTM-CNTT (QLDA) (làm tròn ngày)\nHoàn thành: Pentest status của Epic (epic_pentest_status) = Done; trống hoặc giá trị khác là chưa xong' },
};

/** Expanded: full name, click to collapse. Collapsed: thin stub showing one representative
 * character with an immediate tooltip carrying the full name, click to expand — no sort affordance
 * either way (TH's sortDirection prop is intentionally left unset on this column). */
function CollapsiblePhaseHeader({ isCollapsed, onToggle, phase }: { isCollapsed: boolean; onToggle: (phase: CollapsiblePhase) => void; phase: CollapsiblePhase }) {
  const meta = PHASE_COLUMN_META[phase];
  const label = meta.label ?? phase;
  if (isCollapsed) {
    return (
      <TH className="ttm-col-collapsed">
        <Tooltip content={label} side="right">
          <button type="button" className="ttm-col-collapsed-toggle" onClick={() => onToggle(phase)} aria-label={`Hiện cột ${label}`}>
            {meta.char}
          </button>
        </Tooltip>
      </TH>
    );
  }
  return (
    <TH className={`${meta.widthClass ?? 'w-[1%] min-w-[76px]'} text-left align-top`} title={meta.title}>
      <button type="button" className="ttm-col-header-toggle" onClick={() => onToggle(phase)} aria-label={`Ẩn cột ${label}`}>{label}</button>
    </TH>
  );
}

/** START-E2E (T0) / START-DATE (T1) cell — the date with its icon, or (collapsed) a thin green stub with the date as tooltip.
 * A missing T1 gets the "Trễ pha" background (owner 2026-11-10 — those Epics form the second group of the list). */
function StartDateCell({ date, icon: StartIcon, isCollapsed, label }: { date: string | null; icon: PhosphorIcon; isCollapsed: boolean; label: 'T0' | 'T1' }) {
  const missingT1 = !date && label === 'T1';
  if (isCollapsed) {
    return <TD className={`ttm-phase-cell ttm-col-collapsed${date ? ' pass' : missingT1 ? ' fail' : ''}`} title={date ? `${label}: ${formatDate(date)}` : `Không có ${label}`} />;
  }
  if (!date) {
    return label === 'T1'
      ? <TD className="w-[1%] ttm-phase-cell fail text-left align-top px-1.5"><span className="ttm-metric na">Không có</span></TD>
      : <TD className="w-[1%] ttm-phase-cell pass whitespace-nowrap text-left align-top px-1.5">—</TD>;
  }
  return (
    <TD className="w-[1%] ttm-phase-cell pass whitespace-nowrap text-left align-top px-1.5">
      <span className="inline-flex items-center justify-start gap-0.5 text-fb-text-placeholder font-medium text-[11px]">
        <StartIcon className="size-3 shrink-0 text-fb-text-placeholder" weight="bold" />
        <span>{formatDate(date)}</span>
      </span>
    </TD>
  );
}

/** Body-side counterpart of CollapsiblePhaseHeader — a collapsed column renders as a thin cell with
 * only its status color and the "pha hiện tại" dot, matching the header's width/right-border. */
function CollapsiblePhaseCell({ actualDateText, cell, isCollapsed, laterPhaseDone = false }: { actualDateText?: string | null; cell: PhaseCell; isCollapsed: boolean; laterPhaseDone?: boolean }) {
  if (isCollapsed) {
    // Collapsed background reuses the same pass/warning/fail class as the expanded cell (see
    // phaseCellColorClass) so the thin stub still shows the column's real status at a glance.
    const colorClass = phaseCellColorClass(cell, laterPhaseDone);
    const title = [!cell.isDone && laterPhaseDone ? LATER_PHASE_DONE_NOTE : null, cell.progressNote].filter(Boolean).join('\n');
    return (
      <TD className={`ttm-phase-cell ttm-col-collapsed${colorClass ? ` ${colorClass}` : ''}`} title={title || undefined}>
        {cell.isCurrentStage && <span className="ttm-phase-current-dot" title="Giai đoạn hiện tại của Epic" aria-hidden="true" />}
      </TD>
    );
  }
  return <PhaseStageCell actualDateText={actualDateText} cell={cell} laterPhaseDone={laterPhaseDone} />;
}

/** Truncates epic summary text for the table's subtitle line — full text stays in the title tooltip. */
function truncateSummary(value: string, maxLength = 50): string {
  return value.length > maxLength ? `${value.slice(0, maxLength)}...` : value;
}

/** "Chỉ Epic thay đổi từ ngày X": what the Epic is today, under the status it had on that date. */
function ChangeSinceNote({ row }: { row: EpicAlertRowPhased }) {
  const now = row.changeSince;
  if (!now) return null;
  const changed = now.currentStatus !== row.currentStatus;
  return (
    <div className="mt-0.5 text-[11px] font-normal text-fb-text-secondary" title={`Hiện tại: ${now.currentStatus}${now.currentBadges.length ? ' — ' + now.currentBadges.join(', ') : ''}`}>
      Nay: <strong className={changed ? 'text-[var(--color-text-brand)]' : undefined}>{now.currentStatus || '-'}</strong>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  if (!status) return <span className="ttm-empty-warning">—</span>;
  // A long status ends in "…" (narrow STATUS column, owner 2026-11-10) — the full text stays in the tooltip.
  return <span className="ttm-status-badge" title={status}>{status}</span>;
}

/**
 * TTM-CNTT "stripe thực tế" (bottom, actual strip) on-track color rule — core logic shared with
 * "Quản trị Epic (rút gọn)" and Epic in PO's own copy of this same function (kept as small
 * per-page duplicates, matching this codebase's existing convention for tiny client-side render
 * helpers). TTM-E2E's own stripe just trusts `row.ttmE2eAlertLevel === 'FAIL'` directly (see
 * TtmE2eStrips below) instead of re-deriving a raw date compare, so it can never disagree with the
 * Fail TTM-E2E badge on Cancelled/hasDataAnomaly Epics — this function is TTM-CNTT-only.
 * Green ("on track") when the actual stripe's end date (X) doesn't fall after the baseline
 * stripe's own end date (targetR4gDate) — a plain calendar-date compare, deliberately NOT the
 * working-day elapsed/target counts used everywhere else in this app: those stayed flat over a
 * weekend even once the visible calendar baseline date had passed (confirmed on a real Epic —
 * baseline ending Friday 28/8, still green on Saturday 29/8 since neither weekend day advances
 * the working-day count), which read as wrong given the two dates are shown side by side on the
 * stripe itself. AND either the Epic is still ongoing (X is today, not R4G Date — checked by
 * comparing actualToDate to r4gDate rather than adding a separate flag) or it finished on time
 * with the Epic's current status already at/past R4GOLIVE. An Epic whose stripe ends at R4G Date
 * but whose status hasn't caught up to R4GOLIVE yet is treated as NOT on track (data likely
 * stale/inconsistent), same as the end date falling after the baseline.
 */
function isTtmCnttStripeOnTrack(currentStatus: string, r4gDate: string | null, actualToDate: string | null, baselineToDate: string | null): boolean {
  const withinBaseline = Boolean(actualToDate && baselineToDate && actualToDate <= baselineToDate);
  const usesR4gDate = Boolean(r4gDate && actualToDate === r4gDate);
  const statusCaughtUp = epicWorkflowStatusIndex(currentStatus) >= epicWorkflowStatusIndex('R4GOLIVE');
  return withinBaseline && (!usesR4gDate || statusCaughtUp);
}

/** Calendar days between two ISO "YYYY-MM-DD" dates (0 if either is missing/unparseable). */
function calendarDaysBetween(from: string | null, to: string | null): number {
  if (!from || !to) return 0;
  const fromMs = new Date(`${from}T00:00:00`).getTime();
  const toMs = new Date(`${to}T00:00:00`).getTime();
  if (Number.isNaN(fromMs) || Number.isNaN(toMs)) return 0;
  return Math.round((toMs - fromMs) / 86400000);
}

/** TTM-CNTT actual-stripe width ratio, in CALENDAR days — matches isTtmCnttStripeOnTrack's own
 * calendar-date basis (see its doc comment) so a stripe rendered red/over is never visually
 * shorter than the baseline it's failing against, which is what a working-day ratio produced here
 * (e.g. 14/15 working days ≈ 93% width, even though the calendar end date had already passed the
 * baseline's calendar end date over a weekend). TTM-E2E keeps its own working-day ratio, computed
 * inline in TtmE2eStrips below — this function is TTM-CNTT-only. */
function ttmCnttWidthRatio(fromDate: string | null, actualToDate: string | null, baselineToDate: string | null): number {
  const baselineDays = calendarDaysBetween(fromDate, baselineToDate);
  const actualDays = calendarDaysBetween(fromDate, actualToDate);
  return baselineDays > 0 ? actualDays / baselineDays : 0;
}

/** Two-stripe metric cell shared by the TTM-CNTT and TTM-E2E columns: top stripe is the baseline
 * (planned) window, bottom stripe is the actual window so far — same start date as the baseline,
 * end date is either a real recorded date (R4G Date / Due Date) or today while still ongoing. The
 * bottom stripe's color (`isOver`) and width ratio (`ratio`) are each caller's own concern — see
 * TtmCnttStrips/TtmE2eStrips. */
function TtmMetricStrips({
  actualFromDate, actualToDate, baselineFromDate, baselineToDate, className, compact, elapsed, isOver, ratio, statusMismatch, target, extraDays,
}: {
  actualFromDate: string | null;
  actualToDate: string | null;
  baselineFromDate: string | null;
  baselineToDate: string | null;
  className?: string;
  compact: boolean;
  elapsed: number | null;
  isOver: boolean;
  ratio: number;
  /** "Sai Status" (see resolveTtmCnttStatusMismatch in epic-alert-service.ts): the recorded date is
   * on schedule, but the caller still forces `isOver` true since the workflow status hasn't
   * actually caught up — this renders a "*" marker beside the actual end date so the red color
   * doesn't read as a plain, unexplained lateness. Only ever passed for the TTM-CNTT strip now —
   * TTM-E2E's own "status not caught up" case moved to the Release axis (RELEASE_* badges) and
   * the RELEASE_STATUS_MISMATCH anomaly rule, 2026-09-24. */
  statusMismatch?: boolean;
  target: number;
  /** "Epic extra day(s)" (REQ-20261130-06): khi > 0, hiển thị "(+N)" cạnh ngày kết thúc stripe thực tế. */
  extraDays?: number;
}) {
  const elapsedDays = elapsed ?? 0;
  // Compact mode (all four collapsible phase columns collapsed) shrinks these tracks and shows
  // dd/mm/yy dates so the whole table — R4GOLIVE and Due Date included — fits a 100% zoom viewport
  // with no horizontal scroll (owner 2026-11-09) — see the toolbar's collapse-all toggle.
  const BASE_WIDTH = compact ? 18 : 36;
  // Hard cap in px (not just a ratio multiplier) so an Epic with an unusually long actual
  // duration can never stretch the strip wide enough to break the table's layout.
  const MAX_ACTUAL_WIDTH = compact ? 30 : 72;
  const actualWidth = Math.min(Math.max(6, ratio * BASE_WIDTH), MAX_ACTUAL_WIDTH);
  const mismatchNote = ' — * đã đạt tiến độ theo ngày ghi nhận nhưng status Epic chưa chuyển đúng quy định';
  const showDate = compact ? formatShortDate : formatDate;
  const extraNote = extraDays && extraDays > 0 ? ` (+${extraDays} ngày extra)` : '';
  const title = [
    `${elapsedDays}/${target} ngày làm việc${statusMismatch ? mismatchNote : ''}`,
    `Baseline: ${formatDate(baselineFromDate)} → ${formatDate(baselineToDate)}`,
    `Thực tế: ${formatDate(actualFromDate)} → ${formatDate(actualToDate)}${extraNote}`,
  ].join('\n');

  return (
    <TD className={`w-[1%] ttm-metric align-top text-left${compact ? ' ttm-metric-compact' : ''}${className ? ` ${className}` : ''} px-1.5`}>
      <div className="ttm-strip-wrap items-start text-left" title={title}>
        <div className="ttm-strip-row">
          <span className="ttm-strip-date">{showDate(baselineFromDate)}</span>
          <span className="ttm-strip-track" style={{ width: `${BASE_WIDTH}px` }} />
          <span className="ttm-strip-date">{showDate(baselineToDate)}</span>
        </div>
        <div className="ttm-strip-row">
          <span className="ttm-strip-date">{showDate(actualFromDate)}</span>
          <span className={`ttm-strip-track actual ${isOver ? 'over' : 'under'}`} style={{ width: `${actualWidth}px` }} />
          <span className="ttm-strip-date">
            {showDate(actualToDate)}
            {extraDays && extraDays > 0 ? <span className="ttm-strip-extra">(+{extraDays})</span> : null}
            {statusMismatch && (
              <span className="ttm-strip-status-mismatch-mark" title="Đã đạt tiến độ theo ngày ghi nhận nhưng status Epic chưa chuyển đúng quy định — vui lòng cập nhật status.">*</span>
            )}
          </span>
        </div>
      </div>
    </TD>
  );
}

function TtmCnttStrips({ compact, row }: { compact: boolean; row: EpicAlertRowPhased }) {
  const target = row.ttmCnttTargetWorkingDays;
  const normalOver = row.ttmCnttStatusMismatch || !isTtmCnttStripeOnTrack(row.currentStatus, row.r4gDate, row.ttmActualToDate, row.targetR4gDate);
  // "Epic extra day(s)" (REQ-20261130-06): với Epic có extra day > 0, nếu verdict TTM-CNTT vẫn FAIL
  // (row.alertLevel === 'FAIL' — projection.ts) thì ép stripe thực tế màu fail (đỏ) dù độ dài trong ngân sách.
  const isOver = row.epicExtraDay > 0 ? (row.alertLevel === 'FAIL' || normalOver) : normalOver;
  const ratio = ttmCnttWidthRatio(row.t1StartDate, row.ttmActualToDate, row.targetR4gDate);
  return (
    <TtmMetricStrips
      actualFromDate={row.ttmActualFromDate}
      actualToDate={row.ttmActualToDate}
      baselineFromDate={row.t1StartDate}
      baselineToDate={row.targetR4gDate}
      compact={compact}
      elapsed={row.ttmActualElapsedWorkingDays}
      isOver={isOver}
      ratio={ratio}
      statusMismatch={row.ttmCnttStatusMismatch}
      target={target}
      extraDays={row.epicExtraDay}
    />
  );
}

/** T0 (release baseline's own source date) doubles as both stripes' start — same convention as
 * TTM-CNTT's Start Date. */
function TtmE2eStrips({ compact, row }: { compact: boolean; row: EpicAlertRowPhased }) {
  const t0 = row.stages.release.baselineSourceDate;
  return (
    <TtmMetricStrips
      actualFromDate={t0}
      actualToDate={row.ttmE2eActualToDate}
      baselineFromDate={t0}
      baselineToDate={row.stages.release.baselineDate}
      className="ttm-col-border-right"
      compact={compact}
      elapsed={row.ttmE2eElapsedWorkingDays}
      isOver={row.ttmE2eAlertLevel === 'FAIL'}
      ratio={row.ttmE2eTargetWorkingDays > 0 ? (row.ttmE2eElapsedWorkingDays ?? 0) / row.ttmE2eTargetWorkingDays : 0}
      target={row.ttmE2eTargetWorkingDays}
      extraDays={row.epicExtraDay}
    />
  );
}

/** Quick filter chip: light grey (dark grey in dark mode) while off, orange while on (owner 2026-10-27). `count` > 0
 * adds a brown dot with the number at the top-right corner (a "needs your attention" counter). */
function QuickFilterButton({ active, count, countLabel, icon: Icon, label, onClick, tooltip }: { active: boolean; count?: number; countLabel?: string; icon: PhosphorIcon; label: string; onClick: () => void; tooltip: string }) {
  const showCount = typeof count === 'number' && count > 0;
  return (
    <Tooltip content={tooltip} side="top" className="inline-flex w-auto shrink-0">
      <button
        type="button"
        aria-pressed={active}
        aria-label={showCount ? `${label} — ${countLabel ?? count}` : undefined}
        onClick={onClick}
        className={`relative inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded border transition-all cursor-pointer shrink-0 whitespace-nowrap ${
          active
            ? 'ttm-quick-filter-on shadow-sm'
            : 'ttm-quick-filter-off'
        }`}
      >
        <Icon className="size-3.5" weight={active ? 'bold' : 'regular'} />
        <span>{label}</span>
        {showCount && <span aria-hidden="true" className="ttm-quick-filter-count">{count > 99 ? '99+' : count}</span>}
      </button>
    </Tooltip>
  );
}

/** Pinned on top of the "Đơn vị yêu cầu" dropdown (owner 2026-11-27) — the names exactly as Jira records them. */
const PINNED_REQUESTING_UNITS = ['Khối Ngân hàng số', 'Khối Vận hành', 'Khối Công nghệ thông tin'];

/** Pinned on top of the "Status" dropdown (owner 2026-12-03) — the canonical workflow statuses the
 * owner wants always one glance away, exactly as stored (title-case). The Status dropdown uses the
 * same `SearchableMultiSelect` component as "Loại epic". */
const PINNED_STATUS_FILTER_VALUES = ['To Do', 'In PO', 'Design', 'In Progress', 'R4GOLIVE', 'Released'] as const;

function AlertHistoryButton({ row, onOpen }: { row: EpicAlertRowPhased; onOpen: (row: EpicAlertRowPhased) => void }) {
  return (
    <button
      type="button"
      className={`ttm-alert-history-trigger${row.hasAlertHistory ? ' has-history' : ''}`}
      title={row.hasAlertHistory ? 'Xem lịch sử cảnh báo Epic' : 'Epic chưa có lịch sử cảnh báo'}
      onClick={() => { trackDataUsage(); onOpen(row); }}
    >
      <Warning weight="fill" size={16} />
    </button>
  );
}

function AlertPopupField({ label, value }: { label: string; value: string }) {
  return (
    <div className="ttm-alert-popup-field">
      <span className="ttm-alert-popup-field-label">{label}</span>
      <span className="ttm-alert-popup-field-value">{value}</span>
    </div>
  );
}

function AlertHistoryPanel({ row, onClose }: { row: EpicAlertRowPhased; onClose: () => void }) {
  // R4GOLIVE/Released "hoàn thành" — tính trực tiếp từ chính PhaseCell.isDone đã hiển thị ở cột
  // R4GOLIVE/RELEASE của dòng này (evaluated live, epic-phase-completion-service.ts); không có bảng
  // lưu mốc hoàn thành — nên 2 mốc này luôn "có" ngay khi Epic đã qua giai đoạn tương ứng.
  const computedMilestones: { date: string; label: string }[] = [];
  if (row.stages.r4golive.isDone && row.r4gDate) computedMilestones.push({ label: 'R4GOLIVE', date: row.r4gDate });
  if (row.stages.release.isDone && row.dueDate) computedMilestones.push({ label: 'Released', date: row.dueDate });

  return (
    <Modal isOpen onClose={onClose} title={`Epic History — ${row.epicKey}`} maxWidth="2xl">
      <div className="ttm-alert-popup">
        <div className="ttm-alert-popup-left">
          <AlertPopupField label="Summary" value={row.epicName || '-'} />
          <AlertPopupField label="Tên dự án" value={row.projectName || '-'} />
          <AlertPopupField label="Ngày duyệt ý tưởng (T0)" value={formatDate(row.t0IdeaApprovedDate)} />
          <AlertPopupField label="Start Date (T1)" value={formatDate(row.t1StartDate)} />
          <AlertPopupField label="Status" value={row.currentStatus || '-'} />
          <AlertPopupField label="PM/SM" value={row.ownerName || '-'} />
          <AlertPopupField label="Domain (của PM/SM)" value={row.domainName || '-'} />
          <AlertPopupField label="Đơn vị yêu cầu" value={row.requestingUnit || '-'} />
          <AlertPopupField label="Nhóm rule (Rule Management)" value={row.ruleGroupName || (row.ttmExclusion ? 'Epic ngoại lệ — không xét' : '-')} />
          <AlertPopupField label="Lớp dữ liệu đang sử dụng" value={formatDate(row.dataLayerDate)} />
        </div>
        <div className="ttm-alert-popup-right">
          {row.dataAnomalyViolations.length > 0 && (
            <>
              <h4 className="ttm-alert-popup-section-title">Sai lệch dữ liệu ({row.dataAnomalyViolations.length})</h4>
              <DataAnomalyList violations={row.dataAnomalyViolations} />
            </>
          )}
          <h4 className={`ttm-alert-popup-section-title${row.dataAnomalyViolations.length > 0 ? ' ttm-alert-popup-section-title-spaced' : ''}`}>Dòng thời gian cảnh báo</h4>
          <EpicAlertTimeline epicKey={row.epicKey} />

          <h4 className="ttm-alert-popup-section-title ttm-alert-popup-section-title-spaced">Mốc hoàn thành</h4>
          {computedMilestones.length === 0 ? (
            <p className="ttm-alert-popup-right-empty">Chưa có mốc hoàn thành nào được ghi nhận.</p>
          ) : (
            <ul className="ttm-alert-history-list">
              {computedMilestones.map((milestone) => (
                <li key={milestone.label} className="ttm-alert-history-item">
                  <span className="ttm-badge-achieved">{milestone.label}</span>
                  <span className="ttm-alert-history-status">Hoàn thành</span>
                  <span className="ttm-alert-history-date">{formatDate(milestone.date)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Modal>
  );
}


interface EpicAlertFilterOptions {
  domainProjectKeys: Record<string, string[]>;
  pmSmNames: string[];
  projectKeys: string[];
  requestingUnits: string[];
  /** Absent from an API older than Rule Groups. */
  ruleGroups?: string[];
  statuses: string[];
}

interface EpicAlertStatCounts {
  dataIssue: number;
  failCntt: number;
  failE2e: number;
  late: number;
  pending: number;
  todo: number;
}

/** `/api/epic-alerts-15`'s payload is EpicAlertPhasedResponse plus paging/aggregate extras.
 *
 * `mode: 'paged'` (the common case — see epic-alert-row-cache-query-service.ts) means `rows` is
 * already the current page, server-filtered/sorted by every toolbar filter, with `totalCount`/
 * `statCounts`/`ttmIndexPm`/`qaIndexPm`/`filterOptions` computed server-side to match — the client
 * must not re-filter/re-sort/re-paginate `rows` itself. `mode: 'full'` (an old-layer drill-down or
 * an advanced date filter — see the API route) means `rows` is the full access-scoped set, exactly
 * like before this cache existed: the client still does its own filter/sort/paginate/stat pipeline. */
interface EpicAlerts15Payload extends EpicAlertPhasedResponse {
  mode: 'paged' | 'full';
  /** Paged + "Marked epics": PM/SMs (e-mail local part) of the Epics with a comment in the viewer's scope. */
  markedOwnerNames?: string[];
  /** Full mode: the viewer's own PM/SM name, for "My assigned epics". */
  viewerOwnerName?: string;
  /** Dot on "My assigned epics": the viewer's Epics (PM/SM, with a comment) whose "Giao việc" is still To do. */
  myAssignedTodoCount?: number;
  totalCount?: number;
  page?: number;
  pageSize?: number;
  statCounts?: EpicAlertStatCounts;
  ttmIndexPm?: TtmCnttSummary;
  qaIndexPm?: TtmCnttSummary;
  filterOptions?: EpicAlertFilterOptions;
  /** Set when the list is shown "dưới quyền" another user (viewAsUserId deep link from a TTM dashboard). */
  viewAsUser?: { email: string; fullName: string } | null;
}

/** TTM-CNTT (QLDA) or TTM-CNTT (QA) value + 2-line tooltip text, formatted for the
 * EpicHeaderWidgetItem AppShell renders in its sticky header — see ttm-cntt-qa.ts for what
 * pass/fail/denominator mean (Tỷ lệ % Pass = Đạt / (Đạt + Fail)). `summary` null (no cache yet) or `total === 0` (nothing to rate, e.g. no
 * MVP Done/Released Epic yet for TTM-CNTT (QA)) both render "—" instead of a misleading 0,0%/100,0%. */
function formatTtmIndexValue(summary: TtmCnttSummary | null): string {
  return formatTtmPassPct(summary);
}
function formatTtmIndexTooltip(firstLine: string, summary: TtmCnttSummary | null): string {
  const secondLine = summary && summary.total > 0 ? `${summary.pass}/${summary.denominator}` : '—';
  return `${firstLine}\n${secondLine}`;
}

export default function EpicAlerts15Page() {
  return (
    <Suspense fallback={null}>
      <EpicAlerts15Screen />
    </Suspense>
  );
}

function EpicAlerts15Screen() {
  const searchParams = useSearchParams();
  const isEmbedded = searchParams.get('embedded') === 'true' || searchParams.get('embedded') === '1';
  // Read once at mount, from whatever URL navigated here (see epic-alerts-deep-link.ts) — later
  // edits to these state values via the toolbar must never get overridden by a stale re-parse.
  const [deepLinkFilters] = useState(() => parseDeepLinkFilters(searchParams));
  // "Xem dưới quyền" carried over from a TTM dashboard drill-down — forwarded as-is to the API, which
  // decides whether this viewer may actually preview that user (view-as-user-service.ts).
  const [viewAsUserId] = useState(() => searchParams.get('viewAsUserId') ?? '');

  const [data, setData] = useState<EpicAlerts15Payload | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  // A `domain` deep link (e.g. from a TTM dashboard tile) with no explicit `projects` can only be
  // turned into a Project filter once the first response's domain → project map arrives. Until the
  // list actually reflects that domain, keep showing the skeleton instead of first rendering the
  // unfiltered list and then re-rendering the filtered one ("chớp 2 lần"). Cleared by fetchData's
  // success path (paged mode) or the fetch effect's skip path (full mode — filtered client-side),
  // or by the domain effect when the domain turns out not to exist in this viewer's scope.
  const [domainPending, setDomainPending] = useState(Boolean(deepLinkFilters.domain) && deepLinkFilters.projects.length === 0);
  const domainAppliedRef = useRef(false);
  const [error, setError] = useState<string | null>(null);

  const [projectFilters, setProjectFilters] = useState<string[]>(deepLinkFilters.projects);
  const [domainFilter, setDomainFilter] = useState(deepLinkFilters.domain);
  const [pmSmFilters, setPmSmFilters] = useState<string[]>(deepLinkFilters.pmSm);
  const [componentFilters, setComponentFilters] = useState<string[]>(deepLinkFilters.components);
  const [projectComponents, setProjectComponents] = useState<ProjectComponent[]>([]);
  const [alertFilters, setAlertFilters] = useState<AlertFilterValue[]>(deepLinkFilters.alerts);
  const [typeFilters, setTypeFilters] = useState<string[]>(deepLinkFilters.types);
  const [statusFilters, setStatusFilters] = useState<string[]>(deepLinkFilters.status);
  const [requestingUnitFilters, setRequestingUnitFilters] = useState<string[]>(deepLinkFilters.requestingUnits);
  const [ruleGroupFilters, setRuleGroupFilters] = useState<string[]>(deepLinkFilters.ruleGroups);
  const [dataIssueFilter, setDataIssueFilter] = useState(deepLinkFilters.dataIssue);
  // "Tìm epic" (owner 2026-11-10): typing only fills the box (searchDraft); Enter applies it (search). Emptying the box clears
  // the search at once.
  const [search, setSearch] = useState(deepLinkFilters.search);
  const [searchDraft, setSearchDraft] = useState(deepLinkFilters.search);
  const [activeQuickFilter, setActiveQuickFilter] = useState<'PENDING' | 'IN_PO' | 'NOT_IN_PO' | null>(null);
  // Epic Mark quick filters (owner 2026-10-27) — independent of the status quick filters above. Hidden Epics are
  // only listed while one of these is on.
  const [markFilter, setMarkFilter] = useState<'HIDDEN' | 'MARKED' | 'MINE' | null>(deepLinkFilters.markMine ? 'MINE' : null);
  // "Epic đã chuyển type" quick filter (REQ-20261202-10 follow-up): independent toggle (AND) that lists only the
  // Epics whose new_epic_type is set (converted to CTNB/YCPT). Separate from the status quick filters.
  const [retypedFilter, setRetypedFilter] = useState(deepLinkFilters.retyped);
  const [markedPmSmFilters, setMarkedPmSmFilters] = useState<string[]>([]);
  const [markEpicKey, setMarkEpicKey] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  // The login notice links here while this screen may already be open: switch the filter on then too.
  const markMineParam = searchParams.get('markFilter') === 'MINE';
  useEffect(() => {
    if (!markMineParam) return;
    void Promise.resolve().then(() => { setMarkFilter('MINE'); setMarkedPmSmFilters([]); setPage(1); });
  }, [markMineParam]);
  // "Bộ lọc nâng cao" — collapsed by default (see reports/page.tsx's "Cấu hình nâng cao..." for
  // the shared UI/logic pattern this mirrors). selectedLayerAnchor === availableLayerDates[0] (or
  // unset) means "today" — the default newest-row-per-Epic view, so that case sends no asOfDate at all.
  // Any older date shows every Epic as it stood on that date ("trạng thái tại ngày X").
  const [advancedFiltersOpen, setAdvancedFiltersOpen] = useState(false);
  const [selectedLayerAnchor, setSelectedLayerAnchor] = useState('');
  // With an older date selected: list only the Epics that changed since then ("có gì thay đổi so với hôm nay").
  const [changedSinceOnly, setChangedSinceOnly] = useState(false);
  const [createdDateFrom, setCreatedDateFrom] = useState('');
  const [startDateFromFilter, setStartDateFromFilter] = useState('');
  const [dueDateFromFilter, setDueDateFromFilter] = useState('');
  const [collapsedColumns, setCollapsedColumns] = useState<Set<CollapsiblePhase>>(() => new Set(DEFAULT_COLLAPSED_COLUMNS));
  // Row outline (owner 2026-11-10): the hovered row is outlined in the theme accent (CSS :hover); a click on a non-link spot
  // of a row keeps its outline (pinned) until the next such click on that row.
  const [pinnedRowKey, setPinnedRowKey] = useState<string | null>(null);
  const toggleColumn = (phase: CollapsiblePhase) => {
    setCollapsedColumns((prev) => {
      const next = new Set(prev);
      if (next.has(phase)) next.delete(phase); else next.add(phase);
      return next;
    });
  };
  // "Compact layout": engaged whenever ANY collapsible phase column is collapsed (the default state
  // T0/T1/PENTEST included), not only when every one is — the table then drops its forced min-width
  // and becomes fluid (`w-full`), so the default view fits the viewport without a horizontal
  // scrollbar at 100% zoom. Only "Mở rộng cột" (all columns expanded, size 0) keeps the wide fixed
  // layout (min-w-[1200px]) where horizontal scroll takes over. Owner REQ-20261130-04.
  const compact = collapsedColumns.size > 0;
  // "Mở rộng cột": any column collapsed → expand every one; all expanded → back to the default collapsed set.
  const anyColumnCollapsed = collapsedColumns.size > 0;
  const toggleAllColumns = () => setCollapsedColumns(anyColumnCollapsed ? new Set() : new Set(DEFAULT_COLLAPSED_COLUMNS));
  const [alertHistoryRow, setAlertHistoryRow] = useState<EpicAlertRowPhased | null>(null);
  const viewIssueBaseUrl = useJiraViewIssueUrl();

  const availableLayerDates = data?.availableLayerDates ?? EMPTY_LAYER_DATES;
  // A selectable date with no import of its own (a weekly snapshot date) shows the state of the import it comes from.
  const layerSourceNote = (layer: string): string => {
    const source = data?.layerDateSources?.[layer];
    return source ? ` (lấy từ lần import ${source.slice(8, 10)}/${source.slice(5, 7)})` : '';
  };
  const recentLayerDates = useMemo(() => availableLayerDates.slice(0, RECENT_LAYER_CHIP_COUNT), [availableLayerDates]);
  const olderLayerDates = useMemo(() => availableLayerDates.slice(RECENT_LAYER_CHIP_COUNT), [availableLayerDates]);
  // Default selection = newest layer, without a setState-in-effect: selectedLayerAnchor starts
  // unset, and this just falls back to the newest available layer until the user clicks a chip.
  const effectiveLayerAnchor = selectedLayerAnchor || availableLayerDates[0] || '';
  // Selecting the newest date (or none yet) is today's view. Only an OLDER date changes the query
  // (EpicAlertFilters.asOfDate: each Epic as it was on that date, judged as of that date).
  const pastAsOfDate = effectiveLayerAnchor && availableLayerDates.indexOf(effectiveLayerAnchor) > 0 ? effectiveLayerAnchor : '';
  const changedSinceActive = Boolean(pastAsOfDate) && changedSinceOnly;

  // Debounced so typing in "Tìm kiếm" doesn't fire a network request per keystroke — every other
  // toolbar filter is a discrete click/select, so those go straight into the fetch effect below.
  const [debouncedSearch, setDebouncedSearch] = useState(search);
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 400);
    return () => clearTimeout(timer);
  }, [search]);

  // Only the newest request may write `data` — a slower, older response (e.g. the pre-filter one
  // still in flight when a filter changes) must never overwrite the list the user is now looking at.
  const fetchAbortRef = useRef<AbortController | null>(null);
  // In 'full' mode the API ignores every toolbar filter and returns the whole access-scoped set
  // (the client filters/sorts/paginates it itself), so only these params change what it returns —
  // re-fetching the (slow, live-computed) full set for a toolbar/page change would just reload the
  // identical data behind a skeleton. See the fetch effect's skip check below.
  const serverQueryKey = [pastAsOfDate, changedSinceActive, createdDateFrom, startDateFromFilter, dueDateFromFilter].join('|');
  const lastFetchRef = useRef<{ mode: 'paged' | 'full'; serverQueryKey: string } | null>(null);
  const fetchData = async () => {
    const requestServerQueryKey = serverQueryKey;
    const isDomainFilteredRequest = domainAppliedRef.current;
    fetchAbortRef.current?.abort();
    const controller = new AbortController();
    fetchAbortRef.current = controller;
    setIsLoading(true);
    setError(null);
    try {
      const query = new URLSearchParams();
      if (pastAsOfDate) {
        query.set('asOfDate', pastAsOfDate);
        if (changedSinceActive) query.set('changedSinceOnly', '1');
      }
      if (createdDateFrom) query.set('createdDateFrom', createdDateFrom);
      if (startDateFromFilter) query.set('startDateFrom', startDateFromFilter);
      if (dueDateFromFilter) query.set('dueDateFrom', dueDateFromFilter);
      // "Phạm vi dữ liệu cho TTM" override, read once from the deep link that navigated here (e.g. a
      // Dashboard 2 KPI tile with its own Advanced Filter active) — never edited on this screen, so
      // it's forwarded as-is rather than backed by its own toolbar control.
      if (deepLinkFilters.ttmScopeCnttFrom !== undefined) query.set('cnttFrom', deepLinkFilters.ttmScopeCnttFrom ?? '');
      if (deepLinkFilters.ttmScopeCnttTo !== undefined) query.set('cnttTo', deepLinkFilters.ttmScopeCnttTo ?? '');
      if (deepLinkFilters.ttmScopeQaFrom !== undefined) query.set('qaFrom', deepLinkFilters.ttmScopeQaFrom ?? '');
      if (deepLinkFilters.ttmScopeQaTo !== undefined) query.set('qaTo', deepLinkFilters.ttmScopeQaTo ?? '');
      // Every other toolbar filter — server-side when the fast (cache-backed) path serves the
      // request (see the API route); ignored by the fallback path, which keeps filtering `rows`
      // client-side exactly like before this cache existed.
      if (projectFilters.length > 0) query.set('projectKeys', projectFilters.join(','));
      if (pmSmFilters.length > 0) query.set('pmSm', pmSmFilters.join(','));
      if (componentFilters.length > 0) query.set('components', componentFilters.join(','));
      if (alertFilters.length > 0) query.set('alertFilter', alertFilters.join(','));
      if (typeFilters.length > 0) query.set('epicType', typeFilters.join(','));
      if (statusQuery) query.set('statuses', statusQuery);
      if (dataIssueFilter) query.set('dataIssueOnly', '1');
      for (const unit of requestingUnitFilters) query.append('requestingUnit', unit);
      for (const group of ruleGroupFilters) query.append('ruleGroup', group);
      if (debouncedSearch) query.set('search', debouncedSearch);
      if (markFilter) query.set('markFilter', markFilter);
      if (retypedFilter) query.set('retyped', '1');
      // Read once from the deep link (dashboard ticker) and kept for this view.
      if (deepLinkFilters.newFailScope) query.set('newFailScope', deepLinkFilters.newFailScope);
      if (markFilter === 'MARKED' && markedPmSmFilters.length > 0) query.set('markedPmSm', markedPmSmFilters.join(','));
      if (viewAsUserId) query.set('viewAsUserId', viewAsUserId);
      query.set('page', String(page));
      query.set('pageSize', String(PAGE_SIZE));
      const queryString = query.toString();
      const res = await fetch(`/api/epic-alerts-15${queryString ? `?${queryString}` : ''}`, { signal: controller.signal });
      const result = await res.json();
      if (controller.signal.aborted) return;
      if (!res.ok) {
        setError(result.error || 'Lỗi hệ thống khi tải dữ liệu.');
        setDomainPending(false);
      } else {
        lastFetchRef.current = { mode: result.mode === 'full' ? 'full' : 'paged', serverQueryKey: requestServerQueryKey };
        setData(result);
        if (isDomainFilteredRequest) setDomainPending(false);
      }
    } catch {
      if (controller.signal.aborted) return;
      setError('Không thể kết nối API Quản trị Epic.');
      setDomainPending(false);
    }
    // Not in `finally`: an aborted request's replacement is already loading, so it must not flip
    // isLoading off (that was the "list flashes, then keeps waiting" on first load).
    setIsLoading(false);
  };

  useEffect(() => {
    fetch('/api/project-components').then((res) => (res.ok ? res.json() : [])).then(setProjectComponents).catch(() => undefined);
  }, []);

  // The four header widgets are COMPANY-wide for every user (owner 2026-11-07, like TTM Dashboard 2): cached numbers of
  // /api/ttm-index-global (ttm-index-global-cache-service.ts + the early-start cache), never the viewer's projects or filters.
  const { earlyStart, global: ttmIndexGlobal } = useCompanyTtmIndex();

  const rows = data?.rows ?? EMPTY_ROWS;

  // TTM-CNTT (QLDA) / TTM-CNTT (QA) header badges — computed over exactly the Epic set the table
  // below is showing (access scope + every toolbar/advanced filter), so they move with the table's
  // data scope. Paged mode only ever holds one page of `rows`, so the server aggregates them over
  // the same WHERE as the page query (see queryTtmCnttIndexes); 'full' mode computes them from
  // filteredRows, which there is the whole filtered set. Declared further down, after filteredRows.
  // The company-wide snapshot (ttm-index-global-cache-service.ts) is shown only on TTM dashboard's banner.
  const { setItems: setHeaderWidgetItems } = useEpicHeaderWidgets();
  // "TTM-CNTT (SỚM)" — the numbers of Báo cáo Epic start sớm, cached by every cache rebuild (not live, owner 2026-11-04).
  useEffect(() => () => setHeaderWidgetItems(null), [setHeaderWidgetItems]);

  // Paged mode: `rows` is only the current page, so every filter dropdown's option list instead
  // comes from the server's filterOptions — computed over the viewer's FULL access scope (see
  // queryEpicAlertFilterOptions) — not from whatever happens to be on screen. 'full' mode keeps
  // deriving options from `rows` (the whole access-scoped set in that mode) exactly as before.
  const projectOptions = useMemo(
    () => (data?.mode === 'paged' && data.filterOptions ? data.filterOptions.projectKeys : [...new Set(rows.map((row) => row.projectKey).filter(Boolean))].sort()),
    [data, rows],
  );
  // PM/SM options: ownerName is comma-joined when a project has several PM/SM users (see
  // getProjectMetaByProjectKeyMap) — split back out so each individual person is its own option,
  // and selecting one shows every Epic that person is responsible for. Since 2026-10-12 ownerName only
  // names the PM/SMs of the Epic's components (epic-pm-sm-assignment.ts); UNASSIGNED_PM_SM lists the
  // Epics left with nobody.
  const pmSmOptions = useMemo(
    () => (data?.mode === 'paged' && data.filterOptions
      ? data.filterOptions.pmSmNames
      : [
          ...[...new Set(rows.flatMap((row) => splitOwnerNames(row.ownerName)))].sort((a, b) => a.localeCompare(b, 'vi')),
          ...(rows.some((row) => splitOwnerNames(row.ownerName).length === 0) ? [UNASSIGNED_PM_SM] : []),
        ]),
    [data, rows],
  );
  const statusOptions = useMemo(
    () => (data?.mode === 'paged' && data.filterOptions ? [...data.filterOptions.statuses].sort(compareWorkflowStatus) : [...new Set(rows.map((row) => row.currentStatus).filter(Boolean))].sort(compareWorkflowStatus)),
    [data, rows],
  );
  const requestingUnitOptions = useMemo(
    () => (data?.mode === 'paged' && data.filterOptions
      ? data.filterOptions.requestingUnits
      : [...new Set(rows.map((row) => row.requestingUnit).filter((value): value is string => Boolean(value)))].sort((a, b) => a.localeCompare(b, 'vi'))),
    [data, rows],
  );
  const ruleGroupOptions = useMemo(
    () => (data?.mode === 'paged' && data.filterOptions
      ? data.filterOptions.ruleGroups ?? []
      : [...new Set(rows.map((row) => row.ruleGroupName).filter((value): value is string => Boolean(value)))].sort((a, b) => a.localeCompare(b, 'vi'))),
    [data, rows],
  );
  // Options = the catalog's components for whichever projects are selected — disabled entirely
  // (no options, filter cleared) until at least one project is picked.
  const componentOptions = useMemo(
    () => [...new Set(projectComponents.filter((component) => projectFilters.includes(component.projectKey)).map((component) => component.componentName))].sort(),
    [projectComponents, projectFilters],
  );
  const handleProjectFiltersChange = (values: string[]) => {
    setProjectFilters(values);
    if (values.length === 0) setComponentFilters([]);
    setPage(1);
  };

  // Admin/superadmin-tier viewers (accessRole LEAD/CBQL_PHONG) — see resolveAccessScope in
  // epic-alert-service.ts: SUPERADMIN/SUPERVISOR → CBQL_PHONG, ADMIN → LEAD, USER → PM_SM.
  const isAdminTierAccess = data ? data.accessRole !== 'PM_SM' : false;

  // Domain → Project Keys, derived straight from the rows already scoped to this viewer's own
  // access (no separate API call needed) — Domain filter picks a Domain and auto-selects every
  // Project Key under it into the existing Project filter. Admin/superadmin-tier only: a PM/SM's
  // own project scope is already small, so there's no real need to pick by Domain first.
  const domainProjectKeys = useMemo(() => {
    const map = new Map<string, Set<string>>();
    if (data?.mode === 'paged' && data.filterOptions) {
      for (const [domain, projectKeys] of Object.entries(data.filterOptions.domainProjectKeys)) map.set(domain, new Set(projectKeys));
      return map;
    }
    for (const row of rows) {
      if (!row.domainName || !row.projectKey) continue;
      if (!map.has(row.domainName)) map.set(row.domainName, new Set());
      map.get(row.domainName)!.add(row.projectKey);
    }
    return map;
  }, [data, rows]);
  const domainOptions = useMemo(() => [...domainProjectKeys.keys()].sort((a, b) => a.localeCompare(b, 'vi')), [domainProjectKeys]);
  const handleDomainFilterChange = (value: string) => {
    setDomainFilter(value);
    handleProjectFiltersChange(value ? [...(domainProjectKeys.get(value) ?? [])].sort() : []);
  };

  // Load saved filters on client mount to avoid SSR hydration mismatch
  const hasLoadedSavedFilters = useRef(false);
  const [savedFiltersReady, setSavedFiltersReady] = useState(deepLinkFilters.hasAny);
  useEffect(() => {
    if (hasLoadedSavedFilters.current || deepLinkFilters.hasAny) return;
    hasLoadedSavedFilters.current = true;
    const saved = loadSavedFilters();

    // Deferred past the effect's synchronous scope (matching this file's own fetchData-trigger
    // effect below) — restoring several filters at once here would otherwise be flagged as
    // cascading setState-in-effect. setSavedFiltersReady lands in the same batch as the restored
    // filters, so the first fetch sees them all at once.
    void Promise.resolve().then(() => {
      setSavedFiltersReady(true);
      if (!saved) return;
      if (saved.projectFilters && saved.projectFilters.length > 0) setProjectFilters(saved.projectFilters);
      if (saved.domainFilter) setDomainFilter(saved.domainFilter);
      if (saved.pmSmFilters && saved.pmSmFilters.length > 0) {
        setPmSmFilters(saved.pmSmFilters);
      } else if (saved.pmSmFilter) {
        setPmSmFilters(typeof saved.pmSmFilter === 'string' ? saved.pmSmFilter.split(',').map((s) => s.trim()).filter(Boolean) : saved.pmSmFilter);
      }
      if (saved.componentFilters && saved.componentFilters.length > 0) setComponentFilters(saved.componentFilters);
      if (saved.alertFilters && saved.alertFilters.length > 0) setAlertFilters(saved.alertFilters);
      else if (saved.alertFilter) setAlertFilters([saved.alertFilter]);
      if (saved.typeFilters && saved.typeFilters.length > 0) setTypeFilters(saved.typeFilters);
      else if (saved.typeFilter) setTypeFilters([saved.typeFilter]);
      if (saved.statusFilters && saved.statusFilters.length > 0) {
        // Pre-empts the default-status-filter effect below (same ref) so a saved selection is
        // never immediately clobbered by the default exclusion set once statusOptions loads.
        hasAppliedDefaultStatusFilter.current = true;
        setStatusFilters(saved.statusFilters);
      }
      if (saved.requestingUnitFilters && saved.requestingUnitFilters.length > 0) setRequestingUnitFilters(saved.requestingUnitFilters);
      else if (saved.requestingUnitFilter) setRequestingUnitFilters([saved.requestingUnitFilter]);
      if (saved.ruleGroupFilters && saved.ruleGroupFilters.length > 0) setRuleGroupFilters(saved.ruleGroupFilters);
      if (saved.dataIssueFilter) setDataIssueFilter(saved.dataIssueFilter);
      if (saved.search) { setSearch(saved.search); setSearchDraft(saved.search); }
      if (saved.activeQuickFilter) setActiveQuickFilter(saved.activeQuickFilter);
      if (saved.selectedLayerAnchor) setSelectedLayerAnchor(saved.selectedLayerAnchor);
      if (saved.createdDateFrom) setCreatedDateFrom(saved.createdDateFrom);
      if (saved.startDateFromFilter) setStartDateFromFilter(saved.startDateFromFilter);
      if (saved.dueDateFromFilter) setDueDateFromFilter(saved.dueDateFromFilter);
    });
  }, [deepLinkFilters.hasAny]);

  // A `domain` deep-link or saved domain filter needs domainProjectKeys, which only exists once rows have loaded
  const hasAppliedDomainFilter = useRef(!deepLinkFilters.domain || deepLinkFilters.projects.length > 0);
  useEffect(() => {
    const targetDomain = domainFilter || deepLinkFilters.domain;
    if (hasAppliedDomainFilter.current || !targetDomain || domainProjectKeys.size === 0) return;
    const projectKeysForDomain = domainProjectKeys.get(targetDomain);
    if (!projectKeysForDomain) {
      // Domain not in this viewer's scope — nothing to narrow to, so stop holding the list back.
      hasAppliedDomainFilter.current = true;
      void Promise.resolve().then(() => setDomainPending(false));
      return;
    }
    hasAppliedDomainFilter.current = true;
    domainAppliedRef.current = true;
    void Promise.resolve().then(() => {
      setDomainFilter(targetDomain);
      setProjectFilters([...projectKeysForDomain].sort());
    });
  }, [deepLinkFilters.domain, domainFilter, domainProjectKeys]);

  // Skipped only when deep link explicitly specifies a status filter
  const hasAppliedDefaultStatusFilter = useRef(deepLinkFilters.status.length > 0);
  useEffect(() => {
    if (hasAppliedDefaultStatusFilter.current || statusOptions.length === 0) return;
    // eslint-disable-next-line react-hooks/immutability -- also set by the saved-filters-restore effect above (deliberate cross-effect coordination).
    hasAppliedDefaultStatusFilter.current = true;
    setStatusFilters(statusOptions.filter((status) => !isCancelledStatus(status)));
  }, [statusOptions]);

  // What actually goes into the `statuses` param. "Every non-cancelled status" is exactly what an
  // empty param already means server-side (and in the 'full'-mode client filter), so that set is
  // sent as '' — otherwise the default-status effect above, filling in the list the moment the
  // first response arrives, would re-fire the whole fetch for an identical result.
  const defaultStatuses = statusOptions.filter((status) => !isCancelledStatus(status));
  const isDefaultStatusSet = statusFilters.length === defaultStatuses.length && defaultStatuses.every((status) => statusFilters.includes(status));
  const statusQuery = isDefaultStatusSet ? '' : statusFilters.join(',');

  useEffect(() => {
    // Held back until saved filters (if any) have been restored, so a returning user's first
    // request already carries their filters instead of fetching the defaults first.
    if (!savedFiltersReady) return;
    // 'full' mode: the last response already holds the whole set for these server params — every
    // toolbar filter/page change is applied client-side (filteredRows), so no refetch.
    const last = lastFetchRef.current;
    if (last?.mode === 'full' && last.serverQueryKey === serverQueryKey) {
      if (domainAppliedRef.current) void Promise.resolve().then(() => setDomainPending(false));
      return;
    }
    // Deferring the initial request prevents a synchronous state update during effect setup. Also
    // re-runs whenever any toolbar filter or the page changes — every filter setter already resets
    // page to 1 in the same event, so a filter change and its page reset land in one fetch.
    void Promise.resolve().then(fetchData);
    // fetchData is intentionally not a dependency: it's re-created on every render and reads the
    // same filter state listed below, so the listed values are the real triggers of a refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    savedFiltersReady, serverQueryKey, pastAsOfDate, changedSinceActive, createdDateFrom, startDateFromFilter, dueDateFromFilter,
    projectFilters, pmSmFilters, componentFilters, alertFilters, typeFilters, statusQuery,
    dataIssueFilter, requestingUnitFilters, ruleGroupFilters, debouncedSearch, page, markFilter, retypedFilter, markedPmSmFilters,
  ]);
  useEffect(() => () => fetchAbortRef.current?.abort(), []);

  const handlePendingQuickFilter = () => {
    if (activeQuickFilter === 'PENDING') {
      setActiveQuickFilter(null);
      setStatusFilters(statusOptions.filter((status) => !isCancelledStatus(status)));
    } else {
      setActiveQuickFilter('PENDING');
      const matched = statusOptions.filter((s) => s.trim().toLocaleUpperCase('en-US').includes('PENDING'));
      setStatusFilters(matched.length > 0 ? matched : ['Pending']);
    }
    setPage(1);
  };

  const handleInPoQuickFilter = () => {
    if (activeQuickFilter === 'IN_PO') {
      setActiveQuickFilter(null);
      setStatusFilters(statusOptions.filter((status) => !isCancelledStatus(status)));
    } else {
      setActiveQuickFilter('IN_PO');
      const targetStatuses = new Set(['TO DO', 'IN PO', 'RELEASED']);
      const matched = statusOptions.filter((s) => targetStatuses.has(s.trim().toLocaleUpperCase('en-US')));
      setStatusFilters(matched.length > 0 ? matched : ['To Do', 'In PO', 'Released']);
    }
    setPage(1);
  };

  const handleNotInPoQuickFilter = () => {
    if (activeQuickFilter === 'NOT_IN_PO') {
      setActiveQuickFilter(null);
      setStatusFilters(statusOptions.filter((status) => !isCancelledStatus(status)));
    } else {
      setActiveQuickFilter('NOT_IN_PO');
      const matched = statusOptions.filter((s) => !EXCLUDED_NOT_IN_PO.has(normalizeEpicWorkflowStatus(s)));
      setStatusFilters(matched);
    }
    setPage(1);
  };

  const handleMarkQuickFilter = (value: 'HIDDEN' | 'MARKED' | 'MINE') => {
    setMarkFilter((current) => (current === value ? null : value));
    setMarkedPmSmFilters([]);
    setPage(1);
  };

  const handleSaveFilters = () => {
    const config: SavedFilterConfig = {
      activeQuickFilter,
      alertFilters,
      componentFilters,
      createdDateFrom,
      dataIssueFilter,
      domainFilter,
      dueDateFromFilter,
      pmSmFilter: pmSmFilters.join(','),
      pmSmFilters,
      projectFilters,
      requestingUnitFilters,
      ruleGroupFilters,
      search,
      selectedLayerAnchor,
      startDateFromFilter,
      statusFilters,
      typeFilters,
    };
    try {
      localStorage.setItem(SAVED_FILTER_STORAGE_KEY, JSON.stringify(config));
      showToast('Đã lưu trạng thái filter');
    } catch {
      showToast('Lỗi: Không thể lưu trạng thái filter');
    }
  };

  const handleResetFilters = () => {
    try {
      localStorage.removeItem(SAVED_FILTER_STORAGE_KEY);
    } catch {}
    setProjectFilters([]);
    setDomainFilter('');
    setPmSmFilters([]);
    setComponentFilters([]);
    setAlertFilters([]);
    setTypeFilters([]);
    setStatusFilters(statusOptions.filter((status) => !isCancelledStatus(status)));
    setRequestingUnitFilters([]);
    setRuleGroupFilters([]);
    setDataIssueFilter(false);
    setSearch('');
    setSearchDraft('');
    setActiveQuickFilter(null);
    setMarkFilter(null);
    setRetypedFilter(false);
    setMarkedPmSmFilters([]);
    setSelectedLayerAnchor('');
    setCreatedDateFrom('');
    setStartDateFromFilter('');
    setDueDateFromFilter('');
    setPage(1);
    showToast('Đã đặt lại bộ lọc mặc định');
  };

  // Stat widgets (Fail TTM-CNTT/E2E, Cảnh báo muộn) act on "Nhận xét": active only while that value
  // is the sole selection; clicking replaces whatever is selected with just it (or clears it).
  const isOnlyAlertFilter = (value: AlertFilterValue) => alertFilters.length === 1 && alertFilters[0] === value;
  const toggleOnlyAlertFilter = (value: AlertFilterValue) => {
    setAlertFilters(isOnlyAlertFilter(value) ? [] : [value]);
    setPage(1);
  };

  // Paged mode: the server already filtered/sorted `rows` down to exactly this page (see the API
  // route) — re-filtering here would double-apply the same filters against a set that's already
  // narrowed, silently dropping rows. 'full' mode keeps the original client-side pipeline.
  // Full mode: every filter except "leave out the Epics the viewer hid" — the rows the TTM index badges count, so
  // hiding an Epic never changes a metric (the twin of the SQL `ignoreHidden`). The list itself is `filteredRows`.
  const indexRows = useMemo(() => {
    if (data?.mode === 'paged') return rows;
    return rows.filter((row) => {
      const normalizedSearch = search.trim().toLocaleLowerCase('vi-VN');
      return (projectFilters.length === 0 || projectFilters.includes(row.projectKey))
        && matchesPmSmFilter(row.ownerName, pmSmFilters)
        && (componentFilters.length === 0 || row.components.some((component) => componentFilters.includes(component)))
        && (alertFilters.length === 0 || alertFilters.some((alertFilter) => matchesAlertFilter(row, alertFilter)))
        && (typeFilters.length === 0 || (row.epicType !== null && typeFilters.includes(row.epicType)))
        && (statusFilters.length === 0 ? !isCancelledStatus(row.currentStatus) : statusFilters.includes(row.currentStatus))
        && (!dataIssueFilter || row.hasDataAnomaly)
        && (requestingUnitFilters.length === 0 || (row.requestingUnit !== null && requestingUnitFilters.includes(row.requestingUnit)))
        && (ruleGroupFilters.length === 0 || (Boolean(row.ruleGroupName) && ruleGroupFilters.includes(row.ruleGroupName!)))
        && (!normalizedSearch || row.epicKey.toLocaleLowerCase('vi-VN').includes(normalizedSearch) || row.epicName.toLocaleLowerCase('vi-VN').includes(normalizedSearch))
        && (!retypedFilter || Boolean(row.newEpicType))
        && matchesMarkFilter(row, markFilter, markedPmSmFilters, data?.viewerOwnerName ?? '', true);
    // Epics with T1 (T0 newest, T1 newest, Epic A→Z), then those without T1 (T0 newest, Epic A→Z) — owner 2026-11-10,
    // the same order as the paged SQL (EPIC_LIST_ORDER_SQL).
    }).sort(compareEpicListRows);
  }, [data?.mode, data?.viewerOwnerName, rows, projectFilters, pmSmFilters, componentFilters, alertFilters, typeFilters, statusFilters, dataIssueFilter, requestingUnitFilters, ruleGroupFilters, search, retypedFilter, markFilter, markedPmSmFilters]);
  const filteredRows = useMemo(
    () => (data?.mode === 'paged' || markFilter ? indexRows : indexRows.filter((row) => !row.mark?.isHidden)),
    [data?.mode, indexRows, markFilter],
  );

  // "Marked epics" user dropdown: the PM/SMs of the Epics with a comment in the viewer's scope.
  const markedOwnerOptions = useMemo(
    () => (data?.mode === 'paged'
      ? data.markedOwnerNames ?? []
      : [...new Set(rows.filter((row) => (row.mark?.commentCount ?? 0) > 0).flatMap((row) => splitOwnerNames(row.ownerName)))].sort((a, b) => a.localeCompare(b, 'vi'))),
    [data, rows],
  );

  // Publishes the badges into AppShell's shared sticky header (see epic-header-widgets-context.tsx).
  // Clearing lives in its own cleanup-only effect above, so an ordinary data refresh never flashes
  // them empty-then-full.
  useEffect(() => {
    if (!data) return;
    setHeaderWidgetItems([
      {
        key: 'ttm-cntt-qlda',
        label: 'TTM-CNTT (QLDA)',
        tone: 'ttm',
        value: formatTtmIndexValue(ttmIndexGlobal?.ttm ?? null),
        tooltip: formatTtmIndexTooltip('Chỉ số TTM-CNTT (QLDA) toàn công ty (giống nhau với mọi người dùng, không đổi theo bộ lọc)', ttmIndexGlobal?.ttm ?? null),
      },
      {
        key: 'ttm-cntt-actual',
        label: 'TTM-CNTT (SỚM)',
        tone: 'actual' as const,
        value: formatTtmIndexValue(earlyStart?.summary ?? null),
        tooltip: earlyStartActualTooltip(),
        href: EARLY_START_REPORT_HREF,
      },
      {
        key: 'ttm-cntt-qa',
        label: 'TTM-CNTT (QA)',
        tone: 'qa',
        value: formatTtmIndexValue(ttmIndexGlobal?.qa ?? null),
        tooltip: formatTtmIndexTooltip('Chỉ số TTM-CNTT (QA) toàn công ty, theo cách tính của QA (giống nhau với mọi người dùng, không đổi theo bộ lọc)', ttmIndexGlobal?.qa ?? null),
      },
      {
        key: 'ttm-e2e-global',
        label: 'TTM-E2E',
        tone: 'e2e',
        value: formatTtmIndexValue(ttmIndexGlobal?.e2e ?? null),
        tooltip: formatTtmIndexTooltip('Chỉ số Hoàn thành TTM-E2E tính trên toàn bộ Epic trong ứng dụng (giống nhau với mọi người dùng, không đổi theo bộ lọc)', ttmIndexGlobal?.e2e ?? null),
      },
    ]);
  }, [data, earlyStart, setHeaderWidgetItems, ttmIndexGlobal]);

  // Raw status strings (case as stored) whose normalized form is PENDING/TO DO — the Pending/To Do
  // stat widgets set the Status filter (a multi-select) to exactly this set.
  const pendingStatusValues = useMemo(() => statusOptions.filter((status) => status.trim().toLocaleUpperCase('en-US') === 'PENDING'), [statusOptions]);
  const todoStatusValues = useMemo(() => statusOptions.filter((status) => status.trim().toLocaleUpperCase('en-US') === 'TO DO'), [statusOptions]);
  const isExactStatusSet = (values: string[]) => values.length > 0 && statusFilters.length === values.length && values.every((value) => statusFilters.includes(value));

  // Paged mode: the server already computed this over the full filtered set (queryEpicAlertStat-
  // Counts), not just the current page — the client fallback below only applies in 'full' mode.
  const clientStatCounts = useMemo(() => {
    let failCntt = 0;
    let failE2e = 0;
    let late = 0;
    let dataIssue = 0;
    let pending = 0;
    let todo = 0;
    for (const row of filteredRows) {
      if (row.viewOnly) continue; // "Quyền xem": listed, never counted
      if (row.ttmCnttInScope && row.alertLevel === 'FAIL') failCntt += 1;
      if (row.ttmE2eAlertLevel === 'FAIL') failE2e += 1;
      if (row.ttmCnttInScope && row.alertLevel === 'LATE') late += 1;
      if (row.hasDataAnomaly) dataIssue += 1;
      const normalizedStatus = row.currentStatus.trim().toLocaleUpperCase('en-US');
      if (normalizedStatus === 'PENDING') pending += 1;
      else if (normalizedStatus === 'TO DO') todo += 1;
    }
    return { dataIssue, failCntt, failE2e, late, pending, todo };
  }, [filteredRows]);
  const statCounts = data?.mode === 'paged' && data.statCounts ? data.statCounts : clientStatCounts;

  // Admin/superadmin-tier viewers (accessRole LEAD/CBQL_PHONG) can be scoped to a huge number of
  // project keys, so the stat widgets only compute/show once the Project filter narrows that down
  // to a workable range (1–3 projects) — a PM/SM viewer's own scope is already small, so it's exempt.
  const statWidgetsGateMessage = isAdminTierAccess && (projectFilters.length === 0 || projectFilters.length > 3)
    ? 'Chọn từ 1 đến 3 dự án ở bộ lọc "Dự án" để xem thống kê nhanh.'
    : undefined;

  // Paged mode: `rows` IS the current page already (server-paginated) — slicing it again would cut
  // it down to a sub-page. totalCount/page/pageSize come straight from the API response.
  const totalPages = data?.mode === 'paged'
    ? Math.max(1, Math.ceil((data.totalCount ?? 0) / (data.pageSize ?? PAGE_SIZE)))
    : Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const currentPage = data?.mode === 'paged' ? (data.page ?? page) : Math.min(page, totalPages);
  const pageRows = useMemo(
    () => (data?.mode === 'paged' ? filteredRows : filteredRows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)),
    [data?.mode, filteredRows, currentPage],
  );

  // ---- Xuất dữ liệu (XLSX / PDF) -------------------------------------------
  // Builds the same search params the list fetch sends (minus pagination), so the export matches the
  // screen's current filter — toolbar + advanced filters included.
  const buildExportQuery = (): URLSearchParams => {
    const query = new URLSearchParams();
    if (pastAsOfDate) {
      query.set('asOfDate', pastAsOfDate);
      if (changedSinceActive) query.set('changedSinceOnly', '1');
    }
    if (createdDateFrom) query.set('createdDateFrom', createdDateFrom);
    if (startDateFromFilter) query.set('startDateFrom', startDateFromFilter);
    if (dueDateFromFilter) query.set('dueDateFrom', dueDateFromFilter);
    if (deepLinkFilters.ttmScopeCnttFrom !== undefined) query.set('cnttFrom', deepLinkFilters.ttmScopeCnttFrom ?? '');
    if (deepLinkFilters.ttmScopeCnttTo !== undefined) query.set('cnttTo', deepLinkFilters.ttmScopeCnttTo ?? '');
    if (deepLinkFilters.ttmScopeQaFrom !== undefined) query.set('qaFrom', deepLinkFilters.ttmScopeQaFrom ?? '');
    if (deepLinkFilters.ttmScopeQaTo !== undefined) query.set('qaTo', deepLinkFilters.ttmScopeQaTo ?? '');
    if (projectFilters.length > 0) query.set('projectKeys', projectFilters.join(','));
    if (pmSmFilters.length > 0) query.set('pmSm', pmSmFilters.join(','));
    if (componentFilters.length > 0) query.set('components', componentFilters.join(','));
    if (alertFilters.length > 0) query.set('alertFilter', alertFilters.join(','));
    if (typeFilters.length > 0) query.set('epicType', typeFilters.join(','));
    if (statusFilters.length > 0) query.set('statuses', statusFilters.join(','));
    if (dataIssueFilter) query.set('dataIssueOnly', '1');
    for (const unit of requestingUnitFilters) query.append('requestingUnit', unit);
    for (const group of ruleGroupFilters) query.append('ruleGroup', group);
    if (search.trim()) query.set('search', search.trim());
    if (markFilter) query.set('markFilter', markFilter);
    if (retypedFilter) query.set('retyped', '1');
    if (deepLinkFilters.newFailScope) query.set('newFailScope', deepLinkFilters.newFailScope);
    if (markFilter === 'MARKED' && markedPmSmFilters.length > 0) query.set('markedPmSm', markedPmSmFilters.join(','));
    if (viewAsUserId) query.set('viewAsUserId', viewAsUserId);
    return query;
  };

  const [exporting, setExporting] = useState(false);

  /** Title row text: project names + the data date the export is drawn from. */
  const exportTitle = (projectNames: string[], exportedAt: string, dataLayerDate: string | null): string =>
    `${projectNames.length > 0 ? projectNames.join(', ') : 'Toàn bộ dự án'} — Dữ liệu ngày ${exportedAt}${dataLayerDate ? ` (lớp dữ liệu: ${dataLayerDate})` : ''}`;

  const handleExport = async (format: 'xlsx' | 'pdf') => {
    if (exporting) return;
    setExporting(true);
    try {
      const query = buildExportQuery();
      const queryString = query.toString();
      const res = await fetch(`/api/epic-alerts-15/export${queryString ? `?${queryString}` : ''}`);
      if (!res.ok) {
        const result = await res.json().catch(() => null);
        throw new Error(result?.error || 'Lỗi hệ thống khi xuất dữ liệu.');
      }
      const result = await res.json();
      const sortedRows = sortExportRows(result.rows as EpicAlertRowExport[]);
      const cells: ExportRowCells[] = sortedRows.map((row) => exportRowFields(row, result.viewIssueBaseUrl ?? ''));
      const title = exportTitle(result.projectNames ?? [], result.exportedAt ?? '', result.dataLayerDate ?? null);
      const stamp = result.exportedAt ? result.exportedAt.replace(/-/g, '') : '';
      // Column layout (PDF subset, hidden XLSX columns, AutoFilter, header colours) lives in EXPORT_HEADERS.
      await exportTable(format, {
        title,
        sheetName: 'Epic',
        columns: EXPORT_HEADERS,
        rows: cells.map((cell) => EXPORT_HEADERS.map((header) => cell[header.key])),
        links: cells.map((cell) => EXPORT_HEADERS.map((header) => (header.key === 'epicKey' ? cell.epicKeyLink : undefined))),
        fileBase: `epic-export-${stamp || 'data'}`,
      });
      showToast(`Đã xuất ${format === 'xlsx' ? 'Excel' : 'PDF'} ${result.rows?.length ?? 0} Epic.`);
    } catch (error: unknown) {
      showToast(error instanceof Error ? error.message : 'Lỗi khi xuất dữ liệu.', 5000);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="ttm-app">
      {!isEmbedded && <InfoBannerDisplay pathname="/epic-alerts-15" />}
      {error && <div className="ttm-note" style={{ background: 'var(--ttm-danger-050)', borderColor: '#f3b3b3', color: 'var(--ttm-danger-700)' }}>{error}</div>}
      {data?.viewAsUser && (
        <div className="ttm-note" style={{ background: '#fffbeb', borderColor: '#fcd34d', color: '#78350f', fontWeight: 600 }}>
          Đang xem danh sách dưới quyền của: {data.viewAsUser.fullName} ({data.viewAsUser.email})
        </div>
      )}
      {data?.asOfDate && (
        <div className="ttm-note" style={{ background: '#fff7e6', borderColor: '#f0c36d', color: '#7a5200', fontWeight: 700 }}>
          Đang xem trạng thái các Epic &amp; đánh giá cảnh báo tại ngày {data.asOfDate.split('-').reverse().join('/')} (không phải hôm nay thực tế).
          {changedSinceActive && ' Chỉ hiển thị Epic có dữ liệu hoặc kết luận khác so với hôm nay; cột Status ghi thêm trạng thái hiện tại.'}
          {changedSinceActive && (data.newSinceCount ?? 0) > 0 && ` Ngoài ra có ${data.newSinceCount} Epic mới xuất hiện sau ngày đó (xem ở dữ liệu mới nhất).`}
        </div>
      )}

      {data && !isEmbedded && !domainPending && (
        <div className="border-b border-fb-border pb-3 mb-3">
          <EpicStatWidgets
            gateMessage={statWidgetsGateMessage}
            items={[
              {
                icon: XCircle, isActive: isOnlyAlertFilter('FAIL'), key: 'fail-cntt', label: 'Epic Fail TTM-CNTT (QLDA)',
                onClick: () => toggleOnlyAlertFilter('FAIL'),
                tone: 'danger', value: statCounts.failCntt,
              },
              {
                icon: Prohibit, isActive: isOnlyAlertFilter('FAIL_E2E'), key: 'fail-e2e', label: 'Epic Fail TTM-E2E',
                onClick: () => toggleOnlyAlertFilter('FAIL_E2E'),
                tone: 'danger', value: statCounts.failE2e,
              },
              {
                icon: ClockCountdown, isActive: isOnlyAlertFilter('LATE'), key: 'late', label: 'Epic Cảnh báo muộn',
                onClick: () => toggleOnlyAlertFilter('LATE'),
                tone: 'warning', value: statCounts.late,
              },
              {
                icon: WarningOctagon, isActive: dataIssueFilter, key: 'data-issue', label: 'Epic sai lệch dữ liệu',
                onClick: () => { setDataIssueFilter((current) => !current); setPage(1); },
                tone: 'warning', value: statCounts.dataIssue,
              },
              {
                icon: HourglassMedium, isActive: isExactStatusSet(pendingStatusValues), key: 'pending', label: 'Epic Pending',
                onClick: () => {
                  const nextActive = !isExactStatusSet(pendingStatusValues);
                  setStatusFilters(nextActive ? pendingStatusValues : []);
                  setActiveQuickFilter(nextActive ? 'PENDING' : null);
                  setPage(1);
                },
                tone: 'neutral', value: statCounts.pending,
              },
              {
                icon: ListChecks, isActive: isExactStatusSet(todoStatusValues), key: 'todo', label: 'Epic To Do',
                onClick: () => {
                  const nextActive = !isExactStatusSet(todoStatusValues);
                  setStatusFilters(nextActive ? todoStatusValues : []);
                  setActiveQuickFilter(null);
                  setPage(1);
                },
                tone: 'neutral', value: statCounts.todo,
              },
            ]}
          />
        </div>
      )}

      {/* Single-row toolbar (.ttm-toolbar-row): every control shrinks to share one line instead of
          wrapping — see epic-alerts-15.css. Empty-state labels are the short filter names. */}
      <section className="ttm-toolbar ttm-toolbar-row" aria-label="Bộ lọc Epic">
        <div className="ttm-toolbar-title flex items-center gap-1.5 text-xs font-bold text-black shrink-0 select-none">
          <CaretRight className="size-4 text-[var(--color-text-brand)]" weight="bold" />
          <span>Filters:</span>
        </div>
        {isAdminTierAccess && (
          <select
            className={`ttm-select${domainFilter ? ' has-filter' : ''}`}
            aria-label="Domain"
            title="Domain"
            value={domainFilter}
            onChange={(event) => handleDomainFilterChange(event.target.value)}
          >
            <option value="">Domain</option>
            {domainOptions.map((domain) => <option key={domain} value={domain}>{domain}</option>)}
          </select>
        )}
        <ToolbarMultiSelect
          ariaLabel="Dự án"
          searchable
          allLabel="Projects"
          options={projectOptions}
          value={projectFilters}
          onChange={(values) => { setDomainFilter(''); handleProjectFiltersChange(values); }}
        />
        <ToolbarMultiSelect
          ariaLabel="PM/SM"
          searchable
          allLabel="PM/SM"
          options={pmSmOptions}
          value={pmSmFilters}
          onChange={(values) => { setPmSmFilters(values); setPage(1); }}
        />
        <ToolbarMultiSelect
          ariaLabel="Components"
          allLabel="Components"
          title={projectFilters.length === 0 ? 'Chọn dự án trước' : undefined}
          disabled={projectFilters.length === 0}
          options={componentOptions}
          value={componentFilters}
          onChange={(values) => { setComponentFilters(values); setPage(1); }}
        />
        <SearchableMultiSelect
          ariaLabel="Lọc Nhận xét"
          allLabel="Nhận xét"
          pinnedValues={PINNED_ALERT_FILTER_VALUES}
          options={ALERT_FILTER_SELECT_OPTIONS.filter((option) => option.value !== '')}
          value={alertFilters}
          onChange={(values) => { setAlertFilters(values as AlertFilterValue[]); setPage(1); }}
        />
        <SearchableMultiSelect
          ariaLabel="Loại Epic"
          allLabel="Loại Epic"
          pinnedValues={VALID_EPIC_COMPLEXITIES_LIST}
          options={EPIC_COMPLEXITY_TYPES}
          value={typeFilters}
          onChange={(values) => { setTypeFilters(values); setPage(1); }}
        />
        <SearchableMultiSelect
          ariaLabel="Status"
          allLabel="Status"
          pinnedValues={PINNED_STATUS_FILTER_VALUES}
          options={statusOptions}
          value={statusFilters}
          onChange={(values) => { setStatusFilters(values); setActiveQuickFilter(null); setPage(1); }}
        />
        <SearchableMultiSelect
          ariaLabel="Đơn vị yêu cầu"
          allLabel="Đơn vị yêu cầu"
          pinnedValues={PINNED_REQUESTING_UNITS}
          options={requestingUnitOptions}
          value={requestingUnitFilters}
          onChange={(values) => { setRequestingUnitFilters(values); setPage(1); }}
        />
        {(ruleGroupOptions.length > 1 || ruleGroupFilters.length > 0) && (
          <ToolbarMultiSelect
            ariaLabel="Nhóm rule"
            allLabel="Nhóm rule"
            options={ruleGroupOptions}
            value={ruleGroupFilters}
            onChange={(values) => { setRuleGroupFilters(values); setPage(1); }}
          />
        )}
        <input
          className={`ttm-field ttm-search-field${search.trim() ? ' has-filter' : ''}`}
          type="search"
          aria-label="Tìm epic — gõ từ khoá rồi nhấn Enter"
          placeholder="Tìm epic (Enter)"
          title="Gõ từ khoá rồi nhấn Enter để tìm"
          value={searchDraft}
          onChange={(event) => {
            const value = event.target.value;
            setSearchDraft(value);
            // Emptying the box (or its × button) clears the search at once; anything else waits for Enter.
            if (!value && search) { setSearch(''); setPage(1); }
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            setSearch(searchDraft.trim());
            setPage(1);
          }}
        />
      </section>

      <div className="border-t border-fb-border pt-3 mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-black shrink-0 mr-1 select-none">
            <CaretRight className="size-4 text-[var(--color-text-brand)]" weight="bold" />
            <span>Quick filters:</span>
          </div>
          <QuickFilterButton
            active={markFilter === 'MINE'}
            count={data?.myAssignedTodoCount}
            countLabel={`${data?.myAssignedTodoCount ?? 0} Epic được giao còn To do`}
            icon={UserFocus}
            label="My assigned epics"
            onClick={() => handleMarkQuickFilter('MINE')}
            tooltip={(data?.myAssignedTodoCount ?? 0) > 0
              ? `Lọc các Epic có comment và do bạn làm PM/SM (kể cả Epic đã ẩn) — ${data?.myAssignedTodoCount} Epic còn Giao việc = To do`
              : 'Lọc các Epic có comment và do bạn làm PM/SM (kể cả Epic đã ẩn)'}
          />
          <QuickFilterButton active={markFilter === 'MARKED'} icon={FlagBanner} label="Reviewed epics" onClick={() => handleMarkQuickFilter('MARKED')} tooltip="Lọc các Epic có comment (kể cả Epic đã ẩn) trong phạm vi dữ liệu của bạn" />
          {markFilter === 'MARKED' && (
            <ToolbarMultiSelect
              ariaLabel="PM/SM của Epic có comment"
              searchable
              allLabel="Tất cả"
              options={markedOwnerOptions}
              value={markedPmSmFilters}
              onChange={(values) => { setMarkedPmSmFilters(values); setPage(1); }}
            />
          )}
          <QuickFilterButton active={activeQuickFilter === 'PENDING'} icon={HourglassMedium} label="Pending epics" onClick={handlePendingQuickFilter} tooltip="Lọc các Epic có status là Pending" />
          <QuickFilterButton active={activeQuickFilter === 'IN_PO'} icon={FolderSimple} label="Epics in PO" onClick={handleInPoQuickFilter} tooltip="Lọc các Epic có status thuộc: To Do, In PO, Released" />
          <QuickFilterButton active={activeQuickFilter === 'NOT_IN_PO'} icon={Sparkle} label="not Epics in PO" onClick={handleNotInPoQuickFilter} tooltip="Lọc các Epic ở tất cả trạng thái trừ: Cancelled, To Do, In PO, Released" />
          <QuickFilterButton active={markFilter === 'HIDDEN'} icon={EyeSlash} label="Hidden epics" onClick={() => handleMarkQuickFilter('HIDDEN')} tooltip="Lọc các Epic bạn đã ẩn khỏi danh sách của bạn (người khác vẫn thấy các Epic này)" />
          <QuickFilterButton active={retypedFilter} icon={Swap} label="Epic đã chuyển type" onClick={() => { setRetypedFilter(v => !v); setPage(1); }} tooltip="Lọc các Epic đã bị chuyển type CTNB/YCPT trên Jira nhưng giữ nguyên epic key (new_epic_type khác rỗng)" />
        </div>

        <div className="flex items-center gap-1.5 shrink-0 ml-auto">
          <Tooltip content="Lưu trạng thái filter" side="top" className="inline-flex w-auto shrink-0">
            <button
              type="button"
              onClick={handleSaveFilters}
              aria-label="Lưu trạng thái filter"
              className="flex items-center justify-center p-1.5 rounded border border-fb-border bg-white hover:bg-fb-surface-muted hover:border-fb-border text-fb-text-secondary shadow-sm transition-colors cursor-pointer shrink-0"
            >
              <FloppyDisk className="size-4 text-fb-text-secondary" weight="bold" />
            </button>
          </Tooltip>
          <Tooltip content="Đặt lại bộ lọc mặc định" side="top" className="inline-flex w-auto shrink-0">
            <button
              type="button"
              onClick={handleResetFilters}
              aria-label="Đặt lại bộ lọc mặc định"
              className="flex items-center justify-center p-1.5 rounded border border-fb-border bg-white hover:bg-fb-surface-muted hover:border-fb-border text-fb-text-secondary shadow-sm transition-colors cursor-pointer shrink-0"
            >
              <ArrowCounterClockwise className="size-4 text-fb-text-secondary" weight="bold" />
            </button>
          </Tooltip>
          {/* "Xuất Dữ Liệu" (REQ-20261126-01): before "Mở rộng cột", a popup with XLSX/PDF. Muted when
              no project is selected (a scope-wide export is not allowed) or more than 3 projects are
              selected in the Dự án filter. */}
          <PopupMenuButton
            ariaLabel="Xuất dữ liệu"
            disabled={projectFilters.length === 0 || projectFilters.length > 3}
            disabledTooltip="Chọn 1 đến 3 project để xuất dữ liệu"
            label={<span className="inline-flex items-center gap-1.5"><DownloadSimple size={16} weight="bold" /><span>Xuất Dữ Liệu</span></span>}
            menuItems={[
              { label: 'Xuất XLSX', icon: <FileXls size={16} />, onClick: () => { void handleExport('xlsx'); } },
              { label: 'Xuất PDF', icon: <FilePdf size={16} />, onClick: () => { void handleExport('pdf'); } },
            ]}
          />
          {/* "Mở rộng cột" (owner 2026-11-10): after "Đặt lại bộ lọc mặc định", with its text. */}
          <button
            type="button"
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-fb-border bg-white hover:bg-fb-surface-muted text-xs font-semibold text-fb-text-secondary shadow-sm transition-colors cursor-pointer shrink-0"
            onClick={toggleAllColumns}
            title={anyColumnCollapsed ? 'Mở rộng mọi cột đang thu gọn (START-E2E, START-DATE, DESIGN, DEV, TEST, PENTEST)' : 'Thu gọn về mặc định (START-E2E, START-DATE, PENTEST)'}
          >
            {anyColumnCollapsed ? <ArrowsOutLineHorizontal size={16} weight="bold" /> : <ArrowsInLineHorizontal size={16} weight="bold" />}
            <span>{anyColumnCollapsed ? 'Mở rộng cột' : 'Thu gọn cột'}</span>
          </button>
        </div>
      </div>

      <div className="border-t border-fb-border pt-3 mb-4">
        <button
          type="button"
          onClick={() => setAdvancedFiltersOpen((prev) => !prev)}
          className="flex items-center gap-1.5 text-xs font-bold text-black hover:text-[var(--color-text-brand)] transition-colors"
        >
          {advancedFiltersOpen ? <CaretDown className="size-4 text-[var(--color-text-brand)]" weight="bold" /> : <CaretRight className="size-4 text-[var(--color-text-brand)]" weight="bold" />}
          <span>Advanced Filters</span>
        </button>
        {advancedFiltersOpen && (
          <div className="mt-3 space-y-3 pl-2 border-l-2 border-[var(--color-text-brand)] pt-1">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[11px] font-bold text-black">Chọn lớp dữ liệu</label>
                <span className="text-[11px] text-fb-text-secondary font-medium">Chọn 1 ngày: hiển thị trạng thái của mọi Epic tại ngày đó (30 ngày import gần nhất và cuối mỗi tuần).</span>
              </div>
              {availableLayerDates.length === 0 ? (
                <p className="text-[11px] text-fb-text-secondary">Chưa có lớp dữ liệu nào trong hệ thống.</p>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  {recentLayerDates.map((layer, idx) => {
                    const isSelected = layer === effectiveLayerAnchor;
                    return (
                      <button
                        key={layer}
                        type="button"
                        onClick={() => { setSelectedLayerAnchor(layer); setPage(1); }}
                        title={`Xem trạng thái các Epic tại ngày ${layer}${layerSourceNote(layer)}`}
                        className={`flex items-center gap-1.5 rounded-none border px-3 py-1.5 text-xs font-bold cursor-pointer transition-all ${isSelected ? 'border-[var(--color-text-brand)] bg-[var(--color-text-brand)] text-white' : 'border-fb-border bg-white text-fb-text-primary hover:border-black'}`}
                      >
                        {isSelected && <Check className="size-3.5" weight="bold" />}
                        <span>{layer}</span>
                        {data?.layerDateSources?.[layer] && <span className={`text-[11px] font-normal ${isSelected ? 'text-white' : 'text-fb-text-secondary'}`}>{layerSourceNote(layer).trim()}</span>}
                        {idx === 0 && <span className="bg-black text-white px-1 text-[11px] uppercase">Mới nhất</span>}
                      </button>
                    );
                  })}
                  {olderLayerDates.length > 0 && (
                    <select
                      className={`rounded-none border px-2 py-1.5 text-xs font-bold font-mono cursor-pointer ${olderLayerDates.includes(effectiveLayerAnchor) ? 'border-[var(--color-text-brand)] text-[var(--color-text-brand)]' : 'border-fb-border text-fb-text-primary'}`}
                      value={olderLayerDates.includes(effectiveLayerAnchor) ? effectiveLayerAnchor : ''}
                      onChange={(event) => { if (event.target.value) { setSelectedLayerAnchor(event.target.value); setPage(1); } }}
                      title="Chọn 1 ngày cũ hơn (ngoài 5 ngày gần nhất)"
                    >
                      <option value="">Lớp dữ liệu cũ hơn…</option>
                      {olderLayerDates.map((layer) => <option key={layer} value={layer}>{layer}{layerSourceNote(layer)}</option>)}
                    </select>
                  )}
                </div>
              )}
              {pastAsOfDate && (
                <label className="mt-2 flex cursor-pointer items-center gap-2 text-xs font-bold text-black">
                  <input type="checkbox" checked={changedSinceOnly} onChange={(event) => { setChangedSinceOnly(event.target.checked); setPage(1); }} />
                  Chỉ Epic đã thay đổi từ ngày {pastAsOfDate.split('-').reverse().join('/')} đến hôm nay
                </label>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 border-t border-fb-border pt-3">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-black">Epic tạo mới từ (Created Date ≥)</label>
                <input
                  type="date"
                  value={createdDateFrom}
                  onChange={(event) => { setCreatedDateFrom(event.target.value); setPage(1); }}
                  className={`w-full rounded-none border ${createdDateFrom ? 'border-status-danger has-filter' : 'border-fb-border'} bg-white px-3 py-1.5 text-xs outline-none focus:border-[var(--color-text-brand)] font-mono`}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-black">Epic start date từ (Start CNTT / T1 ≥)</label>
                <input
                  type="date"
                  value={startDateFromFilter}
                  onChange={(event) => { setStartDateFromFilter(event.target.value); setPage(1); }}
                  className={`w-full rounded-none border ${startDateFromFilter ? 'border-status-danger has-filter' : 'border-fb-border'} bg-white px-3 py-1.5 text-xs outline-none focus:border-[var(--color-text-brand)] font-mono`}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-black">Epic golive sau (Due Date ≥)</label>
                <input
                  type="date"
                  value={dueDateFromFilter}
                  onChange={(event) => { setDueDateFromFilter(event.target.value); setPage(1); }}
                  className={`w-full rounded-none border ${dueDateFromFilter ? 'border-status-danger has-filter' : 'border-fb-border'} bg-white px-3 py-1.5 text-xs outline-none focus:border-[var(--color-text-brand)] font-mono`}
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {isLoading || domainPending ? (
        <TableSkeleton rows={8} />
      ) : filteredRows.length === 0 ? (
        <EmptyState title="Không có Epic phù hợp" description="Thử thay đổi bộ lọc." />
      ) : (
        <TableContainer className="ttm-epic-table-wrap">
          {/* Fluid responsive layout: Epic column absorbs flexible remaining width,
              while metric, date and status columns are snug and centered with min-widths. */}
          <Table className={`ttm-align-top w-full ${compact ? 'ttm-table-compact' : 'min-w-[1200px]'}`}>
            <THead>
              <TR>
                <TH className="ttm-col-index text-center align-top" title="Số thứ tự dòng trên bảng đang hiển thị">#</TH>
                <TH className={`ttm-epic-col-sticky ttm-col-border-right text-left align-top ${compact ? 'min-w-[160px]' : 'min-w-[200px]'}`} title="issues.issue_key / issues.issue_name">EPIC</TH>
                <TH className="ttm-cw-shrink ttm-col-tight w-[1%] min-w-[44px] text-center align-top" title="Epic có comment (cờ: cam = Giao việc To do, xanh lá = Done) và/hoặc bạn đã ẩn (mắt gạch chéo) — bấm để mở Review Notes">REVIEW</TH>
                <TH className="ttm-cw-scoring ttm-col-tight w-[1%] min-w-[120px] ttm-col-border-right text-left align-top" title="Tính toán (alertLevel) — không lưu trực tiếp trong CSDL">SCORING</TH>
                <TH className="ttm-cw-pass ttm-col-tight w-[1%] min-w-[38px] text-center align-top ttm-col-pass" title="Đánh giá kết quả TTM-CNTT (QLDA): Đạt (xanh) / Fail (orange); bên dưới là TTM-E2E: Đạt (xanh dương nhạt) / Fail (nâu nhạt)">PASS</TH>
                <TH className="ttm-cw-strip w-[1%] min-w-[132px] text-left align-top" title="Baseline (dòng trên) = Start Date + TTM-CNTT (QLDA); Thực tế (dòng dưới) = Start Date → R4G Date (hoặc hôm nay nếu chưa có)">TTM-CNTT (QLDA)</TH>
                <TH className="ttm-cw-strip w-[1%] ttm-col-border-right min-w-[132px] text-left align-top" title="Baseline (dòng trên) = T0 + TTM-E2E; Thực tế (dòng dưới) = T0 → Due Date (hoặc hôm nay nếu chưa có). T0 = Idea Approved Date, hoặc Start Date, hoặc ngày tạo Jira">TTM-E2E</TH>
                <TH className="ttm-cw-shrink ttm-col-tight w-[1%] min-w-[72px] text-left align-top" title="issues.current_status">STATUS</TH>
                <CollapsiblePhaseHeader phase="START_E2E" isCollapsed={collapsedColumns.has('START_E2E')} onToggle={toggleColumn} />
                <CollapsiblePhaseHeader phase="START_DATE" isCollapsed={collapsedColumns.has('START_DATE')} onToggle={toggleColumn} />
                <CollapsiblePhaseHeader phase="DESIGN" isCollapsed={collapsedColumns.has('DESIGN')} onToggle={toggleColumn} />
                <CollapsiblePhaseHeader phase="DEV" isCollapsed={collapsedColumns.has('DEV')} onToggle={toggleColumn} />
                <CollapsiblePhaseHeader phase="TEST" isCollapsed={collapsedColumns.has('TEST')} onToggle={toggleColumn} />
                <CollapsiblePhaseHeader phase="PENTEST" isCollapsed={collapsedColumns.has('PENTEST')} onToggle={toggleColumn} />
                <TH className="ttm-cw-date w-[1%] min-w-[78px] text-left align-top" title={'Baseline = Start Date + 100% TTM-CNTT (QLDA); dòng dưới = issues.r4g_date\nHoàn thành: status Epic = R4GOLIVE, hoặc có R4G Date, hoặc mọi story ≥ Ready for Golive'}>R4GOLIVE</TH>
                <TH className="ttm-cw-date w-[1%] min-w-[78px] text-left align-top" title="Baseline = Ngày duyệt ý tưởng (hoặc Ngày epic created nếu không có) + 20 ngày làm việc, không tính holiday. Dòng dưới = issues.due_date">DUE DATE</TH>
              </TR>
            </THead>
            <TBody>
              {pageRows.map((row: EpicAlertRowPhased, rowIndex: number) => {
                const isMissingCore = !row.t1StartDate;
                const isTtmExcluded = Boolean(row.ttmBlackListed || row.ttmExclusion);
                return (
                  <TR
                    key={row.epicKey}
                    className={[row.hasDataAnomaly ? 'missing-row' : '', 'ttm-epic-row', pinnedRowKey === row.epicKey ? 'is-row-pinned' : ''].filter(Boolean).join(' ')}
                    onClick={(event) => {
                      // Links, buttons and form controls keep their own job; selecting text doesn't pin either.
                      if ((event.target as HTMLElement).closest('a, button, input, select, textarea, label, [role="button"], [role="switch"], [role="dialog"]')) return;
                      if (window.getSelection()?.toString()) return;
                      setPinnedRowKey((current) => (current === row.epicKey ? null : row.epicKey));
                    }}
                  >
                    {/* "#" (owner 2026-11-27): the row's position on the page shown — not tied to an Epic, restarts at 1 on each page. */}
                    <TD className="ttm-col-index text-center align-top tabular-nums">{rowIndex + 1}</TD>
                    {/* No Start Date (T1): the second group of the list, Epic cell on the "Trễ pha" background (owner 2026-11-10). */}
                    <TD className={`ttm-epic-col-sticky ttm-col-border-right text-left align-top${isMissingCore ? ' ttm-epic-no-t1' : ''}`}>
                      {row.viewOnly && (
                        <Tooltip className="float-right ml-1 inline-flex w-auto" content="Epic trong Quyền xem — chỉ để xem, không tính vào bất kỳ chỉ số nào" multiline side="left">
                          <span aria-label="Epic trong Quyền xem (chỉ xem)" className="ttm-view-only-eye" role="img">
                            <Eye size={16} weight="bold" aria-hidden="true" />
                          </span>
                        </Tooltip>
                      )}
                      <AlertHistoryButton row={row} onOpen={setAlertHistoryRow} />
                      <JiraLinkButton epicKey={row.epicKey} viewIssueBaseUrl={viewIssueBaseUrl} />
                      <button
                        type="button"
                        className={`ttm-epic-key ${isTtmExcluded ? 'is-ttm-excluded !font-normal' : ''}`}
                        onClick={() => { trackDataUsage(); setMarkEpicKey(row.epicKey); }}
                        title={`Thông tin Epic — Lớp dữ liệu: ${formatDate(row.dataLayerDate)}${isTtmExcluded ? ' (Không tính TTM)' : ''}`}
                      >
                        {isTtmExcluded ? `(${row.epicKey})` : row.epicKey}
                        {row.newEpicType ? ` -> ${row.newEpicType}` : ''}
                      </button>
                      {row.epicName && (
                        <span className="ttm-epic-summary" title={row.epicName}>{truncateSummary(row.epicName, compact ? 50 : 60)}</span>
                      )}
                      {(row.epicType || row.ownerName) && (
                        <span className="ttm-project-tag">
                          {row.epicType ? `${row.epicType}. ` : ''}PM/SM: {row.ownerName || '-'}
                          {` — TTM-CNTT/E2E: ${row.ttmCnttTargetWorkingDays}/${row.ttmE2eTargetWorkingDays} ngày.`}
                        </span>
                      )}
                      {row.missingStandardInfo.filter((item) => item !== 'Start Date').length > 0 && (
                        <span>
                          {row.missingStandardInfo
                            .filter((item) => item !== 'Start Date')
                            .map((item) => (
                              <span key={item} className="ttm-missing-tag">Thiếu {item}</span>
                            ))}
                        </span>
                      )}
                    </TD>
                    <TD className="ttm-col-tight w-[1%] text-center align-top whitespace-nowrap px-1">
                      <EpicMarkCell onOpen={setMarkEpicKey} row={row} />
                    </TD>
                    <TD className="ttm-col-tight w-[1%] whitespace-normal px-2 text-left align-top ttm-col-border-right">
                      <EpicCommentCell row={row} />
                    </TD>
                    <TD className="ttm-col-tight w-[1%] text-center align-top whitespace-nowrap px-1 ttm-col-pass">
                      <TtmCnttPassCell row={row} />
                    </TD>
                    {isMissingCore ? (
                      <TD className="w-[1%] ttm-metric na text-left align-top px-1.5">Không tính được</TD>
                    ) : (
                      <TtmCnttStrips compact={compact} row={row} />
                    )}
                    {/* TTM-E2E: T0 (Idea Approved → Jira creation date) always resolves — independent
                        of Start Date, so this renders the same whether or not the Epic is missing
                        Start Date (see e2eGeometry in epic-row-geometry.ts). */}
                    <TtmE2eStrips compact={compact} row={row} />
                    <TD className="ttm-col-tight ttm-col-status w-[1%] text-left align-top whitespace-nowrap px-1.5"><StatusBadge status={row.currentStatus} />{row.changeSince && <ChangeSinceNote row={row} />}</TD>
                    <StartDateCell date={row.stages.release.baselineSourceDate} icon={CaretRight} isCollapsed={collapsedColumns.has('START_E2E')} label="T0" />
                    <StartDateCell date={isMissingCore ? null : row.t1StartDate} icon={CaretLineRight} isCollapsed={collapsedColumns.has('START_DATE')} label="T1" />
                    {isMissingCore ? (
                      // Wraps (TD is nowrap by default): one unbroken line here stretched the thin D/V/T/P stubs it spans.
                      <TD colSpan={5} className="ttm-metric na whitespace-normal text-left align-top">Chưa thể tính lịch TTM-CNTT (QLDA) do thiếu dữ liệu bắt buộc.</TD>
                    ) : (
                      <>
                        <CollapsiblePhaseCell cell={row.stages.design} isCollapsed={collapsedColumns.has('DESIGN')} laterPhaseDone={laterPhaseDoneFor(row, 0)} />
                        <CollapsiblePhaseCell cell={row.stages.dev} isCollapsed={collapsedColumns.has('DEV')} laterPhaseDone={laterPhaseDoneFor(row, 1)} />
                        <CollapsiblePhaseCell cell={row.stages.test} isCollapsed={collapsedColumns.has('TEST')} laterPhaseDone={laterPhaseDoneFor(row, 2)} />
                        <CollapsiblePhaseCell cell={row.stages.pentest} isCollapsed={collapsedColumns.has('PENTEST')} laterPhaseDone={laterPhaseDoneFor(row, 3)} />
                        <PhaseStageCell cell={row.stages.r4golive} actualDateText={row.r4gDate} actualDateSuffix={row.epicExtraDay > 0 ? `(+${row.epicExtraDay})` : undefined} laterPhaseDone={laterPhaseDoneFor(row, 4)} />
                      </>
                    )}
                    {/* Release: T0-based baseline, always resolves independent of Start Date. */}
                    <PhaseStageCell cell={row.stages.release} actualDateText={row.dueDate} />
                  </TR>
                );
              })}
            </TBody>
          </Table>
        </TableContainer>
      )}

      <div className="ttm-pagination-row">
        <div className="ttm-report-date">Dữ liệu cập nhật lần cuối: <b>{data ? formatDateTime(data.lastAggregatedAt) : '—'}</b></div>
        {filteredRows.length > 0 && (
          <nav className="ttm-pagination flex-nowrap whitespace-nowrap" aria-label="Điều hướng phân trang">
            <button type="button" className="ttm-button" disabled={currentPage <= 1} onClick={() => { trackDataUsage(); setPage((current) => Math.max(1, current - 1)); }}>‹ Trước</button>
            <span className="ttm-pagination-label whitespace-nowrap">Trang</span>
            <select className="ttm-select" aria-label="Chọn trang" value={currentPage} onChange={(event) => { trackDataUsage(); setPage(Number(event.target.value)); }}>
              {Array.from({ length: totalPages }, (_, index) => index + 1).map((pageNumber) => (
                <option key={pageNumber} value={pageNumber}>{pageNumber}</option>
              ))}
            </select>
            <span className="ttm-pagination-label whitespace-nowrap select-none">/&nbsp;{totalPages}</span>
            <button type="button" className="ttm-button" disabled={currentPage >= totalPages} onClick={() => { trackDataUsage(); setPage((current) => Math.min(totalPages, current + 1)); }}>Sau ›</button>
          </nav>
        )}
        <StatusColorLegend />
      </div>

      <p className="ttm-page-subtitle" style={{ marginTop: 12 }}>
        Hiển thị {pageRows.length ? (currentPage - 1) * PAGE_SIZE + 1 : 0}–{(currentPage - 1) * PAGE_SIZE + pageRows.length} / {data?.mode === 'paged' ? (data.totalCount ?? 0) : filteredRows.length} Epic{data ? ` — vai trò: ${ACCESS_ROLE_LABEL[data.accessRole]}` : ''}.
      </p>

      {alertHistoryRow && (
        <AlertHistoryPanel key={alertHistoryRow.epicKey} row={alertHistoryRow} onClose={() => setAlertHistoryRow(null)} />
      )}

      {markEpicKey && (
        <EpicMarkModal key={markEpicKey} epicKey={markEpicKey} onChanged={() => { void fetchData(); }} onClose={() => setMarkEpicKey(null)} viewAsUserId={viewAsUserId || undefined} />
      )}
    </div>
  );
}
