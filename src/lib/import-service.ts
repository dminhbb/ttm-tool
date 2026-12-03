import type { PoolClient } from 'pg';
import pool, { getClient } from './db';
import { parseCSV, mapCSVToRawIssues } from './csv-parser';
import { validateAllJiraIssues, parseJiraDate, type RowValidationResult } from './validator';
import { accumulateProjectComponents, splitComponents } from './project-component-service';
import { e2eGeometry } from './epic-row-geometry';
import { loadScoringContext } from './scoring-context-service';
import { BADGE_BY_ID } from './scoring/catalog';
import { toIsoDate } from './scoring/dates';
import { verdictBadges } from './scoring/projection';
import { scoreEpic } from './scoring/score-epic';
import type { EpicComplexity } from './scoring/types';
import { recordEpicAlertTimelineTransitions, type EpicAlertTimelineDetail, type EpicAlertTimelineStates } from './epic-alert-timeline-service';
import { EPIC_ISSUE_TYPES_SQL } from './issue-resolution-sql';
import { toDateKey } from './working-days';
import { getDenseZoneStart } from './data-layer-retention-service';
import { ADAPTER_TYPES, DEFAULT_ADAPTER, type AdapterType } from './adapters/index';
import { parsePyJiraApi } from './adapters/py-jira-api-adapter';
import { parsePureJiraExport } from './adapters/pure-jira-export-adapter';
import { refreshDerivedCaches } from './daily-cache-service';
import { getImportAdmissionSettings, loadImportAdmissionList, loadLastUnreleasedSeen, MAX_EPIC_DELETIONS_PER_IMPORT, recordDeniedEpicsOfImport, recordProvenExemptions, type DeniedImportDeletionOutcome } from './denied-import-service';
import { describeViolations, normalizeEpicKey, planImportAdmission, vietnamIsoDate } from './import-admission-rules';
import { isLevel1IssueType } from './issue-hierarchy';
import { computeEpicComplexity } from './epic-complexity';
import { epicExtraDayToInt } from './epic-extra-day';
import { syncImportBlackList, syncImportNewEpicTypeBlackList } from './import-black-list';
import { deleteDescendantIssuesOfRetypedEpics, loadRetypedEpicKeys } from './epic-deletion-service';
import { ttmAppliedColumnsOf, type TtmAppliedColumns } from './import-ttm-applied-columns';
import { VALID_EPIC_COMPLEXITIES } from './status-alert-rule-types';
import { normalizeTtmApplied, parseExceptPlanDate } from './scoring/ttm-applied';

// Epic complexity rule (CT/TNM/SP/HTM/QT/DV/GPNT × Lv12/Lv34): see computeEpicComplexity in epic-complexity.ts.
const VALID_COMPLEXITY = VALID_EPIC_COMPLEXITIES;

/**
 * For a file without the "TTM-applied" and/or "except-TTM-plan" column: the batch's issue rows take that field
 * from the issue's newest earlier version (aggregated_at not after this batch's), so a Jira UI export or an
 * older crawl file never blanks the field out. No earlier version → stays NULL. No-op when both columns are present.
 */
export async function carryForwardMissingTtmAppliedColumns(client: Pick<PoolClient, 'query'>, batchId: number, columns: TtmAppliedColumns): Promise<number> {
  if (columns.hasTtmApplied && columns.hasExceptTtmPlan) return 0;
  const result = await client.query(`
    UPDATE issues cur SET
      ttm_applied = CASE WHEN $2::boolean THEN cur.ttm_applied ELSE prev.ttm_applied END,
      except_ttm_plan = CASE WHEN $3::boolean THEN cur.except_ttm_plan ELSE prev.except_ttm_plan END
    FROM (
      SELECT DISTINCT ON (p.issue_key) p.issue_key, p.ttm_applied, p.except_ttm_plan
      FROM issues p
      JOIN issues b ON b.issue_key = p.issue_key AND b.source_import_batch_id = $1
      WHERE p.source_import_batch_id <> $1 AND p.aggregated_at <= b.aggregated_at
      ORDER BY p.issue_key, p.aggregated_at DESC, p.id DESC
    ) prev
    WHERE cur.source_import_batch_id = $1 AND cur.issue_key = prev.issue_key
      AND (prev.ttm_applied IS NOT NULL OR prev.except_ttm_plan IS NOT NULL);
  `, [batchId, columns.hasTtmApplied, columns.hasExceptTtmPlan]);
  return result.rowCount ?? 0;
}

/**
 * Epic_Real_Start_Date (crawl tool V16.1, owner 2026-11-04): an Epic row of this batch whose value is empty (no column,
 * '' or 'NULL') takes the value of the Epic's newest earlier version that has one (aggregated_at not after this batch's)
 * — run inside the import transaction, so the batch is committed with the value already in place. Since every import
 * carries it over, that newest earlier non-empty value is the one of the Epic's previous row. No earlier value → stays
 * NULL. Returns how many rows were filled.
 */
export async function carryForwardEpicRealStartDate(client: Pick<PoolClient, 'query'>, batchId: number): Promise<number> {
  const result = await client.query(`
    UPDATE issues cur SET epic_real_start_date = prev.epic_real_start_date
    FROM (
      SELECT DISTINCT ON (p.issue_key) p.issue_key, p.epic_real_start_date
      FROM issues p
      JOIN issues b ON b.issue_key = p.issue_key AND b.source_import_batch_id = $1
      WHERE p.source_import_batch_id <> $1 AND p.aggregated_at <= b.aggregated_at AND p.epic_real_start_date IS NOT NULL
        AND UPPER(b.issue_type) IN (${EPIC_ISSUE_TYPES_SQL}) AND b.epic_real_start_date IS NULL
      ORDER BY p.issue_key, p.aggregated_at DESC, p.id DESC
    ) prev
    WHERE cur.source_import_batch_id = $1 AND cur.issue_key = prev.issue_key AND cur.epic_real_start_date IS NULL
      AND UPPER(cur.issue_type) IN (${EPIC_ISSUE_TYPES_SQL});
  `, [batchId]);
  return result.rowCount ?? 0;
}

