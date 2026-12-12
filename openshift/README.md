# Deploy TTM Monitor lên OCP (UAT — MB)

Thay cho mô hình cũ **GitHub → Vercel → Supabase**. Mô hình mới: **GitLab MB → image trong registry
nội bộ → OCP UAT → PostgreSQL nội bộ `10.215.111.24:5432`**.

Khác biệt cốt lõi so với Vercel: không còn serverless, ứng dụng chạy như một container Node thường
(`output: 'standalone'` trong `next.config.ts`), và cấu hình đến từ ConfigMap/Secret chứ không phải
`.env.local` (container không có file này).

| File | Nội dung |
|---|---|
| `configmap.yaml` | Cấu hình không bí mật: `DB_CONNECTION=local`, `PGHOST/PGPORT/PGDATABASE`, `PORT`, `TZ` |
| `secret.yaml.example` | Mẫu Secret: `PGUSER`, `PGPASSWORD`, `IMPORT_API_TOKEN`. **Không commit bản thật** |
| `deployment.yaml` | Deployment + probe + resource + securityContext |
| `service.yaml` | ClusterIP 8080 |
| `route.yaml` | Route edge-TLS, timeout 300s |
| `job-migrate.yaml` | Job chạy `scripts/migrate-db.js --target=local` bằng chính image ứng dụng |

Luồng Jenkins trong `cicd/` dùng `cicd/.env.uat`, được đưa vào image và nạp lúc khởi động. Luồng
GitLab dùng các manifest ở `openshift/`, nhận cấu hình từ ConfigMap và Secret riêng. Khi server
khởi động, xem log pod để thấy `[db] startup connection successful` hoặc nguyên nhân kết nối thất bại.

## 1. Cài CSDL lần đầu (chỉ một lần)

Không dùng `--init` và không dùng Job migration cho bước này — `db/schema.sql` mở đầu bằng
`DROP TABLE … CASCADE`. Chạy file install đã gộp sẵn toàn bộ schema (60 bảng, và ghi sẵn
`schema_migrations`), xem `db/install/README.md`:

```bash
createdb -h 10.215.111.24 -U postgres ttm_tool
psql "postgres://USER:PASS@10.215.111.24:5432/ttm_tool" -v ON_ERROR_STOP=1 \
  -f db/install/ttm-monitor-schema.sql
```

Công tắc `ttm_install.seed_data` ở đầu file: `'on'` (mặc định) nạp kèm cấu hình khởi tạo của 19 bảng
+ 1 tài khoản SUPERADMIN ban đầu (username `admin`; mật khẩu mặc định xem phần seed của
`db/install/ttm-monitor-schema.sql` — ứng dụng bắt đổi mật khẩu ngay lần đăng nhập đầu).
Đặt `'off'` nếu sẽ phục hồi toàn bộ dữ liệu từ môi trường cũ ngay sau đó.

Chuyển dữ liệu từ bản Supabase đang chạy: ở môi trường cũ vào **Quản trị → Sao lưu / Phục hồi dữ liệu**
→ *Smart Export*, rồi Import ở môi trường mới, sau đó bấm **Tạo lại cache**. Import là đồng bộ toàn
phần (dòng nào không có trong file sẽ bị xoá ở DB đích).

## 2. Tạo Secret + ConfigMap

```bash
oc project <OCP_PROJECT>

oc create secret generic ttm-monitor-secret \
  --from-literal=PGUSER='pms_admin' \
  --from-literal=PGPASSWORD='...' \
  --from-literal=IMPORT_API_TOKEN="$(openssl rand -hex 32)"

# Credential pull image từ registry nội bộ. deployment.yaml và job-migrate.yaml đều khai
# imagePullSecrets: [{name: harbor-pull}] — thiếu secret này thì pod ImagePullBackOff dù CI đã đẩy
# image lên thành công. Bỏ qua nếu registry cho pull vô danh (nhớ xoá khối imagePullSecrets trong
# cả 2 file), hoặc nếu project đã có pull secret link vào ServiceAccount `default`.
oc create secret docker-registry harbor-pull \
  --docker-server=harbor.mbbank.com.vn \
  --docker-username='<user>' --docker-password='<pass>'

# configmap.yaml đang trỏ tới pms trên 10.215.111.24:5432.
oc apply -f openshift/configmap.yaml
```

Nếu PostgreSQL nội bộ bắt buộc TLS bằng CA riêng của MB: tạo thêm
`oc create secret generic ttm-monitor-ca --from-file=mb-ca.pem=...`, mount vào pod và đặt
`PGSSLROOTCERT_LOCAL=/etc/ssl/mb/mb-ca.pem`. **Đừng** thay bằng `?sslmode=require` trong
`DATABASE_URL_LOCAL` — `pg-connection-string` hiểu `require` là `verify-full` và sẽ fail vì CA nội bộ
không nằm trong store mặc định của Node (xem `localPoolConfig()` trong `src/lib/db.ts`).

