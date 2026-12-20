#!/usr/bin/env bash
# The list of erased customers (ids and times only) around a restore (B230).
#   export <file>            reads platform.erased_customers from the source (PG* env, or
#                            DATABASE_URL like dump.sh) in a read-only session into a CSV
#   apply <db name> [file]   adds the CSV rows to the copy's list, then erases every listed
#                            customer again; without a file, from the copy's own list
# Spec: agent-os/specs/2026-12-18-2231-re-erase-after-restore
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
usage="usage: erased.sh export <file> | apply <db name> [file]"
mode="${1:?$usage}"

case "$mode" in
  export)
    file="${2:?$usage}"
    if [ -n "${DATABASE_URL:-}" ]; then
      settings="$(node "$root/scripts/restore-check.mjs" pg-env)"
      eval "$settings"
      unset DATABASE_URL settings
    fi
    # Read-only like dump.sh: a stray write fails instead of landing on the source.
    export PGOPTIONS="${PGOPTIONS:+$PGOPTIONS }-c default_transaction_read_only=on"
    if [ "$(psql -qAtX -c 'show transaction_read_only')" != "on" ]; then
      echo "::error::source session is not read-only (PGOPTIONS was not applied); not exporting" >&2
      exit 1
    fi
    psql -qX -v ON_ERROR_STOP=1 -c "set time zone 'UTC'" \
      -c "\\copy (select business_id, customer_id, erased_at from platform.erased_customers order by erased_at, customer_id) to '$file' with csv header"
    echo "erased: exported $(($(wc -l <"$file") - 1)) customers"
    ;;
  apply)
    db="${2:?$usage}"
    file="${3:-}"
    if ! [[ "$db" =~ ^[a-z_][a-z0-9_]*$ ]]; then
      echo "::error::database name must be [a-z_][a-z0-9_]*" >&2
      exit 1
    fi
    sql=(-c "begin")
    if [ -n "$file" ]; then
      sql+=(-c "create temp table newer (like platform.erased_customers)"
        -c "\\copy newer from '$file' with csv header"
        -c "insert into platform.erased_customers select * from newer on conflict do nothing")
    fi
    sql+=(-c "select platform.re_erase()" -c "commit")
    n="$(psql -qAtX -v ON_ERROR_STOP=1 -d "$db" "${sql[@]}")"
    echo "re-erase: $n erased again"
    ;;
  *)
    echo "$usage" >&2
    exit 2
    ;;
esac