/**
 * Daily imports only carry the issues that changed that day, so a level-1 row in a new batch says
 * nothing about its Epic's `new_epic_type` / `ky_danh_gia` when the row doesn't carry them. Before the
 * batch is sealed, copy those two columns forward from the newest earlier version of the same Epic, so
 * a re-type marker the admin seeded or an earlier re-typed import set is never lost to a NULL.
 *
 * `new_epic_type`: a normal Epic row (newEpicType unset) must KEEP the value a previous CTNB/YCPT
 * import recorded, so the Epic stays black-listed until it is explicitly back to type Epic — that
 * explicit "back to Epic" clearing happens in the mapper (the row is stored with new_epic_type NULL
 * only when the source row is confirmed Epic; see syncImportNewEpicTypeBlackList's remove). To keep
 * this SQL simple, it fills every NULL column (a value this batch carries is never overwritten); the caller clears new_epic_type = NULL afterwards
 * for the Epics whose current row is a confirmed Epic. `ky_danh_gia` is always forwarded (import never
 * sets it itself).
 */
export async function carryForwardNewEpicTypeAndPeriod(client: Pick<PoolClient, 'query'>, batchId: number, epicKeysConfirmedEpic: ReadonlySet<string> = new Set()): Promise<{ forwarded: number; cleared: number }> {
  const result = await client.query(`
    UPDATE issues cur SET
      new_epic_type = COALESCE(cur.new_epic_type, prev.new_epic_type),
      ky_danh_gia = COALESCE(cur.ky_danh_gia, prev.ky_danh_gia)
    FROM (
      SELECT DISTINCT ON (p.issue_key) p.issue_key, p.new_epic_type, p.ky_danh_gia
      FROM issues p
      JOIN issues b ON b.issue_key = p.issue_key AND b.source_import_batch_id = $1
      WHERE p.source_import_batch_id <> $1 AND p.aggregated_at <= b.aggregated_at
        AND UPPER(b.issue_type) IN (${EPIC_ISSUE_TYPES_SQL})
        AND (p.new_epic_type IS NOT NULL OR p.ky_danh_gia IS NOT NULL)
      ORDER BY p.issue_key, p.aggregated_at DESC, p.id DESC
    ) prev
    WHERE cur.source_import_batch_id = $1 AND cur.issue_key = prev.issue_key
      AND UPPER(cur.issue_type) IN (${EPIC_ISSUE_TYPES_SQL});
  `, [batchId]);

  let cleared = 0;
  if (epicKeysConfirmedEpic.size > 0) {
    const keys = [...epicKeysConfirmedEpic];
    const clear = await client.query(
      `UPDATE issues SET new_epic_type = NULL WHERE source_import_batch_id = $1 AND issue_key = ANY($2::text[]) AND UPPER(issue_type) IN (${EPIC_ISSUE_TYPES_SQL});`,
      [batchId, keys],
    );
    cleared = clear.rowCount ?? 0;
  }
  return { forwarded: result.rowCount ?? 0, cleared };
}

/**
 * Derives the alert timeline for one import batch from the canonical `issues` rows already stored
 * for it (Cảnh báo muộn/Fail TTM-CNTT/E2E, thiếu Start Date, dữ liệu bất thường, as of that batch's
 * aggregatedAtDate). Every Epic is judged by the Epic Scoring Service — the same verdicts every screen
 * shows — so the timeline can never disagree with what a screen shows for the same Epic. Every write is
 * idempotent (ON CONFLICT upsert / unique constraint), so this is safe to call again for a batch
 * whose raw `issues` rows are still present — it never re-reads or re-validates the original CSV.
 */