## 3. Build image

CI tự làm (xem `.gitlab-ci.yml`). Build tay:

```bash
cp ~/.npmrc .npmrc                      # credential Nexus, chỉ dùng ở stage deps, không vào image cuối
docker build \
  --build-arg NODE_IMAGE=harbor.mbbank.com.vn/library/node:22-alpine \
  --build-arg NPM_REGISTRY=http://10.1.12.177:8445/repository/active-npm-public/ \
  -t harbor.mbbank.com.vn/qlda/ttm-monitor:$(git rev-parse --short HEAD) .
```

## 4. Deploy

```bash
oc apply -f openshift/service.yaml
oc apply -f openshift/route.yaml        # sửa host cho khớp hostname UAT được cấp
oc apply -f openshift/deployment.yaml   # sửa image cho khớp tag vừa build
oc rollout status deployment/ttm-monitor
```

Khi mã nguồn có migration mới, chạy Job **trước** khi đổi image:

```bash
oc delete job ttm-monitor-migrate --ignore-not-found
oc apply -f openshift/job-migrate.yaml
oc logs -f job/ttm-monitor-migrate
```

## 5. Những điểm phải biết khi vận hành

**`replicas: 1` — đừng scale lên trước khi sửa CAPTCHA.** `src/lib/captcha-service.ts` giữ challenge
trong `Map` nằm trong RAM tiến trình. Pod A phát mã, pod B kiểm tra → luôn sai. CAPTCHA bật từ lần
đăng nhập sai thứ 3 và tài khoản **bị khoá** ở lần thứ 5 (`src/lib/auth-service.ts`), nên nhiều replica
đồng nghĩa user gõ sai 3 lần sẽ bị khoá mà không có cách qua CAPTCHA. Muốn nhiều replica: bật sticky
session ở Route (chỉ giảm thiểu), hoặc chuyển challenge xuống CSDL/cookie có HMAC. Mọi state khác đều
đã ở CSDL nên an toàn: session (`auth_sessions`), đếm login sai (`users.failed_login_attempts`), lease
dựng cache (`daily_cache_runs` PK, `derived_cache_refresh_lock`, `pg_advisory_xact_lock`).

**Timeout Route 300s là bắt buộc.** Mặc định router OCP là 30s, trong khi Import CSV, *Tạo lại cache*
và Xuất/Phục hồi CSDL chạy lâu hơn. `maxDuration = 300` khai trong code chỉ có tác dụng trên Vercel.

**Body ≥ 60MB.** `next.config.ts` đặt `proxyClientMaxBodySize: '60mb'` (file SQL phục hồi tới 50MB).
Nếu trước Route còn reverse proxy/WAF của MB thì phải nâng giới hạn body ở đó, không thì body bị cắt
âm thầm và lỗi hiện ra ở chỗ không liên quan (parse lỗi trong `db-backup-service.ts`).

**HTTPS là bắt buộc.** Cookie `ttm_monitor_session` đặt `secure: true` khi `NODE_ENV=production`,
vào bằng HTTP sẽ không đăng nhập được. Route đã cấu hình `termination: edge` + redirect.

**Memory 2Gi.** Phục hồi CSDL parse file SQL 50MB hoàn toàn trong heap, cộng `companyRowsMemo` giữ
toàn bộ Epic row trong RAM. Hạ thấp hơn dễ OOMKill giữa lúc phục hồi.

**Không có scheduler.** Cache trong ngày được dựng lại bởi lượt truy cập đầu tiên của ngày
(`DailyCacheWarmer` → `/api/system/daily-cache`), chạy trong `after()` ~10–20s sau response. Vì vậy
`terminationGracePeriodSeconds: 90` — SIGTERM giữa lúc dựng để lại `daily_cache_runs` ở trạng thái
`RUNNING` và phải chờ 10 phút mới thử lại. Có thể thêm `CronJob` gọi endpoint đó cho chắc; lease trong
CSDL đảm bảo chạy song song vẫn an toàn.

**MCP OAuth cần Internet.** `src/lib/mcp-oauth-service.ts` fetch *Client ID Metadata Document* từ URL
client cung cấp — trong mạng nội bộ sẽ timeout sau 5s. Personal Access Token (`/api/mcp-tokens`) vẫn
hoạt động bình thường; chỉ luồng đăng ký OAuth động là không dùng được.
