-- "Epic extra day(s)" — issues.epic_extra_day (crawl tool, owner REQ-20261130-06). Số ngày làm việc
-- được cộng thêm vào NGÀY KẾT THÚC THỰC TẾ (r4g_date / e2e end) rồi mới so với Target cũ, trong đánh
-- giá pass/fail của TTM-CNTT (QLDA) và TTM-E2E — dùng để nới thời hạn cho Epic chậm trễ ngoài tầm kiểm
-- soát. NULL / 0 = không nới thời hạn (hành vi như cũ). Không dời Target hiển thị.
ALTER TABLE issues ADD COLUMN IF NOT EXISTS epic_extra_day INTEGER;
