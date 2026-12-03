/**
 * Py Jira API Adapter
 *
 * Parses flat CSV files produced by a Python script that calls the Jira REST API.
 *
 * File format rules:
 * - One issue per row (flat structure, no multi-line values assumed)
 * - All date fields use yyyy-mm-dd (ISO date) format
 * - Column `hierarchy_level` identifies the issue level: "epic" | "story" | "subtask",
 *   plus "ctnb" | "ycpt" — a level-1 row whose Epic was re-typed on Jira (epic-key unchanged);
 *   they parse like an `epic` row but carry `newEpicType` so the import can update + black-list
 *   the Epic (REQ-20261202-10). Subtasks may have many issue types: BA, Sub-task, Design, KSTĐ,
 *   DEV, Sub Test Execution…
 *
 * Column schema by level (only relevant columns are populated per row;
 * columns for other levels are present but empty):
 *
 * Epic   : epic_key, epic_name, epic_request_type, epic_assignee, epic_requesting_unit
 *             ("Đơn vị yêu cầu"), epic_idea_approval_date,
 *           epic_start_date, epic_due_date, epic_r4g_date,
 *           epic_created, epic_updated, epic_components,
 *           epic_stories (comma/semicolon-separated story keys, stored verbatim — not the
 *             source of truth for the epic/story link, which is still epic_key on story rows),
 *           epic_request_level (maps to issues.requirement_level — older files may still name
 *             this column epic_requirement_level, accepted as a fallback for backward compat),
 *           main_fail_dept ("Phòng chịu trách nhiệm chính" of a Fail TTM — no epic_ prefix),
 *           TTM-applied and except-TTM-plan (2026-10-26, no epic_ prefix; ttm_applied / except_ttm_plan and
 *             epic_-prefixed spellings accepted),
 *           optional epic_issue_type / epic_status_changed_at (read only by the "Từ chối import"
 *             rules — see import-admission-rules.ts),
 *           Change_ID, Change_ID_AMT, epic_pentest_status (2026-11-09 — rule "Thiếu Change ID" and the PENTEST
 *             phase: epic_pentest_status = Done ⇒ PENTEST done; the crawl no longer sends Pentest subtasks / Tasks)
 *
 * Story  : story_key, story_issue_type, story_summary, story_status, story_assignee,
 *           story_components, story_subtasks (comma/semicolon-separated subtask keys, stored
 *             verbatim — same caveat as epic_stories)
 *          + epic_key  (the epic this story belongs to)
 *
 * Subtask: subtask_key, subtask_issue_type, subtask_summary, subtask_status, subtask_assignee,
 *           subtask_start_date, subtask_due_date
 *           + story_key (the parent story)
 *           + epic_key  (the grandparent epic)
 */

import { crawlCellValue, parseCSV, type RawJiraIssue } from '../csv-parser';
import { EXCEPT_TTM_PLAN_HEADERS, TTM_APPLIED_HEADERS } from '../import-ttm-applied-columns';

export interface PyJiraApiParseResult {
  issues: RawJiraIssue[];
  headers: string[];
}

/** Splits a "KEY-1, KEY-2; KEY-3" style cell into a clean list of issue keys. */
function splitKeyList(raw: string): string[] {
  return raw.split(/[,;]/).map((key) => key.trim()).filter(Boolean);
}

/** Normalise hierarchy_level values from the file to a canonical string. `ctnb` / `ycpt` are a
 * level-1 row whose Epic got re-typed on Jira (epic-key unchanged) — they parse like an `epic` row
 * but carry `newEpicType` (REQ-20261202-10). */
function normaliseHierarchy(raw: string): 'epic' | 'story' | 'subtask' | 'ctnb' | 'ycpt' | 'unknown' {
  const val = raw.trim().toLowerCase();
  if (val === 'epic') return 'epic';
  if (val === 'ctnb') return 'ctnb';
  if (val === 'ycpt') return 'ycpt';
  if (val === 'story') return 'story';
  if (val === 'subtask' || val === 'sub-task') return 'subtask';
  return 'unknown';
}

