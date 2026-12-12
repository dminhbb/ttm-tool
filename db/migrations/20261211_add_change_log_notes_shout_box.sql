-- Release notes of build 261211.1144 (REQ-20261211-01, Shout box). Written as a migration so both databases
-- get the same row via db:migrate (on the company PC DB_CONNECTION=local points at the shared UAT database —
-- AGENTS.md § "Change log"). Idempotent-by-date: inserts nothing if 2026-12-11 already has rows for this build.
INSERT INTO change_log (version, change_date, detail)
SELECT v.version, v.change_date::date, v.detail
FROM (VALUES
  ('261211.1144', '2026-12-11', 'REQ-20261211-01: Shout box — kênh chat chung của mọi user đăng nhập: float button icon Messenger màu xanh đặt trên nút "Tìm nhanh Epic", bấm mở popup chat cạnh nút với khung hiển thị tin + ô nhập + nút Send, nền ngoài frosted blur nhẹ; chống spam tin ≤ 100 ký tự, cách nhau ≥ 10 giây, tối đa 3 tin/phút; mọi user xem + nhắn; SUPERADMIN/ADMIN xoá tin xấu; tin được giữ 30 ngày')
) AS v(version, change_date, detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log c WHERE c.change_date = DATE '2026-12-11' AND c.version = '261211.1144');
