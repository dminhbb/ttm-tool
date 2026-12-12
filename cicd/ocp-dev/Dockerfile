FROM k8sdev.mbbank.com.vn/cicd-common/i-078-node:24-alpine3.23 AS builder

WORKDIR /build
COPY package*.json ./

RUN npm cache verify
RUN rm -rf node_modules
# --ignore-scripts: `prepare` chạy `node scripts/install-git-hooks.mjs` (cài git hook) nhưng ở đây
# script/ chưa được COPY vào (COPY . . ở bước sau) và container build không có git/.git → bỏ qua.
# Nhất quán với Dockerfile gốc (root) đã dùng --ignore-scripts.
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build

FROM k8sdev.mbbank.com.vn/cicd-common/i-078-node:24-alpine3.23

WORKDIR /app

COPY --from=builder /build/package*.json ./
COPY --from=builder /build/node_modules ./node_modules
COPY --from=builder /build/.next ./.next
COPY --from=builder /build/public ./public
# UAT environment file is provided to the OpenShift start command (not loaded during build).
COPY --from=builder /build/cicd/.env.uat ./.env.uat

# Create a group and user
RUN addgroup -S -g 10000 appadmin
RUN adduser -D -u 10000 -G appadmin appadmin
RUN chown -R appadmin:appadmin /app

# Set the default user.
USER appadmin

# Add a volume pointing to /tmp
VOLUME /tmp /app