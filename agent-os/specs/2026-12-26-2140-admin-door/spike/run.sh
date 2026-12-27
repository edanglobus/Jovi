#!/usr/bin/env bash
# Runs the B680 proof on a real Supabase Auth binary and a throwaway database, no Docker.
# Usage: AUTH_DIR=<unpacked release> PGPORT=<port> ./run.sh   (PG* = a local Postgres superuser)
# Every key is made in memory for one run and never written down.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/../../../.." && pwd)"
: "${AUTH_DIR:?folder with the auth binary and its migrations}"
export PGHOST="${PGHOST:-127.0.0.1}" PGPORT="${PGPORT:-5432}" PGUSER="${PGUSER:-postgres}"
export AUTH_PORT="${AUTH_PORT:-9998}"
db="jovi_spike_$$"
psql() { command psql -qX -o /dev/null -v ON_ERROR_STOP=1 "$@"; }
auth_pid=""
cleanup() {
  [ -z "$auth_pid" ] || kill "$auth_pid" 2>/dev/null || true
  [ -z "$auth_pid" ] || wait "$auth_pid" 2>/dev/null || true
  psql -d postgres -c "drop database if exists $db with (force)" || true
}
trap cleanup EXIT

psql -d postgres -c "create database $db"
# Auth's own role and schema come first, as on a Supabase project; then its migrations; then ours.
psql -d "$db" <<SQL
do \$\$ begin
  if not exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then
    create role supabase_auth_admin noinherit;
  end if;
end \$\$;
alter role supabase_auth_admin login;
create schema auth authorization supabase_auth_admin;
grant create on database $db to supabase_auth_admin;
alter role supabase_auth_admin in database $db set search_path = auth;
alter database $db set search_path = "\$user", public, extensions;
alter database $db set jovi.skip_pgtap = 'on';
do \$\$ begin
  if not exists (select 1 from pg_roles where rolname = 'postgres') then create role postgres superuser; end if;
end \$\$;
SQL

eval "$(node "$here/keys.mjs")"
export GOTRUE_DB_DRIVER=postgres API_EXTERNAL_URL="http://127.0.0.1:$AUTH_PORT"
export DATABASE_URL="postgres://supabase_auth_admin@$PGHOST:$PGPORT/$db?sslmode=disable"
export GOTRUE_API_HOST=127.0.0.1 PORT="$AUTH_PORT" GOTRUE_SITE_URL="http://localhost:5173"
export GOTRUE_JWT_EXP=3600 GOTRUE_JWT_AUD=authenticated GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated
export GOTRUE_JWT_ADMIN_ROLES=service_role GOTRUE_JWT_ISSUER="http://127.0.0.1:$AUTH_PORT"
# As our Terraform and ADR 0015: rotation, 10 s reuse, email and phone providers off.
export GOTRUE_SECURITY_REFRESH_TOKEN_ROTATION_ENABLED=true GOTRUE_SECURITY_REFRESH_TOKEN_REUSE_INTERVAL=10
export GOTRUE_EXTERNAL_EMAIL_ENABLED=false GOTRUE_EXTERNAL_PHONE_ENABLED=false
export GOTRUE_MFA_TOTP_ENROLL_ENABLED=true GOTRUE_MFA_TOTP_VERIFY_ENABLED=true
export GOTRUE_LOG_LEVEL=error
hook() { export GOTRUE_HOOK_CUSTOM_ACCESS_TOKEN_ENABLED=true GOTRUE_HOOK_CUSTOM_ACCESS_TOKEN_URI="pg-functions://postgres/identity/custom_access_token_hook"; }

(cd "$AUTH_DIR" && ./auth migrate) >/dev/null 2>&1 || (cd "$AUTH_DIR" && ./auth migrate)
psql -d "$db" -f "$root/scripts/db/supabase-stub.sql" 2>/dev/null
for m in "$root"/supabase/migrations/*.sql; do psql -d "$db" -f "$m" 2>/dev/null || { echo "failed: $m"; exit 1; }; done
hook
(cd "$AUTH_DIR" && exec ./auth serve) >"${AUTH_LOG:-/dev/null}" 2>&1 &
auth_pid=$!
for _ in $(seq 50); do curl -sf "$API_EXTERNAL_URL/health" >/dev/null && break; sleep 0.2; done
export SPIKE_DB="$db"
node "$here/proof.mjs"
