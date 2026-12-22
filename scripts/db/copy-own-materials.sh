#!/usr/bin/env bash
# Copies only a person's own materials from the old 2nd-Brain database on Supabase
# (schema `public`) into the shared Postgres (schema `app`). Read-only on the source.
#
#   SOURCE_DATABASE_URL=<Supabase direct or session-pooler URL, port 5432> \
#   DATABASE_URL=<shared Postgres URL> \
#   scripts/db/copy-own-materials.sh [--dry-run] [--replace]
#
#   --dry-run   print what would be copied and what stays behind; copy nothing
#   --replace   empty the target tables it fills first (otherwise they must be empty)
#
# Copied: documents and their text, the Directory (folders, items, links, tasks,
# flashcards), tags, quizzes, Ask conversations, settings, and the list of feeds. Of the
# articles, only those starred, marked read-later, tagged or saved to the Directory.
# Everything else stays in Supabase, which this never changes.
#
# Works on the target before or after migration 0002. The source is read in one
# snapshot and the target is filled in one transaction, so it is all or nothing.
set -euo pipefail

DRY_RUN=0
REPLACE=0
for arg in "$@"; do
  case "$arg" in
    --dry-run) DRY_RUN=1 ;;
    --replace) REPLACE=1 ;;
    *) echo "unknown argument: $arg" >&2; exit 2 ;;
  esac
done

: "${SOURCE_DATABASE_URL:?Set SOURCE_DATABASE_URL to the Supabase database}"
: "${DATABASE_URL:?Set DATABASE_URL to the shared database}"
if [ "$SOURCE_DATABASE_URL" = "$DATABASE_URL" ]; then
  echo "SOURCE_DATABASE_URL and DATABASE_URL are the same database." >&2
  exit 1
fi

SRC="${SOURCE_SCHEMA:-public}"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

src() { psql "$SOURCE_DATABASE_URL" -X -At -v ON_ERROR_STOP=1 "$@"; }
dst() { psql "$DATABASE_URL" -X -At -v ON_ERROR_STOP=1 "$@"; }

