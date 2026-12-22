#!/usr/bin/env bash
# The lists of erased people and closed businesses (ids and times only) around a restore (B230,
# B357, B386): erased_customers.csv, erased_members.csv, deleted_accounts.csv and
# closed_businesses.csv.
#   export <dir>             reads the four lists from the source (PG* env, or DATABASE_URL like
#                            dump.sh) in a read-only session into CSVs in <dir>
#   apply <db name> [dir]    adds the rows of the four CSVs in <dir> (all or none, else it fails)
#                            to the copy's lists, then
#                            erases every listed customer, member and account and closes every
#                            listed business again; without a dir, from the copy's own lists.
#                            With a dir it writes the count of each kind to <dir>/re_erase_count,
#                            which restore-check.mjs reads next to manifest.json
# Spec: agent-os/specs/2026-12-18-2231-re-erase-after-restore,
# agent-os/specs/2026-12-22-1601-restore-reerase-people,
# agent-os/specs/2026-12-22-1806-restore-closed-businesses
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
usage="usage: erased.sh export <dir> | apply <db name> [dir]"
mode="${1:?$usage}"

# The dir goes inside single quotes in \copy: a quote in it would end the quoted name.
safe_dir() {
  if [[ "$1" == *"'"* ]]; then
    echo "::error::dir must not contain a single quote" >&2
    exit 1
  fi
}

# file name | table | columns | order
lists=(
  "erased_customers.csv|platform.erased_customers|business_id, customer_id, erased_at|erased_at, customer_id"
  "erased_members.csv|identity.erased_members|business_id, user_id, erased_at|erased_at, business_id, user_id"
  "deleted_accounts.csv|identity.deleted_accounts|user_id, deleted_at|deleted_at, user_id"
  "closed_businesses.csv|identity.closed_businesses|business_id, closed_at|closed_at, business_id"
)

case "$mode" in
  export)
    dir="${2:?$usage}"
    safe_dir "$dir"
    mkdir -p "$dir"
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
    sql=(-c "set time zone 'UTC'")
    for list in "${lists[@]}"; do
      IFS='|' read -r file table columns order <<<"$list"
      sql+=(-c "\\copy (select $columns from $table order by $order) to '$dir/$file' with csv header")
    done
    psql -qX -v ON_ERROR_STOP=1 "${sql[@]}"
    count() { echo $(($(wc -l <"$dir/$1") - 1)); }
    echo "erased: exported $(count erased_customers.csv) customers, $(count erased_members.csv) members, $(count deleted_accounts.csv) accounts, $(count closed_businesses.csv) businesses"
    ;;
  apply)
    db="${2:?$usage}"
    dir="${3:-}"
    safe_dir "$dir"
    if ! [[ "$db" =~ ^[a-z_][a-z0-9_]*$ ]]; then
      echo "::error::database name must be [a-z_][a-z0-9_]*" >&2
      exit 1
    fi
    # Some lists but not all: people or businesses would come back without a word.
    missing=()
    for list in "${lists[@]}"; do
      [ -f "$dir/${list%%|*}" ] || missing+=("${list%%|*}")
    done
    if [ -n "$dir" ] && [ "${#missing[@]}" -gt 0 ] && [ "${#missing[@]}" -lt "${#lists[@]}" ]; then
      echo "::error::lists missing in the dir: ${missing[*]}. Run erased.sh export again" >&2
      exit 1
    fi
    sql=(-c "begin")
    n=0
    for list in "${lists[@]}"; do
      IFS='|' read -r file table columns _ <<<"$list"
      [ -n "$dir" ] && [ -f "$dir/$file" ] || continue
      n=$((n + 1))
      sql+=(-c "create temp table newer_$n as select $columns from $table limit 0"
        -c "\\copy newer_$n from '$dir/$file' with csv header"
        -c "insert into $table ($columns) select $columns from newer_$n on conflict do nothing")
    done
    sql+=(-c "select customers, members, accounts, businesses from platform.re_erase_counts()" -c "commit")
    # In a variable first: a here-string would hide a psql failure from set -e.
    counts="$(psql -qAtX -v ON_ERROR_STOP=1 -d "$db" "${sql[@]}")"
    IFS='|' read -r customers members accounts businesses <<<"$counts"
    echo "re-erase: $((customers + members + accounts + businesses)) erased again"
    # restore-check.mjs: a customer erase deletes no row, so it reads the counts apart (B398).
    if [ -n "$dir" ]; then
      echo "customers=$customers members=$members accounts=$accounts businesses=$businesses" >"$dir/re_erase_count"
    fi
    ;;
  *)
    echo "$usage" >&2
    exit 2
    ;;
esac
