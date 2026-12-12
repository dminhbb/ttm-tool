<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# BẮT BUỘC — đọc QUY_TRINH_PHAT_TRIEN.md trước khi làm bất kỳ thay đổi nào

Mọi thay đổi code/schema/config trên repo này phải đi theo **9 bước bắt buộc** trong
[`QUY_TRINH_PHAT_TRIEN.md`](QUY_TRINH_PHAT_TRIEN.md) (Rà soát → Phân tích → **Traceability** →
Contract → Code → Unit test → Test thông luồng → Run local → Push GitLab), đúng thứ tự. Các mục
khác trong AGENTS.md này quy định *cách làm từng phần*; QUY_TRINH quy định *thứ tự*.

- **Traceability** của mỗi yêu cầu được lưu tại **`docs/traceability/TRACEABILITY.md`** (ma trận nối
  `REQ-yyyymmdd-nn` với BRD/spec, contract, code, test, commit). Bước 3 tạo dòng, các bước sau điền
  dần — xem hướng dẫn và checklist trong QUY_TRINH.
- Checklist trước khi báo "xong" nằm ở cuối QUY_TRINH; traceability là bằng chứng bắt buộc.
- Nếu một bước không áp dụng, ghi rõ `N/A – lý do` trong traceability (không bỏ trống).

# Two environments — GitHub (personal → Vercel) and internal GitLab (company)

The same code is developed in two places: the personal PC (`ttm-tool` → GitHub `dminhbb/ttm-tool` → Vercel production)
and the company PC (`ttm-tool-mb` → internal GitLab → company build), kept in step by a FreeFileSync **mirror** between
the two folders. The GitHub repository may be public, so it must never carry the company's internals:

- **Company-only files** live only in `ttm-tool-mb` / internal GitLab, are listed in `.gitignore` and excluded from the
  FreeFileSync mirror in both directions (so the company copy is neither overwritten nor deleted): `.gitlab-ci.yml`
  (internal registry / OpenShift / UAT addresses — edit it only in `ttm-tool-mb`) and `/_package/` (release-package
  manifest). Do not re-create or commit them on the GitHub side.
  Also company-only (owner 2026-12-12, after `cicd/.env.uat` with the UAT database host/user/password and the OCP/Jenkins
  files were found on the PUBLIC GitHub repo): **`/cicd/`** (Jenkinsfile, Dockerfile, `.env.uat`, Helm values),
  **`/openshift/`** (manifests + README) and **`/scripts/output/`** (one-off exports of real Epic data). They are in
  `.gitignore` and in `.git/info/exclude` of the personal clone (the latter survives a mirror that overwrites
  `.gitignore`); add `cicd/**`, `openshift/**`, `scripts/output/**` to the FreeFileSync exclusion filter too. Never
  `git add -f` them, never remove those ignore lines, and never commit a file holding a real host / password / token.
- **No real data in the repo:** no unmasked Jira export, database dump or Smart export (`*.sql` with users' password
  hashes), no Excel/CSV export of real Epics — use `scripts/mask-jira-csv.js` and keep only masked / synthetic samples
  (`scripts/export.masked.csv`, `public/brd/py_jira_api_sample.csv`). One-off export scripts write to `scripts/output/`
  (git-ignored).
- Secrets stay out of the tree on both sides (`.env*`, `tools/mcp-dev-proxy/.proxy-token`, `.npmrc`).

# Check version trước khi code — tránh xung đột / mất code

Mọi agent (Claude Code, Codex, Cursor, người làm tay…) **bắt buộc** kiểm tra local có đang lạc hậu so với
GitLab (nhánh `origin/uat` và nhánh đang làm việc) **trước khi bắt đầu code** — không chỉ mỗi lần merge. Làm
việc trên bản cũ khi remote đã có code mới là nguồn gốc của xung đột (conflict) và mất code khi push.

Thực hiện theo thứ tự:

