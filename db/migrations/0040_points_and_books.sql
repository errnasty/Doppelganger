-- Strength, Stamina and Knowledge now come from the same comparison as the rank,
-- with the middle adult at 50. A number kept before that is on the old scale (1)
-- and can't be set beside a new one (2). It stays, but is no longer compared.
alter table app.stat_snapshots add column scale smallint not null default 1;

-- Books someone reads or has read, in print, as an e-book or chapter by chapter.
create table app.books (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references app.profiles (id) on delete cascade,
    title text not null check (length(title) between 1 and 300),
    author text check (length(author) <= 200),
    -- Where it was found, when it wasn't typed in: Open Library's key and cover number.
    source_key text check (length(source_key) <= 100),
    cover_id bigint,
    status text not null check (status in ('reading', 'finished', 'want')),
    -- A web novel is counted in chapters, and may have no last one yet.
    unit text not null default 'pages' check (unit in ('pages', 'chapters')),
    total integer check (total between 1 and 100000),
    position integer not null default 0 check (position between 0 and 100000),
    started_on date,
    finished_on date,
    note text not null default '' check (length(note) <= 20000),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
create index books_user_idx on app.books (user_id, status, updated_at desc);
create unique index books_source_idx on app.books (user_id, source_key) where source_key is not null;

-- The cover, kept with the book so that it shows whether or not its source answers.
create table app.book_covers (
    book_id uuid primary key references app.books (id) on delete cascade,
    user_id uuid not null references app.profiles (id) on delete cascade,
    image bytea not null check (octet_length(image) <= 2000000),
    updated_at timestamptz not null default now()
);
create index book_covers_user_idx on app.book_covers (user_id);

-- Time spent in a book counts as reading like any other, with how many pages or
-- chapters that was.
alter table app.reading_sessions add column amount integer check (amount between 0 and 100000);
alter table app.reading_sessions drop constraint reading_sessions_item_kind_check;
alter table app.reading_sessions add constraint reading_sessions_item_kind_check
    check (item_kind in ('article', 'directory_item', 'brief', 'feeds', 'book'));