export async function aggregateBatchData(client: PoolClient, batchId: number, aggregatedAtDate: Date): Promise<void> {
  const ctx = await loadScoringContext(toDateKey(aggregatedAtDate));
  const epicRows = await client.query<{
    complexity: string | null; dueDate: string | null; epicKey: string; ideaApprovedDate: string | null;
    jiraCreatedAt: string | null; r4gDate: string | null; requestType: string | null;
    requirementLevel: string | null; startDate: string | null; status: string;
    ttmApplied: string | null; exceptTtmPlan: string | null;
  }>(`
    SELECT i.issue_key AS "epicKey", i.current_status AS status, i.epic_complexity_type AS complexity,
      i.idea_approved_date::text AS "ideaApprovedDate", i.start_date::text AS "startDate",
      i.r4g_date::text AS "r4gDate", i.due_date::text AS "dueDate", i.jira_created_at::text AS "jiraCreatedAt",
      i.requirement_level AS "requirementLevel",
      NULLIF(i.request_type, '') AS "requestType",
      i.ttm_applied AS "ttmApplied", i.except_ttm_plan AS "exceptTtmPlan"
    FROM issues i
    WHERE i.source_import_batch_id = $1 AND UPPER(i.issue_type) IN (${EPIC_ISSUE_TYPES_SQL});
  `, [batchId]);
  // epic_alert_timeline transitions (Fail TTM-CNTT/E2E, thiếu Start Date, dữ liệu bất thường) are
  // collected per-epic here and applied in ONE batched diff below (see
  // recordEpicAlertTimelineTransitions) instead of one write per epic — same connection-cap
  // reasoning as everything else recorded during import.
  const timelineStatesByEpic = new Map<string, EpicAlertTimelineStates>();
  for (const epic of epicRows.rows) {
    const card = scoreEpic({
      epicKey: epic.epicKey,
      status: epic.status,
      complexity: epic.complexity && VALID_COMPLEXITY.has(epic.complexity) ? (epic.complexity as EpicComplexity) : null,
      ideaApprovedDate: toIsoDate(epic.ideaApprovedDate),
      jiraCreatedAt: toIsoDate(epic.jiraCreatedAt),
      startDate: toIsoDate(epic.startDate),
      r4gDate: toIsoDate(epic.r4gDate),
      dueDate: toIsoDate(epic.dueDate),
      requestType: epic.requestType,
      requirementLevel: epic.requirementLevel,
      phaseCompletion: null,
      // TTM-applied (2026-10-26): 'Không áp dụng' Epics are black listed by this import, so the timeline leaves them out too.
      ttmApplied: normalizeTtmApplied(epic.ttmApplied),
      ttmExclusion: normalizeTtmApplied(epic.ttmApplied) === 'NOT_APPLICABLE' ? 'BLACK_LISTED' : null,
      exceptPlanRaw: epic.exceptTtmPlan,
      exceptPlanDate: parseExceptPlanDate(epic.exceptTtmPlan),
    }, ctx);
    // The TTM verdicts ignore the "Phạm vi" gate (a run is recorded even for an Epic the screens show as
    // "Ngoài phạm vi"), data-quality findings are the ones still active.
    const verdicts = verdictBadges(card.findings);
    const anomalies = card.findings.filter((item) => !item.suppressedBy && BADGE_BY_ID.get(item.badge)?.axis === 'DATA_QUALITY' && BADGE_BY_ID.get(item.badge)?.group === 'ALERT');
    const missingStartDate = anomalies.some((item) => item.badge === 'ANOMALY_R1_MISSING_START_DATE');
    const otherAnomalies = anomalies.filter((item) => item.badge !== 'ANOMALY_R1_MISSING_START_DATE');

    // Key order matters: the diff in recordEpicAlertTimelineTransitions compares JSON.stringify of the
    // stored jsonb (keys come back shortest-first), so keep 'status' (the Epic's Jira status, shown in
    // "Epic History") ahead of fromDate/targetDate or every open run would be rewritten on every import.
    const cnttDetail: EpicAlertTimelineDetail = { status: epic.status, fromDate: card.derived.cnttFromDate, targetDate: card.derived.cnttTargetDate };
    const failCnttDetail: EpicAlertTimelineDetail | null = verdicts.has('CNTT_FAIL') ? cnttDetail : null;
    const lateCnttDetail: EpicAlertTimelineDetail | null = verdicts.has('CNTT_LATE') ? cnttDetail : null;
    const failE2eDetail: EpicAlertTimelineDetail | null = card.findings.some((item) => !item.suppressedBy && item.badge === 'E2E_FAIL')
      ? (() => { const e2e = e2eGeometry(card.derived, ctx); return { baselineDate: e2e.baselineDate, actualToDate: e2e.actualToDate }; })()
      : null;

    timelineStatesByEpic.set(epic.epicKey, {
      FAIL_TTM_CNTT: { active: failCnttDetail !== null, detail: failCnttDetail },
      LATE_TTM_CNTT: { active: lateCnttDetail !== null, detail: lateCnttDetail },
      FAIL_TTM_E2E: { active: failE2eDetail !== null, detail: failE2eDetail },
      MISSING_START_DATE: { active: missingStartDate, detail: null },
      DATA_ANOMALY: {
        active: otherAnomalies.length > 0,
        detail: otherAnomalies.length > 0 ? { rules: otherAnomalies.map((item) => item.message).join('; ') } : null,
      },
    });
  }
  await recordEpicAlertTimelineTransitions(client, aggregatedAtDate, timelineStatesByEpic, batchId);
  // Phase completion (design / dev / test / R4GOLIVE done) is not recorded: it is evaluated live from the
  // current Story/Subtask statuses on every request (epic-phase-completion-service.ts).
}

export interface ImportBatch {
  id: number;
  fileName: string;
  importType: string;
  importedBy: string;
  importedAt: Date;
  aggregatedAt: Date;
  totalRows: number;
  successRows: number;
  warningRows: number;
  errorRows: number;
  /** Reporting label only — 'FAILED' (errorRows > 0) no longer means nothing was saved: rows that
   * failed validation are skipped individually (see `validIssues` in processImport), every other
   * row in the batch is still ingested and aggregated normally. */
  status: 'SUCCESS' | 'FAILED' | 'COMPLETED_WITH_WARNINGS';
  /** Rows dropped by "Từ chối import" (from metadata_json; 0 for batches imported before it). */
  deniedRows: number;
  /** The batch's issue rows are all still stored — it is one of the 30 newest import days (data-layer-retention.ts). Older batches keep only the versions in force at the weekly snapshot dates. */
  hasFullData: boolean;
}

export interface ImportResult {
  batchId: number;
  fileName: string;
  aggregatedAt: string;
  totalRows: number;
  successRows: number;
  warningRows: number;
  errorRows: number;
  status: 'SUCCESS' | 'FAILED' | 'COMPLETED_WITH_WARNINGS';
  validationReport: RowValidationResult[];
  /** Rows dropped by "Từ chối import" — not counted in totalRows. */
  deniedRows: number;
  deniedEpics: ImportDeniedEpic[];
  /** Rows left out because their Epic was re-typed to CTNB/YCPT (Stories/Subtasks). */
  retypedSkippedRows: number;
  /** What happened to the data the database already held of the denied Epics (null for validateOnly). */
  deniedDataOutcome: (DeniedImportDeletionOutcome & { maxDeletions: number }) | null;
  /** Epics admitted thanks to the rule B proof and newly listed as "Cho phép import" (AUTO_EXEMPT). */
  provenExemptEpicKeys: string[];
}

