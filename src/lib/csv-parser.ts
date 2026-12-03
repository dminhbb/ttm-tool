import { EXCEPT_TTM_PLAN_HEADERS, TTM_APPLIED_HEADERS } from './import-ttm-applied-columns';

export interface RawJiraIssue {
  summary: string;
  issueKey: string;
  issueId: string;
  parentId: string;
  issueType: string;
  status: string;
  projectKey: string;
  projectName: string;
  components: string;
  assignee: string;
  epicLink: string;
  epicName: string;
  epicStatus: string;
  epicType: string;
  requirementLevel: string;
  /** "Đơn vị yêu cầu" — epic_requesting_unit, epic rows only (Py Jira API adapter). */
  requestingUnit?: string;
  startDate: string;
  r4gDate: string;
  ideaApprovedDate: string;
  dueDate: string;
  rowNumber: number;
  // Source system timestamps — populated by adapters that provide creation/update info
  jiraCreatedAt?: string; // epic_created in Py Jira API format
  jiraUpdatedAt?: string; // epic_updated in Py Jira API format
  // Py Jira API adapter only, epic rows, optional columns read by the "Từ chối import" rules
  // (import-admission-rules.ts): Jira's own level-1 issue type (epic_issue_type — the row's
  // issueType stays 'Epic' so the hierarchy keeps it level 1) and the date the Epic moved to its
  // current status (epic_status_changed_at).
  sourceIssueType?: string;
  statusChangedAt?: string;
  // Py Jira API adapter only — verbatim key lists from the source row, not derived.
  epicStories?: string[]; // epic_stories, on epic rows: this epic's story keys
  storySubtasks?: string[]; // story_subtasks, on story rows: this story's subtask keys
  // Status & TTM Fail cause fields (Py Jira API adapter & CSV import)
  previousStatus?: string; // epic_previous_status
  khauBa?: string;         // epic_khau_ba
  khauCo?: string;         // epic_khau_co
  khauDev?: string;        // epic_khau_dev
  khauPmSm?: string;       // epic_khau_pm_sm
  khauPo?: string;         // epic_khau_po
  khauPentest?: string;    // epic_khau_pentest
  khauSa?: string;         // epic_khau_sa
  khauSitUat?: string;     // epic_khau_sit_uat
  noteLyDoKhac?: string;   // epic_note_ly_do_khac
  mainFailDept?: string;   // main_fail_dept — "Phòng chịu trách nhiệm chính" (2026-10-14)
  ttmApplied?: string;     // "TTM-applied" (2026-10-26)
  exceptTtmPlan?: string;  // "except-TTM-plan" (2026-10-26)
  // Crawl tool V16 / V16.1 (Py Jira API adapter only, 2026-11-04) — kept verbatim; '' / 'NULL' mean empty.
  subtaskAssigneesRole?: string; // subtask_Assignees_Role — SUBTASK rows, Jira "Assignee's Role" (values joined by ',')
  subtaskResolved?: string;      // subtask_Resolved — SUBTASK rows, Jira "Resolved" (YYYY-MM-DD)
  storyRealStartDate?: string;   // Story_Real_Start_Date — STORY rows, computed by the crawl tool (YYYY-MM-DD)
  epicRealStartDate?: string;    // Epic_Real_Start_Date — EPIC rows, computed by the crawl tool (YYYY-MM-DD)
  // Crawl tool, EPIC rows (2026-11-09) — kept verbatim; '' / 'NULL' mean empty.
  changeId?: string;       // Change_ID — Jira "Change ID" (rule "Thiếu Change ID")
  changeIdAmt?: string;    // Change_ID_AMT — Change ID in the AMT tool (rule "Thiếu Change ID")
  pentestStatus?: string;  // epic_pentest_status — "Done" = phase PENTEST done
  // "Epic extra day(s)" (2026-12-01, REQ-20261130-06): số ngày làm việc cộng thêm vào ngày kết thúc
  // thực tế (r4g_date / e2e end) khi đánh giá pass/fail TTM-CNTT & TTM-E2E. Chỉ có trên EPIC rows.
  epicExtraDay?: string;   // Epic_Extra_Day — số nguyên không âm; ''/'NULL' = không nới thời hạn
  // Req #1 (REQ-20261202-10): row hierarchy_level = 'CTNB'/'YCPT' — một Epic bị đổi type trên Jira
  // nhưng epic-key giữ nguyên. issues.issue_type vẫn 'Epic' (vẫn là dòng cấp 1 về phân cấp); đây là
  // dấu hiệu để import cập nhật dữ liệu + thêm vào black_listed_epics (source=IMPORT) khi epic_key đã
  // tồn tại trong hệ thống, hoặc bị rule Từ chối import loại khi epic_key chưa từng tồn tại.
  newEpicType?: 'CTNB' | 'YCPT';
}

