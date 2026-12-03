import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parsePyJiraApi } from '@/lib/adapters/py-jira-api-adapter';

describe('PyJiraApiAdapter — crawl tool V16 / V16.1 columns (2026-11-04)', () => {
  const header = 'hierarchy_level,project_key,epic_key,epic_name,Epic_Real_Start_Date,story_key,story_issue_type,story_summary,story_subtasks,Story_Real_Start_Date,subtask_key,subtask_issue_type,subtask_summary,subtask_Assignees_Role,subtask_Resolved';

  it('reads each field on its own row type, whatever the header case', () => {
    const csv = [
      header,
      'EPIC,BPMCN,BPMCN-1,Epic một,2026-09-01,,,,,,,,,,',
      'STORY,BPMCN,BPMCN-1,,,BPMCN-2,Story,Story một,BPMCN-3,2026-09-05,,,,,',
      'SUBTASK,BPMCN,BPMCN-1,,,BPMCN-2,,,,,BPMCN-3,Sub-task,Việc một,"DEV,QA",2026-09-20',
    ].join('\n');
    const [epic, story, subtask] = parsePyJiraApi(csv).issues;
    assert.equal(epic.epicRealStartDate, '2026-09-01');
    assert.equal(story.storyRealStartDate, '2026-09-05');
    assert.equal(subtask.subtaskAssigneesRole, 'DEV,QA');
    assert.equal(subtask.subtaskResolved, '2026-09-20');
    // Not carried onto the other row types.
    assert.equal(story.epicRealStartDate, undefined);
    assert.equal(epic.storyRealStartDate, undefined);
  });

  it('treats an empty cell, "NULL" (any case) or a missing column as no value', () => {
    const csv = [
      header,
      'EPIC,BPMCN,BPMCN-1,Epic một,NULL,,,,,,,,,,',
      'STORY,BPMCN,BPMCN-1,,,BPMCN-2,Story,Story một,,null,,,,,',
      'SUBTASK,BPMCN,BPMCN-1,,,BPMCN-2,,,,,BPMCN-3,Sub-task,Việc một,,',
    ].join('\n');
    const [epic, story, subtask] = parsePyJiraApi(csv).issues;
    assert.equal(epic.epicRealStartDate, undefined);
    assert.equal(story.storyRealStartDate, undefined);
    assert.equal(subtask.subtaskAssigneesRole, undefined);
    assert.equal(subtask.subtaskResolved, undefined);
    const old = parsePyJiraApi('hierarchy_level,project_key,epic_key,epic_name\nEPIC,BPMCN,BPMCN-1,Epic cũ').issues[0];
    assert.equal(old.epicRealStartDate, undefined);
  });

  it('epic_extra_day (REQ-20261130-06): đọc "Epic_Extra_Day" trên EPIC rows; empty/NULL/thiếu cột → undefined', () => {
    const csv = [
      'hierarchy_level,project_key,epic_key,epic_name,Epic_Extra_Day',
      'EPIC,BPMCN,BPMCN-1,Epic một,5',
      'EPIC,BPMCN,BPMCN-2,Epic hai,NULL',
      'EPIC,BPMCN,BPMCN-3,Epic ba,',
      'EPIC,BPMCN,BPMCN-4,Epic bốn',
    ].join('\n');
    const [a, b, c, d] = parsePyJiraApi(csv).issues;
    assert.equal(a.epicExtraDay, '5');
    assert.equal(b.epicExtraDay, undefined);
    assert.equal(c.epicExtraDay, undefined);
    assert.equal(d.epicExtraDay, undefined);
  });
});

