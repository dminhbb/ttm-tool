-- Release notes of build 261209.1730 (REQ-20261209-01, Góc Pet Noel). Written as a migration instead of a direct
-- INSERT because on the company PC DB_CONNECTION=local points at the shared UAT database (AGENTS.md § "Change log").
-- Idempotent-by-date: inserts nothing if 2026-12-09 already has rows for this build.
INSERT INTO change_log (version, change_date, detail)
SELECT v.version, v.change_date::date, v.detail
FROM (VALUES
  ('261209.1730', '2026-12-09', 'REQ-20261209-01: Góc Pet Noel: vào TTM 3 ngày làm việc liên tiếp từ 10/12 được quay quà, ra khăn quàng cổ (47%), mũ Noel (50%) hoặc xe tuần lộc (3%); chọn bé chưa có món đó để gắn, hết hạn sau 25/12'),
  ('261209.1730', '2026-12-09', 'REQ-20261209-01: Góc Pet Noel: ghép đôi pet của hai người (cả hai đồng ý, không ghép tứ hành xung), hai bé nắm tay đi dạo, bé có xe tuần lộc cho bạn đời đi ké'),
  ('261209.1730', '2026-12-09', 'REQ-20261209-01: Góc Pet Noel: ghép đôi đủ 30 ngày sinh pet con ngủ đông cho một trong hai người còn chỗ, cả hai đủ 5 pet thì không sinh'),
  ('261209.1730', '2026-12-09', 'REQ-20261209-01: Góc Pet: Sở thú giao diện Giáng Sinh có tuyết rơi, cây thông, dây đèn')
) AS v(version, change_date, detail)
WHERE NOT EXISTS (SELECT 1 FROM change_log c WHERE c.change_date = DATE '2026-12-09' AND c.version = '261209.1730');
