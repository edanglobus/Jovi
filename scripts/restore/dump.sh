#!/usr/bin/env bash
# Dumps the source for the restore test: our schemas, the migration history and the stub-shaped
# columns of auth.users (enough for foreign keys), plus manifest.json. The manifest is taken
# before and after the dump; if they differ the source changed and the run fails.
# Source: the PG* env vars, or DATABASE_URL turned into them (never in argv, never printed).
# Usage: scripts/restore/dump.sh <out dir>
# Spec: agent-os/specs/2026-12-15-1110-restore-test
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
out="${1:?usage: dump.sh <out dir>}"
check="$root/scripts/restore-check.mjs"

if [ -n "${DATABASE_URL:-}" ]; then
  # In a variable first: `eval "$(...)"` would hide a node failure from set -e.
  settings="$(node "$check" pg-env)"
  eval "$settings"
  unset DATABASE_URL settings
fi
# Every session on the source is read-only, so a stray write fails instead of landing.
export PGOPTIONS="${PGOPTIONS:+$PGOPTIONS }-c default_transaction_read_only=on"
# A pooler may drop startup options: check the session really is read-only before going on.
if [ "$(psql -qAtX -c 'show transaction_read_only')" != "on" ]; then
  echo "::error::source session is not read-only (PGOPTIONS was not applied); not dumping" >&2
  exit 1
fi

# pg_dump must be the source's major version; the restore Postgres matches it in the workflow.
client_major="$(pg_dump --version | grep -oE '[0-9]+' | head -1)"
server_major="$(( $(psql -qAtX -c 'show server_version_num') / 10000 ))"
if [ "$client_major" != "$server_major" ]; then
  echo "::error::source is Postgres $server_major but pg_dump is $client_major (set PG_MAJOR)" >&2
  exit 1
fi

mkdir -p "$out"
chmod 700 "$out"
node "$check" manifest "$out/manifest.before.json"

schemas=(--schema=supabase_migrations)
while read -r name; do schemas+=("--schema=$name"); done < <(node "$check" schemas)
# Owners and grants of hosted-only roles are not restored.
pg_dump --no-owner --no-privileges "${schemas[@]}" --file="$out/dump.sql"
psql -qX -v ON_ERROR_STOP=1 \
  -c "\\copy (select id, phone, phone_confirmed_at, created_at from auth.users order by id) to '$out/auth_users.csv' with csv"

node "$check" manifest "$out/manifest.json"
node "$check" same "$out/manifest.before.json" "$out/manifest.json"
echo "dump: done (Postgres $server_major)"
