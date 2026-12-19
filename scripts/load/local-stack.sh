#!/usr/bin/env bash
# The load test's local stack (spec B180): a fresh database on a local Postgres with the Supabase
# stub and every migration, a login role in jovi_api only (like startTestDb), the run's key
# server and the built API on fakes. Needs psql and a Postgres superuser via the usual PG* vars.
#
#   scripts/load/local-stack.sh db     fresh database and login role
#   (seed:  node scripts/load/seed.mjs, writes $LOAD_OUT_DIR/jwks.json and people.json)
#   scripts/load/local-stack.sh api    key server on :54321 and API on :8080, waits for /health
#   scripts/load/local-stack.sh down   stops both, drops the database and the login role
#
# Env: LOAD_OUT_DIR (required; never uploaded), LOAD_DB_NAME (default jovi_load).
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
out="${LOAD_OUT_DIR:?LOAD_OUT_DIR is not set}"
db="${LOAD_DB_NAME:-jovi_load}"
login="${db}_login"
pg_port="${PGPORT:-5432}"
export PGDATABASE="${PGDATABASE:-postgres}"
mkdir -p "$out"
chmod 700 "$out"

if ! [[ "$db" =~ ^[a-z_][a-z0-9_]*$ ]]; then
  echo "LOAD_DB_NAME must be lower case letters, digits and _"; exit 2
fi

stop_pid() {
  if [ -f "$out/$1.pid" ]; then
    kill "$(cat "$out/$1.pid")" 2>/dev/null || true
    rm -f "$out/$1.pid"
  fi
}

case "${1:-}" in
  db)
    psql -qX -v ON_ERROR_STOP=1 -c "drop database if exists $db with (force)"
    psql -qX -v ON_ERROR_STOP=1 -c "create database $db"
    # Same search path as Supabase and scripts/db-test.sh.
    psql -qX -v ON_ERROR_STOP=1 -c "alter database $db set search_path = \"\$user\", public, extensions"
    psql -qX -v ON_ERROR_STOP=1 -d "$db" -f "$root/scripts/db/supabase-stub.sql" >/dev/null
    for migration in "$root"/supabase/migrations/*.sql; do
      psql -qX -v ON_ERROR_STOP=1 -d "$db" -f "$migration" >/dev/null
    done
    echo "migrated $db"
    # The API logs in as a member of jovi_api only. The password lives in $out, never printed.
    password="$(openssl rand -hex 24)"
    umask 077
    echo "postgres://$login:$password@127.0.0.1:$pg_port/$db" >"$out/api-database-url"
    psql -qX -v ON_ERROR_STOP=1 <<SQL
set log_statement = 'none';
drop role if exists $login;
create role $login login noinherit nosuperuser nocreatedb nocreaterole nobypassrls password '$password';
grant jovi_api to $login;
SQL
    echo "login role $login ready"
    ;;
  api)
    test -f "$out/jwks.json" || { echo "No $out/jwks.json: run seed.mjs first"; exit 1; }
    test -f "$root/apps/api/dist/server.js" || pnpm --dir "$root" --filter @jovi/api build
    stop_pid jwks
    stop_pid api
    nohup node "$root/scripts/load/jwks-server.mjs" "$out/jwks.json" 54321 >"$out/jwks.log" 2>&1 &
    echo $! >"$out/jwks.pid"
    # Every seeded user calls from one address, so the address cap is lifted (B178).
    APP_ENV=local NODE_ENV=production PORT=8080 LOG_LEVEL=warn \
      SUPABASE_URL=http://127.0.0.1:54321 \
      DATABASE_URL="$(cat "$out/api-database-url")" \
      TRUSTED_PROXY_COUNT=0 LIMITS_HMAC_SECRET="$(openssl rand -hex 32)" \
      RESERVED_NAMES_HMAC_SECRET="$(openssl rand -hex 32)" \
      RATE_LIMIT_IP_PER_MINUTE=100000 \
      nohup node "$root/apps/api/dist/server.js" >"$out/api.log" 2>&1 &
    echo $! >"$out/api.pid"
    for _ in $(seq 1 30); do
      if curl -fsS http://127.0.0.1:8080/health >/dev/null 2>&1 &&
        curl -fsS http://127.0.0.1:54321/auth/v1/.well-known/jwks.json >/dev/null 2>&1; then
        echo "api and key server up"
        exit 0
      fi
      sleep 1
    done
    echo "API did not start. Last log lines:"; tail -n 30 "$out/api.log"; exit 1
    ;;
  down)
    stop_pid api
    stop_pid jwks
    psql -qX -c "drop database if exists $db with (force)" -c "drop role if exists $login"
    rm -f "$out/api-database-url"
    ;;
  *)
    echo "Usage: scripts/load/local-stack.sh db|api|down"; exit 2
    ;;
esac