export interface ImportDeniedEpic {
  epicKey: string;
  /** LIST: listed in Từ chối import; RULE: denied now by an automatic rule (and listed as AUTO_RULE);
   * RETYPED_NEW: CTNB/YCPT row of a key the system never had — denied, not listed. */
  origin: 'LIST' | 'RULE' | 'RETYPED_NEW';
  reason: string;
}

/** Calendar day (Vietnam) of a raw date of the import file, for the "Từ chối import" rules. */
function admissionIsoDate(raw: string): string | null {
  return vietnamIsoDate(parseJiraDate(raw));
}

/** importType/importedBy just label the import_batches row for the history screen — default
 * ('MANUAL'/'System') matches the UI upload path; the token-authenticated auto-import route
 * (src/app/api/data-source/import/auto/route.ts) passes 'AUTO'/'Python Script (Auto Import)' so
 * the two entry points stay distinguishable in "Nhật ký lịch sử import". */
/** REQ-20261202-10: the re-typed (CTNB/YCPT) keys of a file that ALREADY are Epics of the system
 * (in any data layer). An empty input returns an empty set. */
async function loadExistingEpicKeys(keys: readonly string[]): Promise<ReadonlySet<string>> {
  const upper = [...new Set(keys.map((key) => key.trim().toUpperCase()).filter(Boolean))];
  if (upper.length === 0) return new Set();
  const result = await pool.query<{ issueKey: string }>(
    `SELECT DISTINCT issue_key AS "issueKey" FROM issues WHERE issue_key = ANY($1::text[]) AND UPPER(issue_type) IN (${EPIC_ISSUE_TYPES_SQL});`,
    [upper],
  );
  return new Set(result.rows.map((row) => row.issueKey.toUpperCase()));
}