1. **Fetch code mới nhất về** (không đổi working tree, chỉ cập nhật remote-tracking):
   ```bash
   git fetch origin uat
   git fetch origin uat-minhnd7   # hoặc nhánh đang làm việc (git branch --show-current)
   ```
2. **Kiểm tra local có lạc hậu không** — nhìn số commit mới trên remote chưa có ở local:
   ```bash
   git log --oneline HEAD..origin/uat
   git rev-list --left-right --count HEAD...origin/uat   # "trái phải": local / remote
   ```
   - Nếu `git log HEAD..origin/uat` trả về **có commit** → local **lạc hậu**, phải merge trước khi code.
   - Lệnh `rev-list` in ra dạng `a	b` (a = commit chỉ có ở local, b = commit chỉ có ở remote). Muốn xem
     nhánh hiện tại đã đầy đủ chưa: bên phải `b` > 0 nghĩa là remote có code chưa kéo về.

3. **Nếu local lạc hậu → cảnh báo + khuyến nghị merge trước khi code**, không được code tiếp trên bản cũ:
   ```bash
   git merge origin/uat --no-edit
   ```
   Hoặc merge nhánh cùng luồng phù hợp (`origin/uat-minhnd7`, …) nếu đang phát triển riêng. Sau merge,
   chạy lại `git rev-list --left-right --count HEAD...origin/uat` để xác nhận đã đồng bộ.

4. **Lưu ý về `version.json`**: build stamp (`"build": "yymmdd.hhmm"`) gần như **luôn khác nhau** giữa local
   và remote, vì *mỗi commit* đều cập nhật `version.json` theo AGENTS.md. Vì vậy **không dùng con số build
   stamp làm tiêu chí "lệch"**. Tiêu chí lạc hậu duy nhất là **git** (`git log HEAD..origin/uat` /
   `git rev-list`). `version.json` chỉ là mốc thời gian build, không phải tín hiệu đồng bộ.

# Multi-database — local + Supabase (Aiven retired)

This project runs against two Postgres targets in parallel: the developer's local instance and a
hosted Supabase instance (see `src/lib/db.ts`, `.env.example`, `scripts/migrate-db.js`). Whenever
you change the schema (new/altered table, column, constraint, index — i.e. anything you add under
`db/migrations/`), apply it to **both** before considering the change done:

```bash
npm run db:migrate:local
npm run db:migrate:supabase
```

**Aiven is no longer used** (the owner retired it on 2026-09-26; its host no longer resolves). Do
NOT run `npm run db:migrate:aiven` / `db:init:aiven`, don't treat a missing Aiven migration as
schema drift, and don't point `DB_CONNECTION` at `aiven`. The `aiven` profile code in `db.ts` and
the npm scripts are left in place only so nothing breaks — they are not part of the workflow.

After a schema change, also regenerate the install script and the schema docs from a database that has
every migration: `npm run db:export-schema -- --target=supabase` (`scripts/db-schema-export.js`) rewrites
`db/install/ttm-monitor-schema.sql` (empty-database DDL used to set up a new environment), `docs/database-erd.md`
and chapter 5 of the product guide; group/describe a new table in `scripts/db-schema-catalog.json`.

Never leave one database ahead of the other on schema. Application code (`src/lib/db.ts`) always
targets whichever profile `DB_CONNECTION` in `.env.local` selects (`local` / `supabase`; production
on Vercel uses `supabase`), so a schema drift between the two silently breaks whichever one isn't
currently selected. Hosted connection caps are low (the free tiers of Aiven and Supabase allow only a
handful of connections) — prefer
Supabase's "Transaction pooler" connection string (port 6543, see `.env.example`) over the direct
connection, for the same reason `db.ts` caps `max` low on the hosted profile.

# Version stamp

After finishing each user request that changes the app, regenerate `version.json` at the repo root
with a fresh build stamp: `"build": "yymmdd.hhmm"` — build date `yymmdd`, build time `hhmm` in 24h
format, separated by a dot (e.g. `260817.1748`), using the actual current date/time. This is
surfaced on the login screen footer (`src/components/layout/SystemStatusFooter.tsx`) via
`GET /api/system/status` (`src/lib/version.ts` reads the `build` field — keep the field name as
`build`, not `version`).

