#!/usr/bin/env bash
# Restores a dump from dump.sh into a new database: the Supabase stub, auth user stubs, then the
# dump, stopping on the first error. Target: the PG* env vars (a throwaway Postgres).
# Usage: scripts/restore/restore.sh <dump dir> <db name>
# Spec: agent-os/specs/2026-12-15-1110-restore-test
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
dir="${1:?usage: restore.sh <dump dir> <db name>}"
db="${2:?usage: restore.sh <dump dir> <db name>}"
if ! [[ "$db" =~ ^[a-z_][a-z0-9_]*$ ]]; then
  echo "::error::database name must be [a-z_][a-z0-9_]*" >&2
  exit 1
fi
export PGDATABASE="${PGDATABASE:-postgres}"
err="$(mktemp)"
trap 'rm -f "$err"' EXIT
# Errors can quote row values (DETAIL, CONTEXT, key values): print only the redacted first lines.
run() {
  if ! psql -qX -v ON_ERROR_STOP=1 -d "$db" "$@" >/dev/null 2>"$err"; then
    grep -vE '^(DETAIL|CONTEXT|HINT):' "$err" | sed -E 's/=\([^)]*\)/=(***)/g' | head -5 >&2
    exit 1
  fi
}

psql -qX -v ON_ERROR_STOP=1 -c "create database $db"
# pgTAP is for the database tests only; a plain postgres image doesn't have it.
grep -v 'create extension if not exists pgtap' "$root/scripts/db/supabase-stub.sql" | run -f -
# Our migrations make this role; roles live outside the dump.
run -c "do \$\$ begin if not exists (select 1 from pg_roles where rolname = 'jovi_api') then create role jovi_api nologin noinherit; end if; end \$\$"
run -c "\\copy auth.users (id, phone, phone_confirmed_at, created_at) from '$dir/auth_users.csv' with csv"
run -f "$dir/dump.sql"
echo "restore: done"
