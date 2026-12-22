-- Phase 1: drop the tables behind the features that were removed (Rabbithole,
-- ThinkTank, Books, the fast XP layer) and the desktop sync engine.
--
-- DESTRUCTIVE. Apply only after the data copy in docs/PHASE0.md has finished:
-- the copy refuses to run once these tables are gone from the target. The
-- Supabase database and the copy's backup file still hold every row.

-- Sync: deletions were logged for the desktop app. The other sync trigger keeps
-- updated_at correct, which the web app still relies on, so it stays under a
-- name that says what it does.
do $$
declare t record;
begin
  for t in
    select c.oid::regclass as rel
    from pg_trigger g
    join pg_class c on c.oid = g.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'app' and g.tgname = 'sync_tomb'
  loop
    execute format('drop trigger sync_tomb on %s', t.rel);
  end loop;
end $$;
drop function app.sync_record_tombstone();
drop table app.sync_tombstones;

drop table app.rabbithole_nodes;

drop table app.thinktank_saved;
drop table app.thinktank_concepts;
drop table app.thinktank_cards;
drop table app.thinktank_decks;

drop table app.xp_events;
drop table app.skills;
drop table app.player_profile;

-- Books become ordinary documents again: documents.full_text and the chunks
-- already hold the text, so they stay searchable and readable as text.
drop table app.book_highlights;
drop table app.book_reading_state;
drop table app.book_nav;
drop table app.book_chapters;
alter table app.document_chunks drop column chapter_index;

create or replace function app.touch_updated_at() returns trigger
    language plpgsql
    as $$
begin
  if (to_jsonb(new) - 'embedding' - 'updated_at' - 'trend_score' - 'cluster_id' - 'trend_scored_at')
     is distinct from
     (to_jsonb(old) - 'embedding' - 'updated_at' - 'trend_score' - 'cluster_id' - 'trend_scored_at') then
    new.updated_at = now();
  end if;
  return new;
end $$;

do $$
declare t record;
begin
  for t in
    select c.oid::regclass as rel
    from pg_trigger g
    join pg_class c on c.oid = g.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'app' and g.tgname = 'sync_touch'
  loop
    execute format('drop trigger sync_touch on %s', t.rel);
    execute format(
      'create trigger touch_updated_at before update on %s for each row execute function app.touch_updated_at()',
      t.rel);
  end loop;
end $$;
drop function app.sync_touch_updated_at();

-- Settings and metadata keys that only the removed features read.
update app.user_settings set settings = settings - 'bookReader' where settings ? 'bookReader';
update app.directory_items
   set metadata = metadata - 'skillId' - 'isBook' - 'chapterCount' - 'hasCover'
 where metadata ?| array['skillId', 'isBook', 'chapterCount', 'hasCover'];
