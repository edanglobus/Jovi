# API image for Cloud Run. Build from the repo root:
#   docker build -f apps/api/Dockerfile -t jovi-api .
# mirror.gcr.io is Google's Docker Hub mirror: same image, no Docker Hub rate limits.
FROM mirror.gcr.io/library/node:22-slim AS build
WORKDIR /repo
RUN corepack enable
ENV TURBO_TELEMETRY_DISABLED=1
COPY . .
RUN pnpm install --frozen-lockfile --filter @jovi/api... \
  && pnpm --filter @jovi/api build

# Small runtime: no shell, no package manager, runs as non-root.
FROM gcr.io/distroless/nodejs22-debian12:nonroot
WORKDIR /app
COPY --from=build /repo/apps/api/dist ./dist
ENV NODE_ENV=production PORT=8080
EXPOSE 8080
CMD ["dist/server.js"]