describe('PyJiraApiAdapter — new CSV fields (previous_status & khau_* causes)', () => {
  it('correctly parses epic_previous_status and 9 epic_khau_* fields when present', () => {
    const csvHeader = 'hierarchy_level,project_key,epic_key,epic_name,epic_status,epic_previous_status,epic_request_type,epic_request_level,epic_requesting_unit,epic_assignee,epic_idea_approval_date,epic_start_date,epic_due_date,epic_r4g_date,epic_created,epic_updated,epic_Components,epic_khau_ba,epic_khau_co,epic_khau_dev,epic_khau_pm_sm,epic_khau_po,epic_khau_pentest,epic_khau_sa,epic_khau_sit_uat,epic_note_ly_do_khac,epic_stories';
    const csvRow = 'EPIC,BPMCN,BPMCN-46069,Cải tiến mục đích,Pending,In Progress,Cải tiến,,Khối Công nghệ thông tin,Nguyễn Đức Anh,,2026-06-01,,,2026-05-29,2026-08-24,,Chậm chốt YC,Khâu CO trễ,Lỗi DEV,PM nghỉ,PO chậm,Pentest trễ,SA chưa chốt,SIT UAT thiếu testcase,Lý do khác nghi ngờ,BPMCN-45936';

    const result = parsePyJiraApi(`${csvHeader}\n${csvRow}`);
    assert.equal(result.issues.length, 1);

    const epic = result.issues[0];
    assert.equal(epic.issueKey, 'BPMCN-46069');
    assert.equal(epic.status, 'Pending');
    assert.equal(epic.previousStatus, 'In Progress');
    assert.equal(epic.khauBa, 'Chậm chốt YC');
    assert.equal(epic.khauCo, 'Khâu CO trễ');
    assert.equal(epic.khauDev, 'Lỗi DEV');
    assert.equal(epic.khauPmSm, 'PM nghỉ');
    assert.equal(epic.khauPo, 'PO chậm');
    assert.equal(epic.khauPentest, 'Pentest trễ');
    assert.equal(epic.khauSa, 'SA chưa chốt');
    assert.equal(epic.khauSitUat, 'SIT UAT thiếu testcase');
    assert.equal(epic.noteLyDoKhac, 'Lý do khác nghi ngờ');
  });

  it('leaves optional fields undefined when empty in CSV row', () => {
    const csvHeader = 'hierarchy_level,project_key,epic_key,epic_name,epic_status,epic_previous_status,epic_request_type,epic_request_level,epic_requesting_unit,epic_assignee,epic_idea_approval_date,epic_start_date,epic_due_date,epic_r4g_date,epic_created,epic_updated,epic_Components,epic_khau_ba,epic_khau_co,epic_khau_dev,epic_khau_pm_sm,epic_khau_po,epic_khau_pentest,epic_khau_sa,epic_khau_sit_uat,epic_note_ly_do_khac,epic_stories';
    const csvRow = 'EPIC,BPMCN,BPMCN-40088,Xây dựng SXKD,Cancelled,,Phát triển mới,,Khối KHCN,,,,,,2026-02-03,2026-03-03,,,,,,,,,,,,,,,,,,,,,,,,,';

    const result = parsePyJiraApi(`${csvHeader}\n${csvRow}`);
    assert.equal(result.issues.length, 1);

    const epic = result.issues[0];
    assert.equal(epic.issueKey, 'BPMCN-40088');
    assert.equal(epic.previousStatus, undefined);
    assert.equal(epic.khauBa, undefined);
    assert.equal(epic.khauDev, undefined);
    assert.equal(epic.noteLyDoKhac, undefined);
  });
});

describe('PyJiraApiAdapter — main_fail_dept ("Phòng chịu trách nhiệm chính", 2026-10-14)', () => {
  const header = 'hierarchy_level,project_key,epic_key,epic_name,epic_status,epic_r4g_date,main_fail_dept';

  it('reads main_fail_dept on an epic row (column without the epic_ prefix)', () => {
    const epic = parsePyJiraApi(`${header}\nepic,WM,WM-1,Epic A,Released,2026-08-24,Phòng PTUD`).issues[0];
    assert.equal(epic.mainFailDept, 'Phòng PTUD');
  });

  it('keeps "None" as sent (the rule treats it as empty) and leaves a blank cell undefined', () => {
    const [withNone, blank] = parsePyJiraApi(`${header}\nepic,WM,WM-2,Epic B,Released,2026-08-24,None\nepic,WM,WM-3,Epic C,Released,2026-08-24,`).issues;
    assert.equal(withNone.mainFailDept, 'None');
    assert.equal(blank.mainFailDept, undefined);
  });
});

describe('PyJiraApiAdapter — TTM-applied / except-TTM-plan (2026-10-26)', () => {
  it('reads the crawl headers as spelled, case-insensitive, on an epic row', () => {
    const header = 'hierarchy_level,project_key,epic_key,epic_name,epic_status,TTM-applied,except-TTM-plan';
    const epic = parsePyJiraApi(`${header}\nepic,WM,WM-1,Epic A,Released,Yes,Kế hoạch ngoại lệ Q4`).issues[0];
    assert.equal(epic.ttmApplied, 'Yes');
    assert.equal(epic.exceptTtmPlan, 'Kế hoạch ngoại lệ Q4');
  });

  it('accepts the snake_case and epic_-prefixed spellings; a blank cell is undefined', () => {
    const header = 'hierarchy_level,project_key,epic_key,epic_name,epic_status,epic_ttm_applied,except_ttm_plan';
    const [filled, blank] = parsePyJiraApi(`${header}\nepic,WM,WM-2,Epic B,Released,No,Plan B\nepic,WM,WM-3,Epic C,Released,,`).issues;
    assert.equal(filled.ttmApplied, 'No');
    assert.equal(filled.exceptTtmPlan, 'Plan B');
    assert.equal(blank.ttmApplied, undefined);
    assert.equal(blank.exceptTtmPlan, undefined);
  });

  it('a file without the columns still imports (both fields undefined)', () => {
    const epic = parsePyJiraApi('hierarchy_level,project_key,epic_key,epic_name,epic_status\nepic,WM,WM-4,Epic D,Released').issues[0];
    assert.equal(epic.ttmApplied, undefined);
    assert.equal(epic.exceptTtmPlan, undefined);
  });
});


