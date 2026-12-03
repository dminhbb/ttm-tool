-- "Change log" / Release Notes (REQ-20261203-09, /change-log). One row per change item:
--   version       build stamp from version.json (yymmdd.hhmm) of the release that shipped it
--   change_date   the date the change was made (DATE only — the page groups rows by this)
--   detail        one change item ("mỗi đầu mục thay đổi là 1 bullet")
-- The /change-log page reads rows and groups them by change_date (one table row per date,
-- each detail becoming a bullet). Writing is done by AI agents / the owner via SQL INSERT or a
-- migration (see AGENTS.md § "Change log"), never through a public form.
CREATE TABLE IF NOT EXISTS change_log (
  id          SERIAL PRIMARY KEY,
  version     TEXT NOT NULL,
  change_date DATE NOT NULL,
  detail      TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_change_log_date ON change_log (change_date DESC, id DESC);
