/**
 * One-off export: tất cả Epic có trạng thái Cancelled → file Excel (.xlsx), cùng bộ cột như nút
 * "Xuất Dữ Liệu" của màn hình Quản trị Epic (`EXPORT_HEADERS` + `exportRowFields`).
 *
 * Đây là pull dữ liệu 1 lần (không sửa code app). Lấy dữ liệu từ bảng cache `epic_alert_row_cache`
 * (nơi chứa đầy đủ `row_data` — tất cả verdict/budget/phase của Scoring Service), nối thêm hai fact
 * `request_type` và `epic_real_start_date` từ `issues` (bản mới nhất tại thời điểm cache `computed_at`),
 * đúng như `queryAllCachedRows` trong `src/app/api/epic-alerts-15/export/route.ts`.
 *
 * Chạy:
 *   node --import ./scripts/script-register.mjs scripts/export-cancelled-epics.ts
 *   # file xuất ra: scripts/output/cancelled-epics-<timestamp>.xlsx
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import envPkg from '@next/env';
import pool from '@/lib/db';
import { EXPORT_HEADERS, exportRowFields, sortExportRows, type EpicAlertRowExport } from '@/lib/epic-row-export';
import { buildXlsxWorkbook } from '@/lib/table-export-client';

const { loadEnvConfig } = envPkg as typeof envPkg & { loadEnvConfig: (dir: string) => void };
loadEnvConfig(process.cwd());

/** Giá trị build stamp dùng cho tên file — đọc version.json (format "yymmdd.hhmm"). */
function readBuildStamp(): string {
  try {
    const { build } = JSON.parse(readFileSync(join(process.cwd(), 'version.json'), 'utf8')) as { build?: string };
    return (build ?? '').replace(/\./g, '').replace(/[^0-9a-zA-Z]/g, '');
  } catch {
    return '';
  }
}

/** Build thời điểm xuất dữ liệu (giờ VN, đúng format như API export). */
function exportedAtStamp(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
}

async function main() {
  // 1) Nguồn dữ liệu quyết định là bảng `issues` — status Cancelled của BẢN MỚI NHẤT mỗi Epic là chính xác.
  //    LEFT JOIN cache `epic_alert_row_cache` để lấy `row_data` (đầy đủ verdict/budget/phase từ Scoring Service).
  //    Cache có thể hơi cũ (1 số Epic đã Cancelled trên issues nhưng cache vẫn ghi trạng thái cũ) → luôn lấy
  //    `issues.current_status` làm cột Status, không dùng giá trị trong cache.
  const result = await pool.query<{
    rowData: unknown;
    status: string;
    projectKey: string;
    projectName: string;
    epicRealStartDate: string | null;
    requestType: string | null;
  }>(
    `
    WITH latest AS (
      SELECT DISTINCT ON (issue_key)
        issue_key, current_status, project_key, request_type, epic_real_start_date::text AS "epicRealStartDate",
        NULLIF(request_type, '') AS "requestType"
      FROM issues
      WHERE UPPER(issue_type) IN ('EPIC','CTNB')
      ORDER BY issue_key, aggregated_at DESC
    )
    SELECT c.row_data AS "rowData",
           l.current_status AS status,
           l.project_key AS "projectKey",
           c.row_data->>'projectName' AS "projectName",
           l."epicRealStartDate",
           l."requestType"
    FROM latest l
    LEFT JOIN epic_alert_row_cache c ON c.epic_key = l.issue_key
    WHERE l.current_status ILIKE '%cancel%'
    `,
  );

  const baseUrl = ''; // không cần hyperlink tới Jira trong file này (chỉ key dạng text)
  // 2) Map mỗi row sang ExportRowCells (giống page.tsx handleExport), rồi sort theo quy tắc export.
  //    Ép `currentStatus` = status từ issues (Cancelled) để 528 Epic đều hiển thị đúng, không lệ thuộc cache cũ.
  const cells = sortExportRows(
    result.rows.map((row) => {
      const data = (row.rowData ?? {}) as EpicAlertRowExport;
      return {
        ...data,
        currentStatus: row.status,
        epicKey: data.epicKey ?? ((row as unknown as { issueKey?: string }).issueKey ?? ''),
        projectKey: row.projectKey,
        projectName: row.projectName ?? row.projectKey,
        epicRealStartDate: row.epicRealStartDate,
        requestType: row.requestType,
      };
    }),
  ).map((row) => exportRowFields(row, baseUrl));

  // 3) Dựng workbook XLSX (exceljs) với đúng EXPORT_HEADERS, ghi buffer ra file.
  const exportedAt = exportedAtStamp();
  const projectNames = [...new Set(cells.map((cell) => cell.duAn))].filter(Boolean);
  const title = `${projectNames.length > 0 ? projectNames.join(', ') : 'Toàn bộ dự án'} — Dữ liệu ngày ${exportedAt}`;
  const workbook = await buildXlsxWorkbook({
    title,
    sheetName: 'Epic',
    columns: EXPORT_HEADERS,
    rows: cells.map((cell) => EXPORT_HEADERS.map((header) => cell[header.key])),
    links: cells.map((cell) => EXPORT_HEADERS.map((header) => (header.key === 'epicKey' ? cell.epicKeyLink : undefined))),
    fileBase: 'cancelled-epics',
  });
  const buffer = await workbook.xlsx.writeBuffer();

  const outDir = join(dirname(fileURLToPath(import.meta.url)), 'output');
  mkdirSync(outDir, { recursive: true });
  const stamp = readBuildStamp() || exportedAt.replace(/-/g, '');
  const outPath = join(outDir, `cancelled-epics-${stamp}.xlsx`);
  writeFileSync(outPath, Buffer.from(buffer));

  console.log(`Xuất ${cells.length} Epic Cancelled -> ${outPath}`);
  console.log(`Các cột: ${EXPORT_HEADERS.map((h) => h.label).join(' | ')}`);

  await pool.end();
}

main().catch((error) => {
  console.error('Lỗi khi xuất:', error);
  process.exit(1);
});
