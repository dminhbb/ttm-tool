# Import dữ liệu — `Quản trị nguồn dữ liệu`

Cập nhật lần cuối: 2026-12-03. Khi sửa file/bảng/contract liệt kê dưới đây, sửa luôn card này trong cùng commit.

## Mục đích

Nạp file CSV crawl từ Jira vào `issues`, chặn Epic ngoài phạm vi ("Từ chối import") và giữ các cache. BRD:
`brd/07-data-source-and-csv-import.md`, `brd/14-issue-hierarchy-and-workflows.md`. Card này mới ghi phần xét nhận Epic
và Epic đổi type; phần còn lại bổ sung khi có yêu cầu sửa.

## Điểm vào

| Loại | Đường dẫn |
|---|---|
| Màn hình | `src/components/data-source/` (`ImportIssuesTab.tsx`, `DeniedImportTab.tsx`) |
| API | `POST /api/data-source/import`, `POST /api/data-source/import/auto`, `/api/data-source/denied-import` |

## Luồng dữ liệu

```text
CSV → adapters/py-jira-api-adapter → import-admission-rules (xét nhận) → import-service (ghi issues, black list,
xoá Story/Subtask của Epic đổi type) → denied-import-service (ghi danh sách Từ chối) → cache
```

## Sửa gì ở đâu

| Muốn sửa | File chính |
|---|---|
| Epic nào được vào CSDL, dòng nào bị bỏ | `src/lib/import-admission-rules.ts` (thuần) |
| Ghi danh sách Từ chối import, quét lại, miễn rule B | `src/lib/denied-import-service.ts` |
| Epic đổi type → black list | `src/lib/import-black-list.ts`, `import-black-list-plan.ts` |
| Xoá Epic / Story, Subtask của Epic đổi type | `src/lib/epic-deletion-service.ts` |

## Bảng DB

- Đọc / ghi: `issues`, `import_batches`, `denied_import_epics`, `import_admission_settings`, `black_listed_epics`, `audit_logs`.

## Contract

- Kết quả import: `deniedEpics[].origin` = `LIST` | `RULE` | `RETYPED_NEW`; `deniedRows`; `retypedSkippedRows`
  (cũng lưu trong `import_batches.metadata_json`).
- `hierarchy_level` = `ctnb` / `ycpt`: dòng cấp 1 của Epic đã đổi type → `issues.new_epic_type`.

## Test

`import-admission-rules.test.ts`, `import-retyped-epic-admission.test.ts`, `retyped-epic-cleanup.test.ts`,
`import-new-epic-type-blacklist.test.ts`. SQL (chép tiếp `new_epic_type`, tìm Epic đang đánh dấu) chưa có test tự động.

## Phụ thuộc chéo

Quản trị Epic (cột `KEY -> CTNB`, Quick filter "Epic đã chuyển type"), Epic ngoại lệ, mọi cache TTM.

## Bẫy đã biết

- Epic đổi type, key đã có (chủ sản phẩm, 03/12/2026): luôn nhận dòng CTNB/YCPT, bỏ qua loại issue + rule A + B; chỉ đọc
  dòng đó; không nhận và xoá hết Story/Subtask. Key chưa có: từ chối, **không** ghi danh sách. Đã trong danh sách: vẫn từ chối.
- Ghi key vào `denied_import_epics` là chặn vĩnh viễn, kể cả khi Jira đổi key về lại Epic: chỉ ghi khi chủ đích như vậy.
- File hằng ngày chỉ có issue thay đổi: luật theo trạng thái của Epic phải đọc cả CSDL, không chỉ dòng trong file.
- `carryForwardNewEpicTypeAndPeriod` chỉ được điền cột đang NULL; ghi đè sẽ làm mất dấu đổi type của batch hiện tại.
