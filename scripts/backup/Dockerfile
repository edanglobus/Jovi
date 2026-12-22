# The backup jobs' image (infra/terraform/modules/backup). Build from the repo root:
#   docker build -f scripts/backup/Dockerfile -t jovi-backup .
# Postgres 17 like Supabase: the tools make the dump, the server is where it is restored to check it.
# After any change here or in a copied file: node scripts/backup/image.mjs --write
FROM mirror.gcr.io/library/node:22-slim AS node

FROM mirror.gcr.io/library/postgres:17
RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates git \
  && rm -rf /var/lib/apt/lists/*
COPY --from=node /usr/local/bin/node /usr/local/bin/node
WORKDIR /app
COPY scripts/backup/code.mjs scripts/backup/db.mjs scripts/backup/download.mjs \
  scripts/backup/each.mjs \
  scripts/backup/entrypoint.sh scripts/backup/files.mjs scripts/backup/gcs.mjs \
  scripts/backup/login.mjs scripts/backup/marks.mjs scripts/backup/names.mjs scripts/backup/
COPY scripts/db-smoke.mjs scripts/restore-check.mjs scripts/
COPY scripts/db/supabase-stub.sql scripts/db/
COPY scripts/restore/dump.sh scripts/restore/erased.sh scripts/restore/restore.sh scripts/restore/
USER postgres
ENTRYPOINT ["bash", "scripts/backup/entrypoint.sh"]