/**
 * Builds a level-1 (Epic) RawJiraIssue from a Py Jira API row — shared by the `epic`, `ctnb` and
 * `ycpt` hierarchy levels. `newEpicType` is set only for a re-typed row ('CTNB'/'YCPT'); a normal
 * `epic` row leaves it undefined. `issueType` stays 'Epic' either way so the hierarchy keeps the
 * row level 1 (REQ-20261202-10).
 */
function buildLevel1Issue(
  get: (colIdx: number) => string,
  COL: Record<string, number>,
  rowNumber: number,
  extractProjectKey: (primaryKey: string, fallbackKey?: string) => string,
  newEpicType?: 'CTNB' | 'YCPT',
): RawJiraIssue {
  const epicRequestType = get(COL.epic_request_type);
  const key = get(COL.epic_key);
  const projectKey = get(COL.project_key) || extractProjectKey(key);
  return {
    issueKey: key,
    issueId: '',                               // Not provided in this format
    summary: get(COL.epic_name),
    issueType: 'Epic',
    status: get(COL.epic_status) || 'N/A', // Use epic_status if present; default to 'N/A' when absent
    projectKey,
    projectName: '',
    components: get(COL.epic_components),
    assignee: get(COL.epic_assignee),
    epicLink: '',
    epicName: get(COL.epic_name),
    epicStatus: '',
    epicType: epicRequestType,
    requirementLevel: get(COL.epic_requirement_level),
    requestingUnit: get(COL.epic_requesting_unit),
    ideaApprovedDate: get(COL.epic_idea_approval_date),
    startDate: get(COL.epic_start_date),
    dueDate: get(COL.epic_due_date),
    r4gDate: get(COL.epic_r4g_date),
    parentId: '',
    rowNumber,
    jiraCreatedAt: get(COL.epic_created),
    jiraUpdatedAt: get(COL.epic_updated),
    epicStories: splitKeyList(get(COL.epic_stories)),
    previousStatus: get(COL.epic_previous_status) || undefined,
    khauBa: get(COL.epic_khau_ba) || undefined,
    khauCo: get(COL.epic_khau_co) || undefined,
    khauDev: get(COL.epic_khau_dev) || undefined,
    khauPmSm: get(COL.epic_khau_pm_sm) || undefined,
    khauPo: get(COL.epic_khau_po) || undefined,
    khauPentest: get(COL.epic_khau_pentest) || undefined,
    khauSa: get(COL.epic_khau_sa) || undefined,
    khauSitUat: get(COL.epic_khau_sit_uat) || undefined,
    noteLyDoKhac: get(COL.epic_note_ly_do_khac) || undefined,
    mainFailDept: get(COL.main_fail_dept) || undefined,
    ttmApplied: get(COL.ttm_applied) || undefined,
    exceptTtmPlan: get(COL.except_ttm_plan) || undefined,
    sourceIssueType: get(COL.epic_issue_type) || undefined,
    statusChangedAt: get(COL.epic_status_changed_at) || undefined,
    epicRealStartDate: crawlCellValue(get(COL.epic_real_start_date)),
    changeId: crawlCellValue(get(COL.change_id)),
    changeIdAmt: crawlCellValue(get(COL.change_id_amt)),
    pentestStatus: crawlCellValue(get(COL.epic_pentest_status)),
    epicExtraDay: crawlCellValue(get(COL.epic_extra_day)),
    newEpicType,
  };
}

/**
 * Parse a raw CSV text string in Py Jira API format.
 * Returns a normalised list of RawJiraIssue objects ready for validation.
 */
