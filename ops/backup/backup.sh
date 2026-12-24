#!/usr/bin/env bash
# Saves a copy of the whole database in a private bucket, and proves it can be
# restored. How to get one back is in docs/backups.md.
#
# Nothing is ever deleted: a day's copy replaces last month's of the same day,
# and a month's last copy stays. So a job that stops can't use up the old ones.
#
# Needs DATABASE_URL, and the bucket's ENDPOINT, BUCKET, REGION, ACCESS_KEY_ID
# and SECRET_ACCESS_KEY.
set -Eeuo pipefail
umask 077

work=$(mktemp -d)
step="starting"

# What Settings → Connections shows. `turn` is only there because the table wants one.
record() {
  psql "$DATABASE_URL" -qX -v ON_ERROR_STOP=1 -v problem="$1" <<'SQL'
insert into app.job_runs as j (name, turn, done, started_at, finished_at, succeeded_at, problem)
values ('backup', now(), :'problem' = '', now(), now(), case when :'problem' = '' then now() end, nullif(:'problem', ''))
on conflict (name) do update set
  turn = excluded.turn, done = excluded.done, finished_at = excluded.finished_at,
  succeeded_at = coalesce(excluded.succeeded_at, j.succeeded_at), problem = excluded.problem;
SQL
}

finish() {
  local code=$?
  trap - EXIT
  pg_ctl -D "$work/try" -m immediate stop >/dev/null 2>&1 || true
  rm -rf "$work"
  if [ "$code" -ne 0 ]; then
    echo "The backup failed while $step."
    record "It failed while $step." || echo "That couldn't be recorded either."
  fi
  exit "$code"
}
trap finish EXIT

# The keys go in through a pipe, so they never show in the list of processes.
bucket() {
  local key=$1
  shift
  curl --config <(printf 'user = "%s:%s"\n' "$ACCESS_KEY_ID" "$SECRET_ACCESS_KEY") \
    --aws-sigv4 "aws:amz:$REGION:s3" --fail --silent --show-error \
    --retry 4 --retry-all-errors --max-time 900 "$@" "${ENDPOINT%/}/$BUCKET/$key"
}

for name in DATABASE_URL ENDPOINT BUCKET REGION ACCESS_KEY_ID SECRET_ACCESS_KEY; do
  [ -n "${!name:-}" ] || { step="looking for $name, which isn't set"; exit 1; }
done

step="copying the database"
pg_dump "$DATABASE_URL" --format=custom --no-owner --no-acl --file="$work/copy.dump"

step="trying to restore the copy"
initdb -D "$work/try" --auth=trust --username=postgres --encoding=UTF8 >/dev/null
pg_ctl -D "$work/try" -w -o "-c listen_addresses='' -k $work -c fsync=off" -l "$work/try.log" start >/dev/null
try=(--host="$work" --username=postgres --dbname=restored)
createdb --host="$work" --username=postgres restored
pg_restore "${try[@]}" --no-owner --no-acl --exit-on-error --single-transaction "$work/copy.dump"
tables=$(psql "${try[@]}" -qAtX -c "select count(*) from pg_tables where schemaname in ('app', 'vitals')")
people=$(psql "${try[@]}" -qAtX -c "select count(*) from app.profiles")
[ "$people" -gt 0 ] || { step="checking the copy, which has nobody in it"; exit 1; }
pg_ctl -D "$work/try" -m immediate stop >/dev/null

step="saving the copy"
sum=$(sha256sum <"$work/copy.dump")
for key in "daily/$(date -u +%d).dump" "monthly/$(date -u +%Y-%m).dump"; do
  bucket "$key" --upload-file "$work/copy.dump" >/dev/null
  bucket "$key" --output "$work/back.dump"
  [ "$(sha256sum <"$work/back.dump")" = "$sum" ] || { step="reading back $key, which came out different"; exit 1; }
  echo "Saved $key"
done

step="recording it"
record ""
echo "Done: $(du -h "$work/copy.dump" | cut -f1), $tables tables, restored and read back."
