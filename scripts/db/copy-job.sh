#!/usr/bin/env bash
# The Phase 0 copy as a one-off job inside Railway, for when nobody's own machine can
# reach both databases (the Vitals Postgres has no public address).
#
#   scripts/db/copy-job.sh pack    print the job as one base64 string
#
# Run it in the stock `postgres:18` image, as a service with restart policy NEVER, in
# the same Railway project as the target:
#
#   COPY_JOB               the output of `pack`
#   DATABASE_URL           ${{Postgres.DATABASE_URL}}
#   SOURCE_DATABASE_URL    the Supabase session-pooler URL, entered by hand in Railway
#   start command          bash -c 'echo "$COPY_JOB" | base64 -d | tar xz -C /tmp && bash /tmp/copy-job.sh'
#
# It only adds the `app` schema to the target and only reads the source. It creates
# the old-shape tables (migration 0001), then runs copy-from-supabase.sh. Nothing is
# dropped; 0002 is a separate, later step. Its backup file dies with the container,
# so the untouched Supabase database is the backup.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BASELINE=0001_app_baseline.sql

if [ "${1:-}" = pack ]; then
  tar cz --owner=0 --group=0 -C "$HERE" copy-job.sh copy-from-supabase.sh \
    -C "$HERE/../../db/migrations" "$BASELINE" | base64 -w0
  exit 0
fi

: "${SOURCE_DATABASE_URL:?Set SOURCE_DATABASE_URL to the Supabase session-pooler URL}"
: "${DATABASE_URL:?Set DATABASE_URL to the target Postgres}"
# Supabase's transaction pooler (6543) cannot serve pg_dump; the same host's 5432 can.
export SOURCE_DATABASE_URL="${SOURCE_DATABASE_URL/pooler.supabase.com:6543/pooler.supabase.com:5432}"
export BACKUP_DIR=/tmp/db-backups

q() { psql "$DATABASE_URL" -X -At -v ON_ERROR_STOP=1 -c "$1"; }

echo "Source: Postgres $(psql "$SOURCE_DATABASE_URL" -X -At -c 'show server_version')"
echo "Target: Postgres $(q 'show server_version')"

if [ "$(q "select to_regclass('app.schema_migrations') is not null")" = t ]; then
  echo "The app schema is already there; not recreating it."
else
  echo "Creating the app schema …"
  # Same bookkeeping as migrate.mjs, so later migrations continue from here.
  {
    echo "create schema if not exists app;"
    echo "create table app.schema_migrations (name text primary key, applied_at timestamptz not null default now());"
    cat "$HERE/$BASELINE"
    echo "insert into app.schema_migrations (name) values ('$BASELINE');"
  } | psql "$DATABASE_URL" -X -q -v ON_ERROR_STOP=1 --single-transaction >/dev/null
fi

bash "$HERE/copy-from-supabase.sh" --dry-run
bash "$HERE/copy-from-supabase.sh"
echo "COPY JOB FINISHED"
