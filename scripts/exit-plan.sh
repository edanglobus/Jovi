#!/usr/bin/env bash
# Exit plan (B181): every migration on a stock Postgres (no pgTAP, no Supabase image), after the
# Supabase stub, in a throwaway database that is dropped pass or fail. Target: the PG* env vars.
# Usage: scripts/exit-plan.sh [migrations dir]   (default: supabase/migrations)
# Spec: agent-os/specs/2026-12-15-1950-exit-plan
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
dir="${1:-$root/supabase/migrations}"
db="jovi_exit_plan_$$_$RANDOM"
export PGDATABASE="${PGDATABASE:-postgres}"

cleanup() { psql -qX -d "$PGDATABASE" -c "drop database if exists $db" >/dev/null 2>&1 || true; }
trap cleanup EXIT

psql -qX -v ON_ERROR_STOP=1 -d "$PGDATABASE" -c "create database $db"
# pgTAP is for the database tests only; a stock postgres has none.
PGOPTIONS="${PGOPTIONS:+$PGOPTIONS }-c jovi.skip_pgtap=on" \
  psql -qX -v ON_ERROR_STOP=1 -d "$db" -f "$root/scripts/db/supabase-stub.sql"

shopt -s nullglob
# Same rule as MIGRATION_FILE in exit-plan.mjs: a version, `_`, a name.
migrations=()
for file in "$dir"/*.sql; do
  if [[ "$(basename "$file")" =~ ^[0-9]+_.+\.sql$ ]]; then migrations+=("$file"); fi
done
if [ ${#migrations[@]} -eq 0 ]; then echo "::error::no migrations in $dir" >&2; exit 1; fi
# Globs sort by name, and names start with the version, so this is apply order.
for migration in "${migrations[@]}"; do
  name="$(basename "$migration")"
  if ! psql -qX -v ON_ERROR_STOP=1 -d "$db" -f "$migration" >/dev/null; then
    echo "::error::$name does not apply on plain Postgres" >&2
    exit 1
  fi
done
echo "exit-plan: ${#migrations[@]} migrations applied on plain Postgres"