export async function processImport(
  fileName: string,
  csvText: string,
  aggregatedAtDate: Date,
  validateOnly: boolean = false,
  adapterType: AdapterType = DEFAULT_ADAPTER,
  importType: string = 'MANUAL',
  importedBy: string = 'System',
): Promise<ImportResult> {
  // 1. Parse CSV — dispatch to the correct adapter
  let parsedIssues;
  let parsedHeaders: string[];
  if (adapterType === ADAPTER_TYPES.PY_JIRA_API) {
    ({ issues: parsedIssues, headers: parsedHeaders } = parsePyJiraApi(csvText));
  } else {
    // PURE_JIRA_EXPORT (original / legacy path)
    const parsedRows = parseCSV(csvText);
    ({ issues: parsedIssues, headers: parsedHeaders } = mapCSVToRawIssues(parsedRows));
    // parsePureJiraExport is a thin wrapper — call it for symmetry in future
    void parsePureJiraExport; // explicit reference so tree-shaking keeps the module
  }

  // 1b. "Từ chối import" — drop every row of a denied Epic (listed in denied_import_epics, or breaking
  // an automatic rule) before anything is validated or stored: the rest of the pipeline never sees
  // them. See import-admission-rules.ts.
  const reTypedKeys = parsedIssues
    .filter((issue) => isLevel1IssueType(issue.issueType) && issue.newEpicType)
    .map((issue) => normalizeEpicKey(issue.issueKey));
  const [admissionList, admissionSettings, lastUnreleasedSeen, existingReTypedKeys, markedRetypedKeys] = await Promise.all([
    loadImportAdmissionList(),
    getImportAdmissionSettings(),
    loadLastUnreleasedSeen(pool, parsedIssues.filter((issue) => isLevel1IssueType(issue.issueType)).map((issue) => normalizeEpicKey(issue.issueKey))),
    // REQ-20261202-10: which re-typed (CTNB/YCPT) Epics of this file already exist in the system —
    // those are the ones to refresh + black-list; a brand-new CTNB/YCPT Epic is denied instead.
    loadExistingEpicKeys(reTypedKeys),
    // Their Stories/Subtasks stay out even when this file no longer carries the CTNB/YCPT row.
    loadRetypedEpicKeys(pool),
  ]);
  const admission = planImportAdmission(parsedIssues, admissionList, admissionSettings, admissionIsoDate, lastUnreleasedSeen, existingReTypedKeys, new Set(markedRetypedKeys));
  const rawIssues = admission.admitted;
  const deniedEpics = admission.deniedEpics.map((epic) => ({
    epicKey: epic.epicKey,
    origin: epic.origin,
    reason: epic.origin === 'LIST' ? 'Có trong danh sách Từ chối import' : describeViolations(epic.violations),
  }));
  const retypedSkippedRows = admission.retypedSkippedRowCount;
  const totalRows = rawIssues.length;

  // 2. Validate issues
  const validationReport = validateAllJiraIssues(rawIssues);
  
  let successRows = 0;
  let warningRows = 0;
  let errorRows = 0;

  for (const report of validationReport) {
    if (report.status === 'INVALID') {
      errorRows++;
    } else if (report.status === 'WARNING') {
      warningRows++;
    } else {
      successRows++;
    }
  }

  const batchStatus = errorRows > 0 
    ? 'FAILED' 
    : (warningRows > 0 ? 'COMPLETED_WITH_WARNINGS' : 'SUCCESS');

  // Return validation results early without saving to DB if validateOnly is true
  if (validateOnly) {
    return {
      batchId: 0,
      fileName,
      aggregatedAt: aggregatedAtDate.toISOString(),
      totalRows,
      successRows,
      warningRows,
      errorRows,
      status: batchStatus,
      validationReport,
      deniedRows: admission.deniedRowCount,
      deniedEpics,
      retypedSkippedRows,
      deniedDataOutcome: null,
      provenExemptEpicKeys: admission.provenExemptEpics.map((epic) => epic.epicKey),
    };
  }

  // Connect to DB client
  const client = await getClient();
  
  try {
    await client.query('BEGIN');

    // 3. Create Import Batch record
    const insertBatchQuery = `
      INSERT INTO import_batches (
        source_type, file_name, import_type, imported_by, aggregated_at, 
        total_rows, success_rows, warning_rows, error_rows, status, metadata_json
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      RETURNING id;
    `;
    const batchValues = [
      'CSV',
      fileName,
      importType,
      importedBy,
      aggregatedAtDate,
      totalRows,
      successRows,
      warningRows,
      errorRows,
      batchStatus,
      JSON.stringify({ validateOnly, adapterType, deniedRows: admission.deniedRowCount, deniedEpics, retypedSkippedRows })
    ];

    const batchRes = await client.query(insertBatchQuery, batchValues);
    const batchId = batchRes.rows[0].id;

    // List the Epics an automatic rule just denied and remove what the database already held of every
    // Epic denied in this file (no-op when none was) — before this batch's own rows go in. Only an
    // upload someone confirmed on screen may delete, and at most MAX_EPIC_DELETIONS_PER_IMPORT Epics;
    // otherwise the data stays for "Xóa dữ liệu còn tồn tại" (2026-10-19).
    const deniedDataOutcome = await recordDeniedEpicsOfImport(client, admission.deniedEpics, admissionIsoDate, importType !== 'AUTO');
    // Keep the rule B proof: Epics admitted only because the database saw them unreleased on/after B.
    const provenExemptEpicKeys = await recordProvenExemptions(client, admission.provenExemptEpics, admissionIsoDate);
    if (deniedDataOutcome.keptDataEpicKeys.length > 0 || provenExemptEpicKeys.length > 0) {
      await client.query('UPDATE import_batches SET metadata_json = $2 WHERE id = $1;', [
        batchId,
        JSON.stringify({ validateOnly, adapterType, deniedRows: admission.deniedRowCount, deniedEpics, retypedSkippedRows, deniedDataOutcome, provenExemptEpicKeys }),
      ]);
    }

    // 4. Ingest into canonical issues table if NOT validateOnly. Rows that failed validation
    // (status INVALID) are excluded from this insert loop (the upload response lists them, nothing is
    // stored for them) — only issues that passed validation are safe to write into the
    // canonical table and downstream aggregation (epic_alert_timeline).
    // This means one bad row no longer takes the whole batch down with it:
    // every other issue (including other Epics untouched by any error) still gets ingested and
    // aggregated normally. batchStatus stays 'FAILED' whenever errorRows > 0 purely as a reporting
    // label on the batch history screen — it no longer implies "nothing was saved".
    const validIssuesRaw = rawIssues.filter((_issue, index) => validationReport[index].status !== 'INVALID');

    // The Py Jira API export is denormalized (one row per issue, but the crawler has been seen to
    // re-emit the same issue — same issue_key — on more than one row within a single file, e.g.
    // when a multi-valued field is flattened without aggregation). `issues` is upserted with
    // ON CONFLICT (issue_key, source_import_batch_id) DO UPDATE, and Postgres cannot affect the
    // same conflict-target row twice within one statement, so two rows sharing an issue_key inside
    // the same insert/chunk fail the whole import with "ON CONFLICT DO UPDATE command cannot affect
    // row a second time". Collapse to one row per issue_key here — last occurrence in the file wins,
    // the same outcome sequential single-row upserts would have produced — before any DB write reads
    // or inserts from this set (the `issues` insert below, and aggregateBatchData's per-issue reads).
    const dedupedByIssueKey = new Map<string, typeof validIssuesRaw[number]>();
    for (const issue of validIssuesRaw) {
      dedupedByIssueKey.set(issue.issueKey, issue);
    }
    if (dedupedByIssueKey.size < validIssuesRaw.length) {
      console.warn(
        `processImport: collapsed ${validIssuesRaw.length - dedupedByIssueKey.size} duplicate-issue_key row(s) ` +
        `out of ${validIssuesRaw.length} valid row(s) in "${fileName}" (keeping the last occurrence of each issue_key).`,
      );
    }
    const validIssues = [...dedupedByIssueKey.values()];
    if (!validateOnly && validIssues.length > 0) {
      await accumulateProjectComponents(client, validIssues);

      // One INSERT per row would be one DB round trip per row (a real export is tens of thousands of
      // rows), but issues has 3 array
      // columns (epic_stories/story_subtasks/components) — unnest() can't cleanly expand "one
      // array value per row" alongside scalar columns (it flattens every level together), so this
      // stays a multi-row VALUES (...), (...), ... insert instead, chunked to stay well under
      // Postgres's 65535-bound-parameter limit (23 columns × 500 rows = 11,500 params/statement).
      // Still turns tens of thousands of round trips into a handful.
      const ISSUE_INSERT_CHUNK_SIZE = 500;
      const insertIssueColumns = [
        'source_system', 'jira_id', 'issue_key', 'issue_name', 'issue_type', 'current_status',
        'standard_status', 'assignee_name', 'epic_key', 'parent_key',
        'idea_approved_date', 'start_date', 'r4g_date', 'due_date',
        'epic_complexity_type', 'requirement_level', 'requesting_unit', 'source_import_batch_id', 'aggregated_at',
        'jira_created_at', 'jira_updated_at', 'epic_stories', 'story_subtasks', 'components',
        'previous_status', 'khau_ba', 'khau_co', 'khau_dev', 'khau_pm_sm', 'khau_po', 'khau_pentest', 'khau_sa', 'khau_sit_uat', 'note_ly_do_khac', 'main_fail_dept', 'ttm_applied', 'except_ttm_plan',
        'project_key', 'request_type',
        // Crawl tool V16 / V16.1 (2026-11-04) — 43 columns × 500 rows stays far below the 65535-parameter limit.
        'subtask_assignees_role', 'subtask_resolved', 'story_real_start_date', 'epic_real_start_date',
        // 2026-11-09, EPIC rows — 46 columns × 500 rows stays far below the 65535-parameter limit.
        'change_id', 'change_id_amt', 'pentest_status',
        // 2026-12-01, EPIC rows — epic_extra_day (REQ-20261130-06).
        'epic_extra_day',
        // 2026-12-02 — new_epic_type (REQ-20261202-10, Epic re-typed CTNB/YCPT) + ky_danh_gia
        // (REQ-20261202-11, evaluation period, seeded by admin). 48 columns × 500 rows stays far below
        // the 65535-parameter limit.
        'new_epic_type', 'ky_danh_gia',
      ];
      const insertIssueUpdateClause = `
        ON CONFLICT (issue_key, source_import_batch_id) DO UPDATE SET
          jira_id = EXCLUDED.jira_id,
          issue_name = EXCLUDED.issue_name,
          current_status = EXCLUDED.current_status,
          assignee_name = EXCLUDED.assignee_name,
          epic_key = EXCLUDED.epic_key,
          parent_key = EXCLUDED.parent_key,
          idea_approved_date = EXCLUDED.idea_approved_date,
          start_date = EXCLUDED.start_date,
          r4g_date = EXCLUDED.r4g_date,
          due_date = EXCLUDED.due_date,
          epic_complexity_type = EXCLUDED.epic_complexity_type,
          requirement_level = EXCLUDED.requirement_level,
          requesting_unit = EXCLUDED.requesting_unit,
          jira_created_at = EXCLUDED.jira_created_at,
          jira_updated_at = EXCLUDED.jira_updated_at,
          aggregated_at = EXCLUDED.aggregated_at,
          epic_stories = EXCLUDED.epic_stories,
          story_subtasks = EXCLUDED.story_subtasks,
          components = EXCLUDED.components,
          previous_status = EXCLUDED.previous_status,
          khau_ba = EXCLUDED.khau_ba,
          khau_co = EXCLUDED.khau_co,
          khau_dev = EXCLUDED.khau_dev,
          khau_pm_sm = EXCLUDED.khau_pm_sm,
          khau_po = EXCLUDED.khau_po,
          khau_pentest = EXCLUDED.khau_pentest,
          khau_sa = EXCLUDED.khau_sa,
          khau_sit_uat = EXCLUDED.khau_sit_uat,
          note_ly_do_khac = EXCLUDED.note_ly_do_khac,
          main_fail_dept = EXCLUDED.main_fail_dept,
          ttm_applied = EXCLUDED.ttm_applied,
          except_ttm_plan = EXCLUDED.except_ttm_plan,
          project_key = EXCLUDED.project_key,
          request_type = EXCLUDED.request_type,
          subtask_assignees_role = EXCLUDED.subtask_assignees_role,
          subtask_resolved = EXCLUDED.subtask_resolved,
          story_real_start_date = EXCLUDED.story_real_start_date,
          epic_real_start_date = EXCLUDED.epic_real_start_date,
          change_id = EXCLUDED.change_id,
          change_id_amt = EXCLUDED.change_id_amt,
          pentest_status = EXCLUDED.pentest_status,
          epic_extra_day = EXCLUDED.epic_extra_day,
          new_epic_type = EXCLUDED.new_epic_type,
          ky_danh_gia = EXCLUDED.ky_danh_gia,
          updated_at = NOW();
      `;

      const issueRows = validIssues.map((issue) => {
        // issue.epicType carries the raw 'Loại yêu cầu' (request type) text unchanged from both
        // adapters — see computeEpicComplexity for the actual SIMPLE/COMPLEX rule.
        const complexity = computeEpicComplexity(issue.epicType, issue.requirementLevel);
        const jiraId = parseInt(issue.issueId) || 0;
        const components = splitComponents(issue.components);
        // Parse Jira source timestamps — only provided by Py Jira API adapter for epics
        const jiraCreatedAt = issue.jiraCreatedAt ? parseJiraDate(issue.jiraCreatedAt) : null;
        const jiraUpdatedAt = issue.jiraUpdatedAt ? parseJiraDate(issue.jiraUpdatedAt) : null;
        // "Epic extra day(s)" (2026-12-01, REQ-20261130-06) — validate number: integer ≥ 0 else NULL.
        const epicExtraDay = epicExtraDayToInt(issue.epicExtraDay);

        return [
          'JIRA',
          jiraId,
          issue.issueKey,
          issue.summary,
          issue.issueType.toUpperCase(),
          issue.status,
          issue.status, // standard_status (mock mapping for now, to be detailed later)
          issue.assignee || null,
          issue.epicLink || null,
          issue.parentId || null,
          parseJiraDate(issue.ideaApprovedDate),
          parseJiraDate(issue.startDate),
          parseJiraDate(issue.r4gDate),
          parseJiraDate(issue.dueDate),
          complexity,
          issue.requirementLevel || null,
          issue.requestingUnit || null,
          batchId,
          aggregatedAtDate,
          jiraCreatedAt,
          jiraUpdatedAt,
          issue.epicStories?.length ? issue.epicStories : null,
          issue.storySubtasks?.length ? issue.storySubtasks : null,
          components.length ? components : null,
          issue.previousStatus || null,
          issue.khauBa || null,
          issue.khauCo || null,
          issue.khauDev || null,
          issue.khauPmSm || null,
          issue.khauPo || null,
          issue.khauPentest || null,
          issue.khauSa || null,
          issue.khauSitUat || null,
          issue.noteLyDoKhac || null,
          issue.mainFailDept || null,
          issue.ttmApplied || null,
          issue.exceptTtmPlan || null,
          // The file's own project key, else the issue-key prefix — what every reader used to derive from import_rows.
          issue.projectKey?.trim() || issue.issueKey.split('-')[0] || null,
          // The original "Loại yêu cầu" text (issue.epicType); complexity above is only its CT/SP classification.
          issue.epicType?.trim() || null,
          // Crawl tool V16 / V16.1: '' and 'NULL' are already undefined (crawlCellValue); an unreadable date is stored as NULL.
          issue.subtaskAssigneesRole || null,
          issue.subtaskResolved ? parseJiraDate(issue.subtaskResolved) : null,
          issue.storyRealStartDate ? parseJiraDate(issue.storyRealStartDate) : null,
          issue.epicRealStartDate ? parseJiraDate(issue.epicRealStartDate) : null,
          issue.changeId || null,
          issue.changeIdAmt || null,
          issue.pentestStatus || null,
          epicExtraDay,
          // new_epic_type (REQ-20261202-10): set only when the source row is a re-typed CTNB/YCPT Epic;
          // otherwise NULL (the carry-forward step after insert restores/clears it appropriately).
          issue.newEpicType || null,
          // ky_danh_gia (REQ-20261202-11): the import never assigns a period itself — always NULL here;
          // the carry-forward step preserves an admin-seeded value from an earlier version of the Epic.
          null,
        ];
      });

      for (let chunkStart = 0; chunkStart < issueRows.length; chunkStart += ISSUE_INSERT_CHUNK_SIZE) {
        const chunk = issueRows.slice(chunkStart, chunkStart + ISSUE_INSERT_CHUNK_SIZE);
        const values: unknown[] = [];
        const placeholders = chunk.map((row) => {
          const rowPlaceholders = row.map((_value, columnIndex) => `$${values.length + columnIndex + 1}`).join(', ');
          values.push(...row);
          return `(${rowPlaceholders})`;
        }).join(', ');
        await client.query(
          `INSERT INTO issues (${insertIssueColumns.join(', ')}) VALUES ${placeholders} ${insertIssueUpdateClause}`,
          values,
        );
      }

      // 4a. A file without the TTM-applied / except-TTM-plan column says nothing about it: keep the value of the
      // issue's previous version instead of storing NULL (2026-10-27).
      const ttmColumns = ttmAppliedColumnsOf(parsedHeaders);
      await carryForwardMissingTtmAppliedColumns(client, batchId, ttmColumns);
      // 4a'. Epic_Real_Start_Date empty → the Epic's previous value (owner 2026-11-04), whatever the file / adapter.
      await carryForwardEpicRealStartDate(client, batchId);

      // 4b. "TTM-applied" = 'Không áp dụng' → black list (inside this transaction, so the caches refreshed after COMMIT see it).
      // Only a file that carries the column decides — otherwise every Epic would read as "Theo quy định" and lose its
      // IMPORT black-list row.
      if (ttmColumns.hasTtmApplied) {
        await syncImportBlackList(
          client,
          validIssues
            .filter((issue) => isLevel1IssueType(issue.issueType))
            .map((issue) => ({ epicKey: issue.issueKey, projectKey: issue.projectKey?.trim() || issue.issueKey.split('-')[0] || '', ttmApplied: normalizeTtmApplied(issue.ttmApplied) })),
          batchId,
          aggregatedAtDate,
        );
      }

      // 4a''. Carry-forward new_epic_type / ky_danh_gia (REQ-20261202-10/-11). A level-1 row present in
      // this batch WITHOUT newEpicType is a confirmed Epic (Jira reports it as Epic again) → its
      // new_epic_type is cleared so it can be un-black-listed; epics absent from the batch keep their
      // marker. ky_danh_gia is always preserved (never set by import).
      const level1Issues = validIssues.filter((issue) => isLevel1IssueType(issue.issueType));
      const confirmedEpicKeys = new Set(
        level1Issues.filter((issue) => !issue.newEpicType).map((issue) => normalizeEpicKey(issue.issueKey)),
      );
      await carryForwardNewEpicTypeAndPeriod(client, batchId, confirmedEpicKeys);

      // 4c. Re-typed Epic (new_epic_type set) → black list (REQ-20261202-10). Only re-typed Epics whose
      // key already exists were admitted; a confirmed-Epic row in this batch un-black-lists the same
      // key (scoped to epics that were actually re-typed, never TTM-applied IMPORT rows).
      const retypedEpics = level1Issues.filter((issue) => issue.newEpicType);
      await syncImportNewEpicTypeBlackList(
        client,
        retypedEpics.map((issue) => ({ epicKey: issue.issueKey, projectKey: issue.projectKey?.trim() || issue.issueKey.split('-')[0] || '', newEpicType: issue.newEpicType! })),
        [...confirmedEpicKeys],
        batchId,
        aggregatedAtDate,
      );
      // 4c'. An Epic converted to CTNB/YCPT keeps its key but carries no Stories/Subtasks any more: delete
      // whatever the database still holds of them, in every data layer (the Epic itself is kept, to show
      // "ABC-123 -> CTNB" and its black-list row). Every Epic still marked, not only this batch's
      // (REQ-20261202-10 follow-up, REQ-20261203-13).
      await deleteDescendantIssuesOfRetypedEpics(client, await loadRetypedEpicKeys(client));

      // 5. Link relationships within the batch.
      //
      // Every one of these is a self-join of `issues` filtered to just this batch — but within
      // this same transaction that filter's true selectivity (tens of thousands of rows for a
      // real import) is invisible to the query planner: pg_statistic is only ever refreshed by
      // ANALYZE/autovacuum, never by the INSERTs this transaction just did, so the planner
      // estimates ~1 row for a `source_import_batch_id = $1` literal it has no stats for — and
      // reasonably (from its point of view) concludes a nested-loop join must be cheap, when the
      // real row counts make that a near-quadratic scan. Confirmed directly by EXPLAIN ANALYZE at
      // real import scale (~40,500 rows): 291s and 850 MILLION row comparisons on the worst of
      // these four queries with a misestimate, vs 1.6s with an accurate one. A plain ANALYZE right
      // after the bulk insert above is enough to fix every one of them — it's the actual cause
      // (bad stats), not a per-query workaround, and it costs under a second here.
      await client.query('ANALYZE issues;');

      // Link parents (Subtasks -> Stories). Split into two single-equality UPDATEs instead of one
      // `child.parent_key = CAST(parent.jira_id AS VARCHAR) OR child.parent_key = parent.issue_key`
      // join — an OR across two different comparisons isn't sargable for a hash/merge join either,
      // regardless of how good the statistics are (same anti-pattern already identified and fixed
      // once in this codebase — see RESOLVED_EPIC_KEY_JOIN's doc comment in issue-resolution-sql.ts).
      await client.query(`
        UPDATE issues child
        SET parent_id = parent.id
        FROM issues parent
        WHERE child.source_import_batch_id = $1
          AND parent.source_import_batch_id = $1
          AND child.parent_key = parent.issue_key
          AND child.parent_key IS NOT NULL;
      `, [batchId]);
      await client.query(`
        UPDATE issues child
        SET parent_id = parent.id
        FROM issues parent
        WHERE child.source_import_batch_id = $1
          AND parent.source_import_batch_id = $1
          AND child.parent_id IS NULL
          AND child.parent_key = CAST(parent.jira_id AS VARCHAR)
          AND child.parent_key IS NOT NULL;
      `, [batchId]);

      // Link epics (Stories/Tasks/Bugs -> Epics)
      await client.query(`
        UPDATE issues story
        SET epic_id = epic.id
        FROM issues epic
        WHERE story.source_import_batch_id = $1
          AND epic.source_import_batch_id = $1
          AND story.epic_key = epic.issue_key
          AND story.epic_key IS NOT NULL;
      `, [batchId]);

      // Link subtask directly to epic via parent's epic Link
      await client.query(`
        UPDATE issues child
        SET epic_id = parent.epic_id
        FROM issues parent
        WHERE child.source_import_batch_id = $1
          AND parent.source_import_batch_id = $1
          AND child.parent_id = parent.id
          AND parent.epic_id IS NOT NULL;
      `, [batchId]);

      // 6. Derive the alert timeline (epic_alert_timeline) for this batch.
      await aggregateBatchData(client, batchId, aggregatedAtDate);
    }

    await client.query('COMMIT');

    // Refresh the derived caches (company-wide TTM-Index/QA-Index + "Quản trị Epic" rows + the
    // Scoring Service's shadow scorecards) now that the new data is committed and visible — must run
    // via the shared pool, after COMMIT, since `client`'s transaction is the only connection that
    // could see this batch's rows before commit. One unscoped recompute feeds every cache (see
    // refreshDerivedCaches). Never lets a cache-refresh failure fail an otherwise-successful import.
    try {
      await refreshDerivedCaches(batchId, 'import');
    } catch (cacheError) {
      console.error('Failed to refresh derived caches after import:', cacheError);
    }

    return {
      batchId,
      fileName,
      aggregatedAt: aggregatedAtDate.toISOString(),
      totalRows,
      successRows,
      warningRows,
      errorRows,
      status: batchStatus,
      validationReport,
      deniedRows: admission.deniedRowCount,
      deniedEpics,
      retypedSkippedRows,
      deniedDataOutcome: { ...deniedDataOutcome, maxDeletions: MAX_EPIC_DELETIONS_PER_IMPORT },
      provenExemptEpicKeys,
    };
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Import processing failed:', error);
    throw error;
  } finally {
    client.release();
  }
}

