#!/usr/bin/env bash
# Database tests without Docker: a fresh throwaway database on a local Postgres, the Supabase
# stub, every migration in order, then every pgTAP test. Needs psql, pg_prove and the pgtap
# extension, and a Postgres superuser reachable with the usual PG* variables.
# Usage: scripts/db-test.sh [test files...]   (default: supabase/tests/*.sql)
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
db="jovi_test_$$_$RANDOM"
export PGDATABASE="${PGDATABASE:-postgres}"

cleanup() { psql -qX -d "$PGDATABASE" -c "drop database if exists $db" >/dev/null 2>&1 || true; }
trap cleanup EXIT

psql -qX -v ON_ERROR_STOP=1 -d "$PGDATABASE" -c "create database $db"
# Same search path as Supabase, so pgTAP functions resolve without a schema.
psql -qX -v ON_ERROR_STOP=1 -d "$db" -c "alter database $db set search_path = \"\$user\", public, extensions"

psql -qX -v ON_ERROR_STOP=1 -d "$db" -f "$root/scripts/db/supabase-stub.sql"
shopt -s nullglob
for migration in "$root"/supabase/migrations/*.sql; do
  echo "migrate: $(basename "$migration")"
  psql -qX -v ON_ERROR_STOP=1 -d "$db" -f "$migration"
done

tests=("$@")
if [ ${#tests[@]} -eq 0 ]; then tests=("$root"/supabase/tests/*.sql); fi
if [ ${#tests[@]} -eq 0 ]; then echo "No tests in supabase/tests/"; exit 1; fi
pg_prove -d "$db" "${tests[@]}"