/** A cell the crawl tool writes as '' or 'NULL' for "no value" → undefined; anything else trimmed. */
export function crawlCellValue(value: string | undefined): string | undefined {
  const text = value?.trim() ?? '';
  return text === '' || text.toUpperCase() === 'NULL' ? undefined : text;
}

export function parseCSV(csvText: string): string[][] {
  const result: string[][] = [];
  let row: string[] = [];
  let inQuotes = false;
  let currentVal = '';
  
  let i = 0;
  while (i < csvText.length) {
    const char = csvText[i];
    const nextChar = csvText[i + 1];
    
    if (inQuotes) {
      if (char === '"') {
        if (nextChar === '"') {
          currentVal += '"';
          i += 2;
          continue;
        } else {
          inQuotes = false;
          i++;
          continue;
        }
      }
      currentVal += char;
      i++;
    } else {
      if (char === '"') {
        inQuotes = true;
        i++;
      } else if (char === ',') {
        row.push(currentVal);
        currentVal = '';
        i++;
      } else if (char === '\n' || char === '\r') {
        row.push(currentVal);
        result.push(row);
        row = [];
        currentVal = '';
        i++;
        if (char === '\r' && nextChar === '\n') {
          i++;
        }
      } else {
        currentVal += char;
        i++;
      }
    }
  }
  
  if (row.length > 0 || currentVal !== '') {
    row.push(currentVal);
    result.push(row);
  }
  
  return result.filter(r => r.length > 1 || (r.length === 1 && r[0].trim() !== ''));
}