export async function deleteImportBatch(batchId: number): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // cascade delete handles related rows and issues automatically
    await client.query('DELETE FROM import_batches WHERE id = $1', [batchId]);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Failed to delete import batch:', error);
    throw error;
  } finally {
    client.release();
  }
}

export async function getImportHistory(): Promise<ImportBatch[]> {
  const denseStart = await getDenseZoneStart(pool);
  const res = await pool.query(`
    SELECT id, file_name as "fileName", import_type as "importType", 
           imported_by as "importedBy", imported_at as "importedAt", 
           aggregated_at as "aggregatedAt", total_rows as "totalRows", 
           success_rows as "successRows", warning_rows as "warningRows", 
           error_rows as "errorRows", status, metadata_json as "metadataJson",
           ($1::date IS NULL OR aggregated_at::date >= $1::date) AS "hasFullData"
    FROM import_batches
    ORDER BY imported_at DESC;
  `, [denseStart]);
  return res.rows.map(({ metadataJson, ...batch }) => ({ ...batch, deniedRows: deniedRowsOf(metadataJson) }));
}

function deniedRowsOf(metadataJson: string | null): number {
  if (!metadataJson) return 0;
  try {
    const value = (JSON.parse(metadataJson) as { deniedRows?: unknown }).deniedRows;
    return typeof value === 'number' ? value : 0;
  } catch {
    return 0;
  }
}

