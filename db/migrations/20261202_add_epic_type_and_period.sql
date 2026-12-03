-- Req #1 (REQ-20261202-10): issue type gốc khi một Epic bị crawl đổi thành CTNB/YCPT trên Jira nhưng
-- epic-key giữ nguyên. Cột này chỉ ĐÁNH DẤU — không thay đổi issues.issue_type (vẫn là EPIC) để mọi
-- phân loại cấp 1 / hierarchy / scoring hiện hành không bị xáo. Giá trị: 'CTNB' | 'YCPT' | NULL.
-- NULL = Epic thuộc type bình thường. Đi cùng black_listed_epics (source=IMPORT) khi Epic bị đổi type,
-- để Epic vẫn được cập nhật dữ liệu khi import nhưng bị loại khỏi TTM.
ALTER TABLE issues ADD COLUMN IF NOT EXISTS new_epic_type VARCHAR(20);

-- Req #2 (REQ-20261202-11): kỳ đánh giá TTM (vd 'Ky2-26', 'Ky1-27'). Do admin seed trực tiếp trên DB
-- vào cuối kỳ; import chỉ giữ giá trị hiện có, không tự tính/gán. NULL = chưa xếp kỳ.
ALTER TABLE issues ADD COLUMN IF NOT EXISTS ky_danh_gia VARCHAR(20);
