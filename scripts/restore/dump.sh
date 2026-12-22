#!/usr/bin/env bash
# Dumps the source for the backups (B182) and the restore test. Writes to <out dir>:
#   db.dump         our schemas and the migration history (pg_restore format)
#   auth.dump       logins: auth.users and auth.identities, for a real restore (no sessions)
#   auth_users.csv  the stub-shaped columns of auth.users, for restore.sh
#   manifest.json   what a restored copy must hold
# All of it shows one moment: this script holds a database snapshot open and each step reads it, so
# people keep working meanwhile. The manifest is read before and after as a proof.
# Source: the PG* env vars, or DATABASE_URL turned into them (never in argv, never printed).
# Usage: scripts/restore/dump.sh <out dir>
# Spec: agent-os/specs/2026-12-15-1110-restore-test, agent-os/specs/2026-12-22-1935-off-site-backups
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
# Everything on the source runs in read-only transactions (pg_dump's own always are), so a stray
# write fails instead of landing. Said in each transaction, not in PGOPTIONS: a pooler may drop that.
read_only="begin isolation level repeatable read read only"
if [ "$(psql -qAtX -v ON_ERROR_STOP=1 -c "$read_only" -c 'show transaction_read_only' -c commit)" != "on" ]; then
  echo "::error::source session is not read-only; not dumping" >&2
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

# The snapshot lives as long as this session's transaction stays open.
coproc HOLD { psql -qAtX -v ON_ERROR_STOP=1; }
hold_in="${HOLD[1]}" hold_out="${HOLD[0]}"
echo "$read_only; select pg_export_snapshot();" >&"$hold_in"
if ! read -r -t 60 PG_SNAPSHOT <&"$hold_out" || ! [[ "$PG_SNAPSHOT" =~ ^[0-9A-F-]+$ ]]; then
  echo "::error::could not hold a database snapshot; not dumping" >&2
  exit 1
fi
export PG_SNAPSHOT

node "$check" manifest "$out/manifest.before.json"

names="$(node "$check" schemas)"
schemas=(--schema=supabase_migrations)
while read -r name; do schemas+=("--schema=$name"); done <<<"$names"
pg_dump --snapshot="$PG_SNAPSHOT" --format=custom "${schemas[@]}" --file="$out/db.dump"
pg_dump --snapshot="$PG_SNAPSHOT" --format=custom --data-only --table=auth.users \
  --table=auth.identities --file="$out/auth.dump"
psql -qX -v ON_ERROR_STOP=1 -c "$read_only" \
  -c "set transaction snapshot '$PG_SNAPSHOT'" \
  -c "\\copy (select id, phone, phone_confirmed_at, created_at from auth.users order by id) to '$out/auth_users.csv' with csv" \
  -c "commit"

node "$check" manifest "$out/manifest.json"
node "$check" same "$out/manifest.before.json" "$out/manifest.json"
echo "commit;" >&"$hold_in"
echo "dump: done (Postgres $server_major)"
