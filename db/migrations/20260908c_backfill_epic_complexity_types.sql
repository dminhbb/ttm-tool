-- One-time data backfill: reclassify already-imported Epics' issues.epic_complexity_type from the
-- old SIMPLE/COMPLEX scheme to the new 4-way CT-Lv12/CT-Lv34/SP-Lv12/SP-Lv34 scheme (see
-- 20260908b_widen_epic_complexity_types.sql). Only NEW imports go through computeEpicComplexity
-- (import-service.ts) — issues rows already on disk before that change keeps their stale SIMPLE/
-- COMPLEX value forever unless corrected here.
--
-- The raw request-type text isn't its own issues column, but survives per issue per batch in
-- import_rows.normalized_data_json ->> 'epicType' (the raw import row, written once at import time
-- and never touched again — see import-service.ts's raw-row insert and epic-alert-service.ts's own
-- use of this same join for a different purpose). issues and import_rows both cascade-delete from
-- the same import_batches row, so any issues row that still exists still has its raw sibling too —
-- no re-import needed. issues.requirement_level is already raw text, reused as-is.
--
-- Mirrors computeEpicComplexity's exact rule and its CT-Lv12 default for anything unmatched/missing.
-- Only touches rows still on the retired scheme (or NULL) — safe to run again with no effect on
-- rows already reclassified.
--
-- SỬA LẠI 2026-11-30 (REQ-20261130-01): bản trước dùng `lower()` SQL — không hạ được chữ hoa có dấu ở
-- locale C/POSIX. Nay thay bằng `regexp_replace` bỏ dấu + lower ASCII, đúng trên mọi locale.
-- (Lưu ý: migration 20261205/20261206 — đã sửa tương tự — tính lại toàn bộ sau này, nên lỗi scheme cũ ở
-- đây sẽ được overwrite đúng.)
WITH raw_base AS (
  SELECT
    i2.issue_key,
    i2.source_import_batch_id,
    COALESCE(ir.normalized_data_json::jsonb ->> 'epicType', '') AS epic_type,
    COALESCE(i2.requirement_level, '') AS req_level
  FROM issues i2
  LEFT JOIN import_rows ir
    ON ir.import_batch_id = i2.source_import_batch_id
    AND ir.normalized_data_json::jsonb ->> 'issueKey' = i2.issue_key
  WHERE UPPER(i2.issue_type) IN ('EPIC', 'CTNB')
),
raw AS (
  SELECT issue_key, source_import_batch_id,
    lower(btrim(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(
      epic_type,
      '[áàảãạăắằẳẵặâấầẩẫậÁÀẢÃẠĂẮẰẲẴẶÂẤẦẨẪẬ]', 'a', 'g'),
      '[éèẻẽẹêếềểễệÉÈẺẼẸÊẾỀỂỄỆ]', 'e', 'g'),
      '[íìỉĩịÍÌỈĨỊ]', 'i', 'g'),
      '[óòỏõọôốồổỗộơờớởỡợÓÒỎÕỌÔỐỒỔỖỘƠỜỚỞỠỢ]', 'o', 'g'),
      '[úùủũụưừứửữựÚÙỦŨỤƯỪỨỬỮỰ]', 'u', 'g'),
      '[ýỳỷỹỵÝỲỶỸỴ]', 'y', 'g'),
      '[đĐ]', 'd', 'g')
    )) AS request_type,
    lower(btrim(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(
      req_level,
      '[áàảãạăắằẳẵặâấầẩẫậÁÀẢÃẠĂẮẰẲẴẶÂẤẦẨẪẬ]', 'a', 'g'),
      '[éèẻẽẹêếềểễệÉÈẺẼẸÊẾỀỂỄỆ]', 'e', 'g'),
      '[íìỉĩịÍÌỈĨỊ]', 'i', 'g'),
      '[óòỏõọôốồổỗộơờớởỡợÓÒỎÕỌÔỐỒỔỖỘƠỜỚỞỠỢ]', 'o', 'g'),
      '[úùủũụưừứửữựÚÙỦŨỤƯỪỨỬỮỰ]', 'u', 'g'),
      '[ýỳỷỹỵÝỲỶỸỴ]', 'y', 'g'),
      '[đĐ]', 'd', 'g')
    )) AS request_level
  FROM raw_base
)
UPDATE issues i
SET epic_complexity_type = CASE
  WHEN raw.request_type IN ('san pham/dich vu/quy trinh moi', 'san pham') AND raw.request_level IN ('3', '4') THEN 'SP-Lv34'
  WHEN raw.request_type IN ('san pham/dich vu/quy trinh moi', 'san pham') AND raw.request_level IN ('1', '2') THEN 'SP-Lv12'
  WHEN raw.request_type IN ('cai tien', 'tinh nang moi') AND raw.request_level IN ('3', '4') THEN 'CT-Lv34'
  ELSE 'CT-Lv12'
END,
updated_at = CURRENT_TIMESTAMP
FROM raw
WHERE raw.issue_key = i.issue_key
  AND raw.source_import_batch_id = i.source_import_batch_id
  AND UPPER(i.issue_type) IN ('EPIC', 'CTNB')
  AND (i.epic_complexity_type IN ('SIMPLE', 'COMPLEX') OR i.epic_complexity_type IS NULL);
