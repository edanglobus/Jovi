#!/usr/bin/env bash
# The lists of erased people and closed businesses (ids, times and one yes or no) around a restore
# (B230, B357, B386, B412): erased_customers.csv, erased_members.csv, deleted_accounts.csv and
# closed_businesses.csv.
#   export <dir>             reads the four lists from the source (PG* env, or DATABASE_URL like
#                            dump.sh) in a read-only session into CSVs in <dir>
#   apply <db name> [dir]    adds the rows of the four CSVs in <dir> (all or none, else it fails)
#                            to the copy's lists, then
#                            erases every listed customer, member and account and closes every
#                            listed business again; without a dir, from the copy's own lists.
#                            With a dir it writes the count of each kind to <dir>/re_erase_count,
#                            which restore-check.mjs reads next to manifest.json.
#                            A member row the copy does not have needs its login_wiped (t: the
#                            erase took the login, f: it did not), else it stops and names the ids
# Spec: agent-os/specs/2026-12-18-2231-re-erase-after-restore,
# agent-os/specs/2026-12-22-1601-restore-reerase-people,
# agent-os/specs/2026-12-22-1806-restore-closed-businesses,
# agent-os/specs/2026-12-22-2105-restore-login-wiped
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
  "erased_members.csv|identity.erased_members|business_id, user_id, erased_at, login_wiped|erased_at, business_id, user_id"
  "deleted_accounts.csv|identity.deleted_accounts|user_id, deleted_at|deleted_at, user_id"
  "closed_businesses.csv|identity.closed_businesses|business_id, closed_at|closed_at, business_id"
)

# login_wiped of an erased member `l`, in one line for \copy. The saved value; for a row from before
# B412 (or a source without the column, so to_jsonb) the user row tells: an erase that takes the
# login sets deleted_at to its own time. Empty when that does not settle it.
login_wiped="coalesce((to_jsonb(l) ->> 'login_wiped')::boolean, (select case \
when u.deleted_at is null or u.deleted_at > l.erased_at then false \
when u.deleted_at = l.erased_at then true \
when num_nonnulls(u.name, u.phone, u.username) = 0 \
and not exists (select 1 from identity.user_logins g where g.user_id = l.user_id) \
and not exists (select 1 from auth.users a where a.id = l.user_id and a.phone is not null) then true end \
from identity.users u where u.id = l.user_id)) as login_wiped"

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
      sql+=(-c "\\copy (select ${columns/login_wiped/$login_wiped} from $table l order by $order) to '$dir/$file' with csv header")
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
      # A folder from before B412 has no login_wiped column: every answer is then empty.
      in_file="$columns"
      if [ "$table" = identity.erased_members ] && ! head -n 1 "$dir/$file" | grep -q login_wiped; then
        in_file="business_id, user_id, erased_at"
      fi
      sql+=(-c "create temp table newer_$n as select $columns from $table limit 0"
        -c "\\copy newer_$n ($in_file) from '$dir/$file' with csv header")
      if [ "$table" = identity.erased_members ]; then
        # Never guessed: the wrong answer keeps an erased person's login or wipes a live one.
        no_answer="from newer_$n l where l.login_wiped is null and not exists (select 1 from $table e where (e.business_id, e.user_id, e.erased_at) = (l.business_id, l.user_id, l.erased_at))"
        sql+=(-c "select format('::error::member %s of business %s has no login_wiped in $file: fill in t or f (infra/README.md)', l.user_id, l.business_id) $no_answer order by l.erased_at"
          -c "do \$\$ begin if exists (select 1 $no_answer) then raise exception 'rows without login_wiped, nothing was applied'; end if; end \$\$")
      fi
      sql+=(-c "insert into $table ($columns) select $columns from newer_$n on conflict do nothing")
    done
    sql+=(-c "select customers, members, accounts, businesses from platform.re_erase_counts()" -c "commit")
    # In a variable first: a here-string would hide a psql failure from set -e.
    if ! counts="$(psql -qAtX -v ON_ERROR_STOP=1 -d "$db" "${sql[@]}")"; then
      # The rows without an answer, if that is why it stopped.
      [ -z "$counts" ] || echo "$counts" >&2
      exit 1
    fi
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