KEPT="select a.id from \"$SRC\".articles a where a.starred or a.read_later
  or exists (select 1 from \"$SRC\".directory_items d where d.article_id = a.id)
  or exists (select 1 from \"$SRC\".item_tags t where t.item_kind = 'article' and t.item_id = a.id)"

# table|which rows, in an order that suits the foreign keys
TABLES="profiles|true
user_settings|true
folders|true
feeds|true
articles|id in ($KEPT)
article_embeddings|article_id in ($KEPT)
documents|true
document_chunks|true
directory_folders|true
directory_items|true
directory_links|true
directory_tasks|true
directory_flashcards|true
tags|true
item_tags|item_kind <> 'article' or item_id in ($KEPT)
quizzes|true
quiz_attempts|true
ask_threads|true
ask_messages|true
ask_memory|true"
TABLES="$(tr '\n' ' ' <<<"$TABLES" | sed -E 's/ ([a-z_]+)\|/\n\1|/g')"
NAMES="$(cut -d'|' -f1 <<<"$TABLES")"

cols() { # $1 = src|dst, $2 = schema
  "$1" -c "select table_name || '.' || column_name from information_schema.columns
    where table_schema = '$2' and is_generated = 'NEVER' order by 1"
}
cols src "$SRC" | sort > "$WORK/src_cols"
cols dst app | sort > "$WORK/dst_cols"
if [ ! -s "$WORK/dst_cols" ]; then
  echo "The target has no app tables. Run: node scripts/db/migrate.mjs" >&2
  exit 1
fi

# A source column without a home would be lost silently, so it stops the run.
# chapter_index belonged to the removed Books feature.
LOST="$(comm -23 "$WORK/src_cols" "$WORK/dst_cols" \
  | grep -E "^($(paste -sd'|' - <<<"$NAMES"))\." | grep -vx 'document_chunks.chapter_index' || true)"
if [ -n "$LOST" ]; then
  echo "Source columns with no home in the target:" >&2
  sed 's/^/  ✗ /' <<<"$LOST" >&2
  exit 1
fi

{
  echo "begin isolation level repeatable read read only;"
  while IFS='|' read -r t where; do
    c="$(comm -12 "$WORK/src_cols" "$WORK/dst_cols" | sed -n "s/^$t\\.\\(.*\\)/\"\\1\"/p" | paste -sd, -)"
    [ -n "$c" ] || { echo "$t is missing on one side." >&2; exit 1; }
    echo "$c" > "$WORK/$t.cols"
    if [ "$DRY_RUN" = 1 ]; then
      echo "select '$t', count(*) from \"$SRC\".\"$t\" where $where;"
    else
      echo "\\copy (select $c from \"$SRC\".\"$t\" where $where) to '$WORK/$t.data'"
    fi
  done <<<"$TABLES"
  echo "commit;"
} > "$WORK/read.sql"

if [ "$DRY_RUN" = 1 ]; then
  echo "Would copy:"
  src -q -F' ' -f "$WORK/read.sql" | awk 'NF == 2 {printf "  %-28s %8s\n", $1, $2}'
  echo "Stays in Supabase:"
  LEFT="$(cut -d. -f1 "$WORK/src_cols" | sort -u | grep -vxF "$NAMES" || true)"
  sed 's/^/  · /' <<<"$LEFT"
  exit 0
fi

EXISTING="$(while read -r t; do
  [ "$(dst -c "select exists (select 1 from app.\"$t\")")" = t ] && echo "$t"
done <<<"$NAMES" || true)"
if [ -n "$EXISTING" ] && [ "$REPLACE" = 0 ]; then
  echo "These target tables already hold rows (use --replace to empty them first):" >&2
  echo "$EXISTING" >&2
  exit 1
fi

echo "Reading from Supabase …"
src -q -f "$WORK/read.sql" > "$WORK/read.log"

echo "Writing to app (one transaction) …"
{
  # Foreign keys and the updated_at triggers stay quiet while loading. The check below
  # looks for broken references itself.
  echo "set session_replication_role = replica;"
  if [ "$REPLACE" = 1 ]; then
    while read -r t; do echo "delete from app.\"$t\";"; done <<<"$NAMES"
  fi
  while read -r t; do
    echo "\\copy app.\"$t\" ($(cat "$WORK/$t.cols")) from '$WORK/$t.data'"
  done <<<"$NAMES"
  # A feed that answers "nothing new since last time" would stay empty for good, because
  # its articles were left behind. Forgetting the last visit makes it fetch afresh.
  echo "update app.feeds set etag = null, last_modified = null, last_fetched_at = null, last_error = null;"
  # Trending groups stay behind and are worked out again.
  echo "update app.articles set cluster_id = null, trend_score = 0, trend_scored_at = null;"
  cat <<'SQL'
do $$
declare r record; n bigint;
begin
  for r in
    select c.conrelid::regclass as child, c.confrelid::regclass as parent, a.attname as col, b.attname as ref
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    join pg_attribute b on b.attrelid = c.confrelid and b.attnum = c.confkey[1]
    where c.contype = 'f' and c.connamespace = 'app'::regnamespace and array_length(c.conkey, 1) = 1
  loop
    execute format('select count(*) from %s x where x.%I is not null and not exists (select 1 from %s y where y.%I = x.%I)',
      r.child, r.col, r.parent, r.ref, r.col) into n;
    if n > 0 then
      raise exception '% rows in % point at a missing % (%)', n, r.child, r.parent, r.col;
    end if;
  end loop;
end $$;
SQL
} > "$WORK/write.sql"
dst -q --single-transaction -f "$WORK/write.sql" > "$WORK/write.log"

echo "Comparing …"
BAD=0
while read -r t; do
  # COPY's text format writes one line per row; line breaks in the data are escaped.
  a="$(wc -l < "$WORK/$t.data")"
  b="$(dst -c "select count(*) from app.\"$t\"")"
  if [ "$a" = "$b" ]; then m="✓"; else m="✗"; BAD=1; fi
  printf '  %s %-28s %8s %8s\n' "$m" "$t" "$a" "$b"
done <<<"$NAMES"
[ "$BAD" = 0 ] || { echo "Row counts differ." >&2; exit 1; }
echo "Done. Supabase is unchanged and still holds everything."
