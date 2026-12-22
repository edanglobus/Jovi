#!/usr/bin/env bash
# Restores a dump from dump.sh into a new database: the Supabase stub, auth user stubs, then the
# dump, stopping on the first error, then erases listed customers, members and accounts and
# closes listed businesses again (erased.sh apply with the dump dir, which uses newer lists found
# there and writes the counts to <dump dir>/re_erase_count for restore-check.mjs). Target: the PG* env vars.
# Usage: scripts/restore/restore.sh <dump dir> <db name>
# Spec: agent-os/specs/2026-12-15-1110-restore-test, agent-os/specs/2026-12-18-2231-re-erase-after-restore,
# agent-os/specs/2026-12-22-1601-restore-reerase-people,
# agent-os/specs/2026-12-22-1806-restore-closed-businesses,
# agent-os/specs/2026-12-22-2105-restore-login-wiped
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
dir="${1:?usage: restore.sh <dump dir> <db name>}"
db="${2:?usage: restore.sh <dump dir> <db name>}"
if ! [[ "$db" =~ ^[a-z_][a-z0-9_]*$ ]]; then
  echo "::error::database name must be [a-z_][a-z0-9_]*" >&2
  exit 1
fi
# The dir goes inside single quotes in \copy: a quote in it would end the quoted name.
if [[ "$dir" == *"'"* ]]; then
  echo "::error::dump dir must not contain a single quote" >&2
  exit 1
fi
export PGDATABASE="${PGDATABASE:-postgres}"
err="$(mktemp)"
trap 'rm -f "$err"' EXIT
# Errors can quote row values (DETAIL, CONTEXT, LINE, key values, quoted text): print only the
# ERROR lines, with key values and quoted text blanked like safeMessage in restore-check.mjs.
run() {
  if ! psql -qX -v ON_ERROR_STOP=1 -d "$db" "$@" >/dev/null 2>"$err"; then
    { grep -E 'ERROR:|FATAL:|^psql: ' "$err" || echo "psql failed (details hidden)"; } |
      sed -E -e 's/=\([^)]*\)/=(***)/g' -e "s/\"[^\"]*\"|'[^']*'/***/g" | head -5 >&2
    exit 1
  fi
}

psql -qX -v ON_ERROR_STOP=1 -c "create database $db"
# pgTAP is for the database tests only; a plain postgres image doesn't have it.
PGOPTIONS="${PGOPTIONS:+$PGOPTIONS }-c jovi.skip_pgtap=on" run -f "$root/scripts/db/supabase-stub.sql"
# Our migrations make this role; roles live outside the dump.
run -c "do \$\$ begin if not exists (select 1 from pg_roles where rolname = 'jovi_api') then create role jovi_api nologin noinherit; end if; end \$\$"
run -c "\\copy auth.users (id, phone, phone_confirmed_at, created_at) from '$dir/auth_users.csv' with csv"
# Owners and grants of hosted-only roles are not restored.
pg_restore --no-owner --no-privileges --file="$dir/dump.sql" "$dir/db.dump"
run -f "$dir/dump.sql"
rm -f "$dir/dump.sql"
echo "restore: done"
# Always with the dump dir: erased.sh uses the lists found there (else the copy's own) and
# writes re_erase_count there for restore-check.mjs. Its output goes straight out, so it is not
# lost when it fails.
bash "$root/scripts/restore/erased.sh" apply "$db" "$dir"