export function mapCSVToRawIssues(rows: string[][]): { issues: RawJiraIssue[]; headers: string[] } {
  if (rows.length === 0) {
    return { issues: [], headers: [] };
  }
  
  const headers = rows[0].map(h => h.trim());
  const issues: RawJiraIssue[] = [];
  
  // Helper to find index by exact or fuzzy match
  const getIndex = (possibleNames: string[]): number => {
    return headers.findIndex(h => 
      possibleNames.some(name => h.toLowerCase() === name.toLowerCase())
    );
  };
  
  const idxSummary = getIndex(['Summary', 'Summary (Tóm tắt)']);
  const idxIssueKey = getIndex(['Issue key', 'Key', 'Issue Key']);
  const idxIssueId = getIndex(['Issue id', 'Issue ID', 'Id']);
  const idxParentId = getIndex(['Parent id', 'Parent ID', 'Parent']);
  const idxIssueType = getIndex(['Issue Type', 'Issue type', 'Type']);
  const idxStatus = getIndex(['Status', 'Trạng thái']);
  const idxProjectKey = getIndex(['Project key', 'Project Key']);
  const idxProjectName = getIndex(['Project name', 'Project Name']);
  const idxComponents = getIndex(['Component/s', 'Components', 'Component']);
  const idxAssignee = getIndex(['Assignee', 'Người xử lý']);
  const idxDueDate = getIndex(['Due Date', 'Due date', 'Hạn hoàn thành']);
  
  // Custom fields
  const idxEpicLink = getIndex(['Custom field (Epic Link)', 'Epic Link', 'Epic-Link']);
  const idxEpicName = getIndex(['Custom field (Epic Name)', 'Epic Name', 'Epic-Name']);
  const idxEpicStatus = getIndex(['Custom field (Epic Status)', 'Epic Status']);
  const idxEpicType = getIndex(['Custom field (Epic Type)', 'Epic Type']);
  const idxRequirementLevel = getIndex(['Custom field (Requirement Level)', 'Requirement Level', 'Mức độ yêu cầu']);
  const idxStartDate = getIndex(['Custom field (Start date)', 'Custom field (Start Date)', 'Start date', 'Start Date']);
  const idxR4gDate = getIndex(['Custom field (R4G Date)', 'R4G Date']);
  const idxIdeaApprovedDate = getIndex(['Custom field (Ngày duyệt ý tưởng)', 'Ngày duyệt ý tưởng', 'Idea Approved Date']);
  const idxRequestingUnit = getIndex(['Custom field (Đơn vị yêu cầu)', 'Đơn vị yêu cầu']);
  const idxPreviousStatus = getIndex(['epic_previous_status', 'Previous Status']);
  const idxKhauBa = getIndex(['epic_khau_ba', 'Khâu BA']);
  const idxKhauCo = getIndex(['epic_khau_co', 'Khâu CO']);
  const idxKhauDev = getIndex(['epic_khau_dev', 'Khâu DEV']);
  const idxKhauPmSm = getIndex(['epic_khau_pm_sm', 'Khâu PM/SM', 'Khâu PM SM']);
  const idxKhauPo = getIndex(['epic_khau_po', 'Khâu PO']);
  const idxKhauPentest = getIndex(['epic_khau_pentest', 'Khâu Pentest']);
  const idxKhauSa = getIndex(['epic_khau_sa', 'Khâu SA']);
  const idxKhauSitUat = getIndex(['epic_khau_sit_uat', 'Khâu SIT/UAT', 'Khâu SIT UAT']);
  const idxNoteLyDoKhac = getIndex(['epic_note_ly_do_khac', 'Note lý do khác']);
  const idxMainFailDept = getIndex(['main_fail_dept', 'epic_main_fail_dept', 'Phòng chịu trách nhiệm chính']);
  const idxTtmApplied = getIndex([...TTM_APPLIED_HEADERS]);
  const idxExceptTtmPlan = getIndex([...EXCEPT_TTM_PLAN_HEADERS]);
  // "Epic extra day(s)" (2026-12-01, REQ-20261130-06) — crawl tool, EPIC rows only.
  const idxEpicExtraDay = getIndex(['Epic_Extra_Day', 'Epic extra day', 'Epic Extra Day', 'epic_extra_day']);
  
  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    // If row size is too short, pad with empty strings
    const getValue = (idx: number): string => {
      if (idx < 0 || idx >= row.length) return '';
      return row[idx].trim();
    };
    
    issues.push({
      summary: getValue(idxSummary),
      issueKey: getValue(idxIssueKey),
      issueId: getValue(idxIssueId),
      parentId: getValue(idxParentId),
      issueType: getValue(idxIssueType),
      status: getValue(idxStatus),
      projectKey: getValue(idxProjectKey),
      projectName: getValue(idxProjectName),
      components: getValue(idxComponents),
      assignee: getValue(idxAssignee),
      epicLink: getValue(idxEpicLink),
      epicName: getValue(idxEpicName),
      epicStatus: getValue(idxEpicStatus),
      epicType: getValue(idxEpicType),
      requirementLevel: getValue(idxRequirementLevel),
      requestingUnit: getValue(idxRequestingUnit),
      startDate: getValue(idxStartDate),
      r4gDate: getValue(idxR4gDate),
      ideaApprovedDate: getValue(idxIdeaApprovedDate),
      dueDate: getValue(idxDueDate),
      rowNumber: r + 1, // 1-indexed row number in the CSV file
      jiraCreatedAt: '',
      jiraUpdatedAt: '',
      previousStatus: getValue(idxPreviousStatus) || undefined,
      khauBa: getValue(idxKhauBa) || undefined,
      khauCo: getValue(idxKhauCo) || undefined,
      khauDev: getValue(idxKhauDev) || undefined,
      khauPmSm: getValue(idxKhauPmSm) || undefined,
      khauPo: getValue(idxKhauPo) || undefined,
      khauPentest: getValue(idxKhauPentest) || undefined,
      khauSa: getValue(idxKhauSa) || undefined,
      khauSitUat: getValue(idxKhauSitUat) || undefined,
      noteLyDoKhac: getValue(idxNoteLyDoKhac) || undefined,
      mainFailDept: getValue(idxMainFailDept) || undefined,
      ttmApplied: getValue(idxTtmApplied) || undefined,
      exceptTtmPlan: getValue(idxExceptTtmPlan) || undefined,
      epicExtraDay: getValue(idxEpicExtraDay) || undefined,
    });
  }
  
  return { issues, headers };
}