export function parsePyJiraApi(csvText: string): PyJiraApiParseResult {
  const rows = parseCSV(csvText);

  if (rows.length === 0) {
    return { issues: [], headers: [] };
  }

  const rawHeaders = rows[0].map((h) => h.trim());
  const headers = rawHeaders;

  // Helper: get column index by exact name (case-insensitive)
  const idx = (name: string): number =>
    rawHeaders.findIndex((h) => h.toLowerCase() === name.toLowerCase());

  // Helper: index of the first header present among several spellings of the same column
  const firstIdx = (...names: string[]): number => {
    for (const name of names) {
      const found = idx(name);
      if (found >= 0) return found;
    }
    return -1;
  };

  // Helper: extract project key from issue key (e.g., "SMEDS-101" -> "SMEDS")
  const extractProjectKey = (primaryKey: string, fallbackKey?: string): string => {
    if (primaryKey && primaryKey.includes('-')) {
      return primaryKey.split('-')[0].trim();
    }
    if (fallbackKey && fallbackKey.includes('-')) {
      return fallbackKey.split('-')[0].trim();
    }
    return '';
  };

  // Pre-compute column indices once (avoids repeated linear search)
  const COL = {
    hierarchy_level: idx('hierarchy_level'),
    project_key: idx('project_key') >= 0 ? idx('project_key') : idx('projectKey'),

    // Epic columns
    epic_key: idx('epic_key'),
    epic_name: idx('epic_name'),
    epic_status: idx('epic_status'),         // Optional — not always present in Py Jira API export
    epic_request_type: idx('epic_request_type'),
    epic_assignee: idx('epic_assignee'),
    epic_idea_approval_date: idx('epic_idea_approval_date'),
    epic_start_date: idx('epic_start_date'),
    epic_due_date: idx('epic_due_date'),
    epic_r4g_date: idx('epic_r4g_date'),
    epic_created: idx('epic_created'),
    epic_updated: idx('epic_updated'),
    epic_components: idx('epic_components'),
    epic_stories: idx('epic_stories'),
    epic_requesting_unit: idx('epic_requesting_unit'),
    epic_previous_status: idx('epic_previous_status'),
    epic_khau_ba: idx('epic_khau_ba'),
    epic_khau_co: idx('epic_khau_co'),
    epic_khau_dev: idx('epic_khau_dev'),
    epic_khau_pm_sm: idx('epic_khau_pm_sm'),
    epic_khau_po: idx('epic_khau_po'),
    epic_khau_pentest: idx('epic_khau_pentest'),
    epic_khau_sa: idx('epic_khau_sa'),
    epic_khau_sit_uat: idx('epic_khau_sit_uat'),
    epic_note_ly_do_khac: idx('epic_note_ly_do_khac'),
    // "Phòng chịu trách nhiệm chính" (2026-10-14) — the crawl names it main_fail_dept, without the epic_ prefix.
    main_fail_dept: idx('main_fail_dept') >= 0 ? idx('main_fail_dept') : idx('epic_main_fail_dept'),
    // "TTM-applied" / "except-TTM-plan" (2026-10-26) — the crawl's own header spelling first, then the snake_case ones.
    ttm_applied: firstIdx(...TTM_APPLIED_HEADERS),
    except_ttm_plan: firstIdx(...EXCEPT_TTM_PLAN_HEADERS),
    // Optional, read only by the "Từ chối import" rules (import-admission-rules.ts): Jira's own
    // level-1 issue type and the date the Epic moved to its current status.
    epic_issue_type: idx('epic_issue_type'),
    epic_status_changed_at: idx('epic_status_changed_at'),
    // epic_request_level is the current column name; epic_requirement_level is kept as a fallback
    // for files exported before the rename, so older files keep importing this field correctly.
    epic_requirement_level: idx('epic_request_level') >= 0 ? idx('epic_request_level') : idx('epic_requirement_level'),
    // Crawl tool V16.1 (2026-11-04): computed by the tool, EPIC rows only.
    epic_real_start_date: idx('Epic_Real_Start_Date'),
    // 2026-11-09: EPIC rows only.
    change_id: idx('Change_ID'),
    change_id_amt: idx('Change_ID_AMT'),
    epic_pentest_status: idx('epic_pentest_status'),
    // "Epic extra day(s)" (2026-12-01, REQ-20261130-06): EPIC rows only.
    epic_extra_day: idx('Epic_Extra_Day'),

    // Story columns
    story_key: idx('story_key'),
    story_issue_type: idx('story_issue_type'),
    story_summary: idx('story_summary'),
    story_status: idx('story_status'),
    story_assignee: idx('story_assignee'),
    story_components: idx('story_components'),
    story_subtasks: idx('story_subtasks'),
    // Crawl tool V16 (2026-11-04): computed by the tool, STORY rows only.
    story_real_start_date: idx('Story_Real_Start_Date'),

    // Subtask columns
    subtask_key: idx('subtask_key'),
    subtask_issue_type: idx('subtask_issue_type'),
    subtask_summary: idx('subtask_summary'),
    subtask_status: idx('subtask_status'),
    subtask_assignee: idx('subtask_assignee'),
    subtask_start_date: idx('subtask_start_date'),
    subtask_due_date: idx('subtask_due_date'),
    // Crawl tool V16 (2026-11-04): Jira "Assignee's Role" and "Resolved" of the subtask (end of the file).
    subtask_assignees_role: idx('subtask_Assignees_Role'),
    subtask_resolved: idx('subtask_Resolved'),
  };

  const issues: RawJiraIssue[] = [];

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];

    const get = (colIdx: number): string => {
      if (colIdx < 0 || colIdx >= row.length) return '';
      return row[colIdx].trim();
    };

    const level = normaliseHierarchy(get(COL.hierarchy_level));

    // Skip rows with unknown / empty hierarchy level
    if (level === 'unknown') continue;

    // The epic_key column is present on every row (epic, story, subtask)
    const epicKey = get(COL.epic_key);

    let issue: RawJiraIssue;

    if (level === 'epic' || level === 'ctnb' || level === 'ycpt') {
      issue = buildLevel1Issue(
        get, COL, r + 1, extractProjectKey,
        // A `ctnb`/`ycpt` hierarchy_level is an Epic re-typed on Jira: it keeps issue_type 'Epic'
        // (so the hierarchy still sees it as level 1) and records the conversion for the importer.
        level === 'ctnb' ? 'CTNB' : level === 'ycpt' ? 'YCPT' : undefined,
      );
    } else if (level === 'story') {
      const key = get(COL.story_key);
      const projectKey = get(COL.project_key) || extractProjectKey(key, epicKey);
      issue = {
        issueKey: key,
        issueId: '',
        summary: get(COL.story_summary),
        issueType: get(COL.story_issue_type) || 'Story',
        status: get(COL.story_status),
        projectKey,
        projectName: '',
        components: get(COL.story_components),
        assignee: get(COL.story_assignee),
        epicLink: epicKey,      // epic_key on the same row is the story's parent epic
        epicName: '',
        epicStatus: '',
        epicType: '',
        requirementLevel: '',
        ideaApprovedDate: '',
        startDate: '',
        dueDate: '',
        r4gDate: '',
        parentId: '',
        rowNumber: r + 1,
        jiraCreatedAt: '',
        jiraUpdatedAt: '',
        storySubtasks: splitKeyList(get(COL.story_subtasks)),
        storyRealStartDate: crawlCellValue(get(COL.story_real_start_date)),
      };
    } else {
      // subtask
      const key = get(COL.subtask_key);
      const storyKey = get(COL.story_key);
      const projectKey = get(COL.project_key) || extractProjectKey(key, storyKey || epicKey);
      issue = {
        issueKey: key,
        issueId: '',
        summary: get(COL.subtask_summary),
        issueType: get(COL.subtask_issue_type) || 'Sub-task',
        status: get(COL.subtask_status),
        projectKey,
        projectName: '',
        components: '',
        assignee: get(COL.subtask_assignee),
        epicLink: epicKey,      // epic_key on the same row
        epicName: '',
        epicStatus: '',
        epicType: '',
        requirementLevel: '',
        ideaApprovedDate: '',
        startDate: get(COL.subtask_start_date),
        dueDate: get(COL.subtask_due_date),
        r4gDate: '',
        parentId: storyKey,     // story_key on the same row is the subtask's direct parent
        rowNumber: r + 1,
        jiraCreatedAt: '',
        jiraUpdatedAt: '',
        subtaskAssigneesRole: crawlCellValue(get(COL.subtask_assignees_role)),
        subtaskResolved: crawlCellValue(get(COL.subtask_resolved)),
      };
    }

    issues.push(issue);
  }

  return { issues, headers };
}
