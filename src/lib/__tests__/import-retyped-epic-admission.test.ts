/**
 * Epic đổi type CTNB/YCPT khi import (REQ-20261203-13, chủ sản phẩm 03/12/2026):
 *   - key đã có trong hệ thống: luôn nhận dòng CTNB/YCPT (bỏ qua loại issue, A, B), chỉ lấy dòng đó,
 *     bỏ mọi Story/Subtask của Epic;
 *   - key chưa có: từ chối nhưng KHÔNG ghi vào danh sách "Từ chối import";
 *   - Epic đã nằm trong danh sách: vẫn từ chối.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { PoolClient } from 'pg';
import type { RawJiraIssue } from '../csv-parser';
import { recordDeniedEpicsOfImport } from '../denied-import-service';
import { planImportAdmission, type AdmissionListEntry, type ImportAdmissionSettings } from '../import-admission-rules';

const SETTINGS: ImportAdmissionSettings = { createdBefore: '2026-02-01', releasedDueBefore: '2026-07-01' };
const row = (overrides: Partial<RawJiraIssue>): RawJiraIssue => ({
  assignee: '', components: '', dueDate: '', epicLink: '', epicName: '', epicStatus: '', epicType: '', ideaApprovedDate: '',
  issueId: '', issueKey: '', issueType: 'Epic', parentId: '', projectKey: '', projectName: '', r4gDate: '', requirementLevel: '',
  rowNumber: 0, startDate: '', status: 'In Progress', summary: '', jiraCreatedAt: '2026-03-01', ...overrides,
});
const isoDate = (raw: string) => (/^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : null);
const plan = (rows: RawJiraIssue[], options: { existing?: string[]; list?: [string, AdmissionListEntry][]; marked?: string[] } = {}) =>
  planImportAdmission(rows, new Map(options.list ?? []), SETTINGS, isoDate, new Map(), new Set(options.existing ?? []), new Set(options.marked ?? []));
const keys = (rows: readonly RawJiraIssue[]) => rows.map((r) => r.issueKey);

const ctnb = (overrides: Partial<RawJiraIssue> = {}) => row({ issueKey: 'WM-1', newEpicType: 'CTNB', ...overrides });
const story = (epicLink = 'WM-1', issueKey = 'WM-2') => row({ epicLink, issueKey, issueType: 'Story' });
const subtask = (epicLink = 'WM-1', parentId = 'WM-2', issueKey = 'WM-3') => row({ epicLink, issueKey, issueType: 'Sub-task', parentId });

describe('key đã có trong hệ thống', () => {
  for (const [name, overrides] of [
    ['Released với Due trước B', { status: 'Released', dueDate: '2026-06-12' }],
    ['Created trước A', { jiraCreatedAt: '2026-01-15' }],
    ['cột epic_issue_type = CTNB', { sourceIssueType: 'CTNB' }],
  ] as const) {
    it(`luôn nhận dòng CTNB/YCPT: ${name}`, () => {
      const result = plan([ctnb(overrides)], { existing: ['WM-1'] });
      assert.deepEqual(keys(result.admitted), ['WM-1']);
      assert.deepEqual(result.deniedEpics, []);
      assert.deepEqual(result.provenExemptEpics, []);
    });
  }

  it('bỏ Story và Subtask của Epic đó, kể cả Subtask chỉ trỏ qua Story', () => {
    const rows = [ctnb(), story(), subtask(), subtask('', 'WM-2', 'WM-4'), story('AB-1', 'AB-2')];
    const result = plan(rows, { existing: ['WM-1'] });
    assert.deepEqual(keys(result.admitted), ['WM-1', 'AB-2']);
    assert.equal(result.retypedSkippedRowCount, 3);
    assert.equal(result.deniedRowCount, 0);
  });

  it('chỉ lấy dòng CTNB/YCPT khi file còn có dòng epic cùng key (không phụ thuộc thứ tự)', () => {
    const plain = row({ issueKey: 'WM-1', status: 'Released', dueDate: '2026-05-01' });
    for (const rows of [[plain, ctnb()], [ctnb(), plain]]) {
      const result = plan(rows, { existing: ['WM-1'] });
      assert.deepEqual(result.admitted.map((r) => r.newEpicType), ['CTNB']);
      assert.deepEqual(result.deniedEpics, []);
    }
  });

  it('Epic đã bị đánh dấu trong CSDL: Story/Subtask ở lần import sau vẫn bị bỏ', () => {
    const result = plan([story(), subtask(), story('AB-1', 'AB-2')], { marked: ['WM-1'] });
    assert.deepEqual(keys(result.admitted), ['AB-2']);
    assert.equal(result.retypedSkippedRowCount, 2);
  });

  it('Jira đổi về lại Epic (file có dòng epic thường): Story được nhận lại', () => {
    const result = plan([row({ issueKey: 'WM-1' }), story()], { existing: ['WM-1'], marked: ['WM-1'] });
    assert.deepEqual(keys(result.admitted), ['WM-1', 'WM-2']);
    assert.equal(result.retypedSkippedRowCount, 0);
  });

  it('Epic đã nằm trong danh sách Từ chối import thì vẫn từ chối', () => {
    const result = plan([ctnb(), story()], { existing: ['WM-1'], list: [['WM-1', { allowImport: false }]] });
    assert.deepEqual(result.admitted, []);
    assert.deepEqual(result.deniedEpics.map((epic) => [epic.epicKey, epic.origin]), [['WM-1', 'LIST']]);
  });
});

describe('key chưa có trong hệ thống', () => {
  it('từ chối cả nhánh với origin RETYPED_NEW, kể cả khi còn vi phạm A/B', () => {
    const result = plan([ctnb({ status: 'Released', dueDate: '2026-06-12' }), story(), subtask()]);
    assert.deepEqual(result.admitted, []);
    assert.equal(result.deniedRowCount, 3);
    assert.deepEqual(result.deniedEpics.map((epic) => [epic.epicKey, epic.origin, epic.violations.map((v) => v.code)]), [['WM-1', 'RETYPED_NEW', ['NOT_EPIC_TYPE']]]);
  });

  it('không ghi vào danh sách Từ chối import và không xoá dữ liệu', async () => {
    const { deniedEpics } = plan([ctnb()]);
    const statements: string[] = [];
    const client = { query: async (sql: string) => { statements.push(sql); return { rowCount: 0, rows: [] }; } } as unknown as PoolClient;
    const outcome = await recordDeniedEpicsOfImport(client, deniedEpics, isoDate, true);
    assert.deepEqual(statements, []);
    assert.deepEqual(outcome, { deletedEpicKeys: [], keptDataEpicKeys: [], keptReason: null });
  });
});
