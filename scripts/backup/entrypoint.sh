#!/usr/bin/env bash
# What the backup image runs: entrypoint.sh frequent|daily|release|files|marks|code|login (the job's argument).
set -euo pipefail

case "${1:-}" in
  files | marks | code | login) exec node "scripts/backup/$1.mjs" ;;
  frequent) exec node scripts/backup/db.mjs frequent ;;
  daily | release)
    # The throwaway Postgres a backup is restored into. Socket only, gone with the container.
    export COPY_PGHOST=/tmp/copy-socket COPY_PGUSER=postgres
    mkdir -p "$COPY_PGHOST"
    env -u PGHOST -u PGPORT -u PGUSER -u PGPASSWORD -u PGDATABASE -u PGSSLMODE \
      initdb -D /tmp/copy -U postgres --auth=trust --no-sync >/dev/null
    pg_ctl -D /tmp/copy -w -l /tmp/copy.log \
      -o "-c listen_addresses='' -c unix_socket_directories=$COPY_PGHOST -c port=5432 -c fsync=off" \
      start >/dev/null
    exec node scripts/backup/db.mjs "$1"
    ;;
  *)
    echo "usage: frequent|daily|release|files|marks|code|login" >&2
    exit 2
    ;;
esac
