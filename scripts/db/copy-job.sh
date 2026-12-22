#!/usr/bin/env bash
# The Phase 0 copy as a one-off job inside Railway, because the Vitals Postgres has no
# public address. Runs as the `copy-job` service in the Vitals project:
#
#   source                 this repo, pinned to one commit
#   Dockerfile path        scripts/db/copy-job.Dockerfile
#   restart policy         NEVER
#   DATABASE_URL           ${{Postgres.DATABASE_URL}}
#   SOURCE_DATABASE_URL    the old web app's DATABASE_URL, entered by hand in Railway
#   COPY_SCOPE             own (default): only the person's own materials;
#                          all: every row, feed articles included
#   BACKUP_ONLY            optional: a new name, such as vitals_before_switch. Takes a
#                          safety copy under that name and stops.
#
# 1. Copies the whole target database to `vitals_before_move` on the same server and
#    compares row counts. This is the way back from the later, in-place Vitals move. It
#    does not protect against losing the server.
# 2. Without SOURCE_DATABASE_URL it stops there. Saving that variable redeploys the
#    service, which skips step 1 and goes on.
# 3. Creates the `app` schema (migration 0001) and runs copy-own-materials.sh, or
#    copy-from-supabase.sh when COPY_SCOPE is `all`.
#
# It only reads Supabase and only adds to the target. It refuses to run when the app
# tables already hold rows. Migration 0002, which drops tables, is a separate step.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BASELINE=0001_app_baseline.sql
SAFETY="${BACKUP_ONLY:-vitals_before_move}"
[[ "$SAFETY" =~ ^[a-z][a-z0-9_]{0,50}$ ]] || { echo "BACKUP_ONLY must be a plain lowercase name." >&2; exit 2; }
case "${COPY_SCOPE:-own}" in
  own) COPY=copy-own-materials.sh ;;
  all) COPY=copy-from-supabase.sh ;;
  *) echo "COPY_SCOPE must be own or all." >&2; exit 2 ;;
esac

: "${DATABASE_URL:?Set DATABASE_URL to the target Postgres}"
SAFETY_URL="$(sed -E "s#^([^:]+://[^/]+/)[^?]*#\1$SAFETY#" <<<"$DATABASE_URL")"

q() { psql "$DATABASE_URL" -X -At -v ON_ERROR_STOP=1 -c "$1"; }

counts() { # $1 = url; every table outside `app`, with its exact row count
  psql "$1" -X -At -v ON_ERROR_STOP=1 -c "
    select schemaname || '.' || tablename || ' ' ||
      (xpath('/row/n/text()', query_to_xml(
        format('select count(*) n from %I.%I', schemaname, tablename), false, true, '')))[1]
    from pg_tables where schemaname not in ('pg_catalog', 'information_schema', 'app') order by 1"
}

echo "Target: Postgres $(q 'show server_version')"
if [ "$(q "select count(*) from pg_database where datname = '$SAFETY'")" = 0 ]; then
  echo "Copying the target database to $SAFETY …"
  # Built under a temporary name, so a half-made copy is never mistaken for a good one.
  PARTIAL="${SAFETY}_partial"
  PARTIAL_URL="${SAFETY_URL/$SAFETY/$PARTIAL}"
  q "drop database if exists $PARTIAL"
  q "create database $PARTIAL"
  pg_dump "$DATABASE_URL" -Fc --no-owner --no-acl -f /tmp/target.dump
  pg_restore -d "$PARTIAL_URL" --no-owner --no-acl --exit-on-error /tmp/target.dump
  counts "$PARTIAL_URL" > /tmp/copy_counts
  counts "$DATABASE_URL" > /tmp/live_counts
  if ! diff /tmp/live_counts /tmp/copy_counts; then
    echo "The safety copy does not match (was a sync running?). Redeploy to retry." >&2
    exit 1
  fi
  q "alter database $PARTIAL rename to $SAFETY"
  sed 's/^/  ✓ /' /tmp/copy_counts
  echo "SAFETY COPY FINISHED"
else
  echo "$SAFETY already exists; keeping it."
fi

if [ -n "${BACKUP_ONLY:-}" ]; then
  echo "BACKUP_ONLY is set, so the copy job stops here."
  exit 0
fi
if [ -z "${SOURCE_DATABASE_URL:-}" ]; then
  echo "WAITING: save SOURCE_DATABASE_URL on this service to start the copy."
  exit 0
fi
# The value comes from the old web app's DATABASE_URL, pasted by hand: drop stray spaces
# and quotes, and the options that only its database driver understands.
SOURCE_DATABASE_URL="$(tr -d "[:space:]\"'" <<<"$SOURCE_DATABASE_URL")"
SOURCE_DATABASE_URL="${SOURCE_DATABASE_URL#DATABASE_URL=}"
SOURCE_DATABASE_URL="${SOURCE_DATABASE_URL%%\?*}"
# Supabase's transaction pooler (6543) cannot hold a snapshot or serve pg_dump; the same
# host's 5432 can.
SOURCE_DATABASE_URL="${SOURCE_DATABASE_URL/pooler.supabase.com:6543/pooler.supabase.com:5432}"
case "$SOURCE_DATABASE_URL" in
  *.supabase.com:* | *.supabase.co:*) SOURCE_DATABASE_URL="$SOURCE_DATABASE_URL?sslmode=require" ;;
esac
export SOURCE_DATABASE_URL
export BACKUP_DIR=/tmp/db-backups
echo "Source: Postgres $(psql "$SOURCE_DATABASE_URL" -X -At -v ON_ERROR_STOP=1 -c 'show server_version')"

if [ "$(q "select to_regclass('app.schema_migrations') is not null")" = t ]; then
  if [ "$(q 'select exists (select 1 from app.profiles)')" = t ]; then
    echo "The app tables already hold data; not touching them." >&2
    exit 1
  fi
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

# The live app still writes to Supabase, so counts can move mid-copy. The tables were
# empty when this run started, so starting them over is safe.
bash "$HERE/$COPY" || {
  echo "Trying once more from the start …"
  sleep 60
  bash "$HERE/$COPY" --replace
}
echo "COPY JOB FINISHED"