This rule applies regardless of which coding agent is doing the work — Claude Code, Codex, Cursor,
Antigravity, a human, whatever reads this file — since the whole point is a single, reliable
version trail across every environment (production/UAT) no matter who or what shipped the change.
As a backstop beyond just following this instruction, `.githooks/pre-commit` (activated via the
`prepare` npm script's `git config core.hooksPath .githooks` — run once per clone via `npm install`)
blocks any commit that changes app files without also staging an updated `version.json`. That hook
is the actual enforcement; this section is what tells you *why* and *how* to satisfy it before you
hit the block.

# Change log (Release Notes)

`change_log` is the table behind the **Release Notes** screen at `/change-log` (owner 2026-12-03,
viewable by ADMIN and above only). It complements `daily_change_log.md`: the Markdown file is for
you and the next session to catch up on; `change_log` is what product users see as the release
notes of each build. **Each row is ONE change item** — `version` (the build stamp from
`version.json` of the release that shipped it), `change_date` (DATE only), `detail` (a short
bullet). The `/change-log` page groups rows by `change_date` (one table row per day, each `detail`
becoming a bullet), so write one row per change item, not one multi-line row.

When you finish a dev session that ships a new version (you just stamped `version.json`), also
record the release notes into `change_log` — a concise summary of what changed / what's new:

- **If you can reach a database directly** (the app's `DB_CONNECTION` profile works), run SQL like
  `INSERT INTO change_log (version, change_date, detail) VALUES ('<build>', '<yyyy-mm-dd>', '<một mục thay đổi>');`
  — one INSERT per change item, using today's date and the new build stamp. Prefer applying it to
  **both** local and Supabase so the two don't drift.
- **If the database connection is failing / you cannot reach it** (e.g. the hosted DB is down, or
  you're offline) — **do not block**: write the INSERT statements into a **migration file**
  `db/migrations/YYYYMMDD_add_change_log_notes.sql` (+ a matching `.down.sql` that deletes the rows
  by date), so it can be applied later via the standard `npm run db:migrate:local` +
  `db:migrate:supabase`. Note it as pending in `docs/traceability/TRACEABILITY.md`. This is the
  same pattern used for every schema/data change — the migration runner applies both DBs in sync
  when connectivity returns.
- Don't double-write the same day's notes: if rows already exist for today's `change_date`, add new
  rows (one per item) rather than re-inserting everything; never edit/delete earlier days' rows
  (each date is immutable once shipped).
- Keep each `detail` short and start it with a REQ reference when one exists, mirroring the
  `daily_change_log.md` bullets (e.g. `REQ-20261203-09: ...`).

### Standard flow — update `daily_change_log.md` first, then seed `change_log` from it

The reliable way to keep `change_log` in sync is to derive it from `daily_change_log.md`, not to
write the two side by side. After each build, do this in order:

1. **Write the bullet(s)** into `daily_change_log.md` as usual (see the "Daily change log" section) —
   make each bullet start with a `**{short title}**` bold header (e.g. `**Chức năng Change log**
   (`REQ-…`): …`). That bold header becomes the release-note line.
2. **Read back `daily_change_log.md`** (plus `daily_change_log/archive/` if back-filling history) and
   **extract the new bullet titles** for the day: for every line starting `- **{content}**`, take the
   text between the first pair of `**` (strip trailing `.:，,。` whitespace). That is one `change_log`
   `detail`.
3. **Seed each extracted title as one row**: `INSERT INTO change_log (version, change_date, detail)
   VALUES ('<build>', '<yyyy-mm-dd>', '<title>')` — one row per bullet, `change_date` = today, `version`
   = the new build stamp. Only insert rows for days that don't already have rows (idempotent by date).
   If a day has multiple builds, group by `(change_date, version)` (two builds on the same day → two
   rows, one per build).
4. **If the DB connection is failing** (the app's `DB_CONNECTION` profile can't reach the DB) — **do
   not block**: write the same INSERT statements into a migration file
   `db/migrations/YYYYMMDD_add_change_log_notes.sql` (+ `.down.sql` deleting those rows by date), to be
   run later via `npm run db:migrate:local` + `db:migrate:supabase` when connectivity returns, and note
   it as **pending** in `docs/traceability/TRACEABILITY.md`. Never lose the notes just because the DB
   was unreachable.

This exact extraction (per `## YYYY-MM-DD` day, one bullet per `- **title**`) is what seeded the whole
history on 2026-12-03 (`20261203_seed_change_log_history.sql`), so the Release Notes page matches
`daily_change_log.md` bullet-for-bullet.

# Daily change log

This project is developed continuously across multiple machines/sessions (see `.env.local` per
machine and the "Multi-database" section above), so nobody can rely on scrollback or a single
machine's shell history to know what changed. `daily_change_log.md` at the repo root exists so the
next session — on any machine, by any agent — can catch up by reading one file instead of replaying
`git log`.

After finishing each user request that changes app code, schema, or config (not needed for
pure-review/read-only requests that changed nothing), append a short entry to
`daily_change_log.md`:

- Find today's date heading (`## yyyy-mm-dd`, using the actual current date). If it doesn't exist
  yet, create it as a new block at the very TOP of the file, right under the title/intro — newest
  date first.
- Add your summary as one or more new bullets under that heading. Never rewrite, merge away, or
  delete bullets already there from earlier requests the same day — entries accumulate; each run
  only adds to the pile.
- Keep each bullet short (what changed and, if not obvious, why) — this is a supplement to git
  history and the diff itself, not a replacement, so don't restate the whole diff. Reference
  `file/paths.ts` when it helps a future reader jump straight to the code.
- Write it in the same language the user used for the request (Vietnamese in this project, unless
  told otherwise).

### Archiving — `daily_change_log.md` chỉ giữ ~30 ngày

`daily_change_log.md` được giữ ở kích thước có thể đọc được bằng cách **chỉ lưu ~30 ngày gần
nhất** trong file chính; entry cũ hơn được chuyển sang `daily_change_log/archive/` (một file theo
tháng: `archive-YYYY-MM.md`) để không mất thông tin:

- Script: `node scripts/archive-daily-log.mjs` (mặc định giữ 30 ngày; `--days=90` tuỳ chỉnh;
  `--dry-run` chỉ báo sẽ làm gì). Chạy khi `daily_change_log.md` quá lớn hoặc khi muốn dọn định kỳ.
- Script giữ nguyên phần intro và mọi khối `## yyyy-mm-dd` có ngày **trong vòng 30 ngày tính từ
  entry mới nhất** (không phải từ đồng hồ hệ thống — để chạy trên clone cũ vẫn ổn định); khối cũ
  hơn gom vào file archive của tháng tương ứng. Không sửa tay file trong `archive/`.
- Khi đọc log để bắt kịp tình hình: entry < 30 ngày ở `daily_change_log.md`; muốn xem xa hơn thì
  đọc `daily_change_log/archive/archive-YYYY-MM.md`.

Like the version-stamp rule above, this applies no matter which coding agent is doing the work —
Claude Code, Codex, Cursor, Antigravity, a human, whatever reads this file — since the point is one
reliable running log that every environment and every agent can trust and add to.

# Epic Scoring Service — where Epic rules live

Every rule that judges an Epic (TTM-CNTT, TTM-E2E, Release, data quality, "Phạm vi", phases,
TTM-Index/QA-Index membership) belongs in `src/lib/scoring/` — see
`docs/superpowers/specs/2026-09-29-scoring-service-design.md`. Badges (Axis → Finding Group → Badge)
are declared once in `src/lib/scoring/catalog.ts`; the "Logic cảnh báo" popup renders from it.

- Add/change/remove a rule in `src/lib/scoring/rules/*` + `catalog.ts` (+ `registry.ts`), bump
  `SCORING_CODE_VERSION`, and run `npm test`.
- Rules are **Rule objects** (`ScoringRule`, `rules/rule-types.ts`) listed in `registry.ts`; a **Rule Group** (Epics by date range)
  selects which non-core rules judge its Epics — see `docs/superpowers/specs/2026-10-25-rule-groups-design.md`. A rule `id` is stored
  in the database and never changes; fix a rule in place by its id, or add a variant (new id, e.g. `ttm-cntt-2027`) when the new
  logic applies to one period of Epics only. Verdict variants of a slot must emit the slot's badges with the same meaning (§4.3).
- The core is pure: no `@/lib/db`, no system clock — "now" is always `ScoringContext.asOf` (lint-enforced).
- The Scoring Service is the ONLY engine (the legacy alert engine, the 'legacy'/'scoring' display switch, the
  parity comparison and `scoring_parity_runs` / `scoring_engine_settings` were removed 2026-10-24).
  `src/lib/epic-alert-rows-service.ts` lays out each Epic's row (names, dates, stripes — `epic-row-geometry.ts`)
  and `scoring/projection.ts` writes the scorecard's verdicts onto it, so screens keep reading
  `EpicAlertRowPhased`. Screens/APIs must get Epic rows via `getEpicAlertRowsForDisplay` and judge
  "Đạt"/filters via `src/lib/epic-row-verdicts.ts`. `epic-alert-service.ts` only resolves access scope and
  each Epic's non-verdict facts. `refreshDerivedCaches` rebuilds `epic_alert_row_cache` and the other derived
  caches from those rows.
- Exception (owner decision 2026-10-14): the "Từ chối import" rules that keep Epics out of the database
  (data scope: created date A, Released before date B, level-1 issue type Epic only) live in
  `src/lib/import-admission-rules.ts`, NOT in `src/lib/scoring/` — they gate what the import adapter lets
  in, they are not a verdict shown on a screen (no badge). Don't move them into scoring.

# History of `issues` — dense zone + weekly snapshot dates

`issues` keeps every version (row) of the 30 newest import days and, beyond them, only the version in force on
each weekly snapshot date (last working day of the week, table `data_snapshot_dates`) up to
`data_retention_configs.raw_import_retention_days`, plus the newest version of every issue
(`src/lib/data-layer-retention.ts`, `data-layer-retention-service.ts`; the daily job `runDailyHousekeeping`).
Screens never read "layers": they read the state AT a date (`aggregated_at::date <= X`, `asOfDate`) and offer only
`listSelectableLayerDates()`. Do not delete `issues` rows (or `import_batches`, which cascade) any other way — a
row may be the only version in force on a snapshot date.

# Icons standard — phosphoricons.com

All UI icons across the application must be imported exclusively from Phosphor Icons (`@phosphor-icons/react` from `phosphoricons.com`).
When designing or updating Epic list screens (`/epic-alerts-15`, `/data-normalization`, `/reports` — `/epic-in-po` and `/epic-alerts` were removed 2026-10-11 and now only redirect, see `next.config.ts`):
- In the Epic column, use `Warning` icon for alert triggers and `ArrowSquareOut` icon for opening Jira in a new tab.
- Prepend `CaretRight` icon before date text in the START-E2E column/cell, styled with muted font-size (11px) and lighter color (`#64748b`).
- Prepend `CaretLineRight` icon before date text in the START-CNTT column/cell, styled with muted font-size (11px) and lighter color (`#64748b`).
- In status/phase stage cells, prepend `ArrowBendUpRight` icon before the baseline date text on the EXACT SAME line, using a lighter muted color (e.g. `#64748b`). Once the phase is done (green cell), `CheckCircle` replaces `ArrowBendUpRight` (owner decision 2026-11-08).
- Prepend the `Checks` icon before the actual recorded date text in the R4Golive and Released columns/cells, using solid BLACK color (`#000000`).



