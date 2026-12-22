# API image for Cloud Run. Build from the repo root:
#   docker build -f apps/api/Dockerfile -t jovi-api .
# mirror.gcr.io is Google's Docker Hub mirror: same image, no Docker Hub rate limits.
FROM mirror.gcr.io/library/node:22-slim AS build
WORKDIR /repo
RUN corepack enable
ENV TURBO_TELEMETRY_DISABLED=1
COPY . .
# The image also holds the owner web build (B107, ADR 0021): same origin, one image to promote.
RUN pnpm install --frozen-lockfile --filter @jovi/api... --filter @jovi/web... \
  && pnpm --filter @jovi/api build
# Settings > Help shows the commit (B328): a fact of the build, the same in every environment.
# Here and not higher: each commit changes it, and that runs every RUN below it again.
ARG JOVI_BUILD_ONLY_COMMIT=""
RUN pnpm --filter @jovi/web build
# Native addons stay outside the bundle (see tsup.config.ts). -L follows pnpm's links, so the
# copy holds the package and its prebuilt binary for this platform.
RUN mkdir -p /out/node_modules \
  && cp -rL node_modules/.pnpm/@node-rs+argon2@*/node_modules/@node-rs /out/node_modules/@node-rs

# Small runtime: no shell, no package manager, runs as non-root.
FROM gcr.io/distroless/nodejs22-debian12:nonroot
WORKDIR /app
COPY --from=build /repo/apps/api/dist ./dist
COPY --from=build /out/node_modules ./node_modules
COPY --from=build /repo/apps/web/dist ./web
ENV NODE_ENV=production PORT=8080 WEB_DIR=/app/web
EXPOSE 8080
CMD ["dist/server.js"]