describe('PyJiraApiAdapter — Change_ID / Change_ID_AMT / epic_pentest_status (2026-11-09)', () => {
  it('reads the three EPIC columns; empty / NULL / missing = no value', () => {
    const header = 'hierarchy_level,project_key,epic_key,epic_name,Change_ID,Change_ID_AMT,epic_pentest_status';
    const [epic, blank] = parsePyJiraApi([
      header,
      'EPIC,BPMCN,BPMCN-1,Epic một,CHG-001,AMT-77,Done',
      'EPIC,BPMCN,BPMCN-2,Epic hai,,NULL,',
    ].join('\n')).issues;
    assert.equal(epic.changeId, 'CHG-001');
    assert.equal(epic.changeIdAmt, 'AMT-77');
    assert.equal(epic.pentestStatus, 'Done');
    assert.equal(blank.changeId, undefined);
    assert.equal(blank.changeIdAmt, undefined);
    assert.equal(blank.pentestStatus, undefined);
    const old = parsePyJiraApi('hierarchy_level,project_key,epic_key,epic_name\nEPIC,BPMCN,BPMCN-1,Epic cũ').issues[0];
    assert.equal(old.changeIdAmt, undefined);
  });
});

describe('PyJiraApiAdapter — hierarchy_level CTNB / YCPT (re-typed Epic, REQ-20261202-10)', () => {
  const header = 'hierarchy_level,project_key,epic_key,epic_name,epic_status,epic_r4g_date,epic_idea_approval_date,epic_start_date,epic_due_date';

  it('parses a CTNB row like an Epic but marks newEpicType="CTNB"', () => {
    const [epic] = parsePyJiraApi(`${header}\nCTNB,WM,WM-1,Epic đổi CTNB,Released,2026-08-24,2026-01-01,2026-02-01,2026-08-01`).issues;
    assert.equal(epic.issueKey, 'WM-1');
    assert.equal(epic.issueType, 'Epic'); // stays Epic so the hierarchy keeps it level 1
    assert.equal(epic.newEpicType, 'CTNB');
    assert.equal(epic.r4gDate, '2026-08-24');
    assert.equal(epic.status, 'Released');
  });

  it('parses a YCPT row like an Epic but marks newEpicType="YCPT"', () => {
    const [epic] = parsePyJiraApi(`${header}\nycpt,WM,WM-2,Epic đổi YCPT,In Progress,,2026-01-02,2026-02-02,2026-08-02`).issues;
    assert.equal(epic.issueKey, 'WM-2');
    assert.equal(epic.issueType, 'Epic');
    assert.equal(epic.newEpicType, 'YCPT');
    assert.equal(epic.ideaApprovedDate, '2026-01-02');
  });

  it('a normal epic row has no newEpicType', () => {
    const [epic] = parsePyJiraApi(`${header}\nEPIC,WM,WM-3,Epic thường,Released,2026-08-24,,,`).issues;
    assert.equal(epic.issueType, 'Epic');
    assert.equal(epic.newEpicType, undefined);
  });

  it('mixed levels: story and subtask rows are untouched by the re-type logic', () => {
    const [epic, story, subtask] = parsePyJiraApi([
      'hierarchy_level,project_key,epic_key,epic_name,epic_status,story_key,story_issue_type,story_summary,subtask_key,subtask_issue_type,subtask_summary',
      'CTNB,WM,WM-9,Epic đổi CTNB,Released,,,,,,,',
      'STORY,WM,WM-9,,,WM-10,Story,Story một,,,',
      'SUBTASK,WM,WM-9,,,WM-10,,,,WM-11,Sub-task,Việc',
    ].join('\n')).issues;
    assert.equal(epic.newEpicType, 'CTNB');
    assert.equal(story.newEpicType, undefined);
    assert.equal(subtask.newEpicType, undefined);
  });
});
