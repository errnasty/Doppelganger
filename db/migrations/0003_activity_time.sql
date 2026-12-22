-- Time spent, so skills have history to count from when they arrive.

-- Active minutes with one article or Directory item on one day. `day` is the
-- reader's own calendar day. item_id points at articles or directory_items
-- according to item_kind; it has no foreign key because the purge deletes read
-- articles after 30 days and the time spent on them must survive that. For the
-- same reason the folder and title are kept as they were at reading time.
create table app.reading_sessions (
    id uuid default gen_random_uuid() primary key,
    user_id uuid not null references app.profiles(id) on delete cascade,
    item_kind text not null check (item_kind in ('article', 'directory_item')),
    item_id uuid not null,
    day date not null,
    active_seconds integer not null check (active_seconds between 0 and 86400),
    title text not null,
    folder_name text,
    created_at timestamp with time zone default now() not null,
    updated_at timestamp with time zone default now() not null,
    unique (user_id, day, item_kind, item_id)
);

-- One row per flashcard answer. The card itself only keeps its latest state, so
-- without this neither how often nor how long someone reviewed is recoverable.
create table app.flashcard_reviews (
    id uuid default gen_random_uuid() primary key,
    user_id uuid not null references app.profiles(id) on delete cascade,
    card_id uuid references app.directory_flashcards(id) on delete set null,
    item_id uuid references app.directory_items(id) on delete set null,
    rating smallint not null check (rating between 1 and 4),
    duration_seconds integer check (duration_seconds between 0 and 86400),
    reviewed_at timestamp with time zone default now() not null
);
create index flashcard_reviews_user_idx on app.flashcard_reviews (user_id, reviewed_at);
create index flashcard_reviews_card_idx on app.flashcard_reviews (card_id);
create index flashcard_reviews_item_idx on app.flashcard_reviews (item_id);

alter table app.quiz_attempts
    add column duration_seconds integer check (duration_seconds between 0 and 86400);
