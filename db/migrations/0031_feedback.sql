-- What people report or suggest from inside the app, and what became of it.
create table app.feedback (
    id uuid default gen_random_uuid() primary key,
    user_id uuid not null references app.profiles(id) on delete cascade,
    at timestamp with time zone default now() not null,
    kind text not null check (kind in ('bug', 'idea')),
    said text not null check (char_length(said) between 1 and 4000),
    -- Added by the app: where they were, on what, and what had just gone wrong.
    screen text check (char_length(screen) <= 200),
    device text check (char_length(device) <= 300),
    version text not null check (char_length(version) <= 40),
    problems jsonb default '[]'::jsonb not null,
    picture bytea check (octet_length(picture) <= 2000000),
    state text default 'new' not null check (state in ('new', 'planned', 'done', 'declined')),
    reply text check (char_length(reply) <= 1000),
    answered_at timestamp with time zone
);
create index feedback_user_idx on app.feedback (user_id, at desc);
create index feedback_open_idx on app.feedback (at desc) where state in ('new', 'planned');

-- A key that can read and answer reports, and nothing else. Only its hash is kept.
create table app.feedback_keys (
    user_id uuid primary key references app.profiles(id) on delete cascade,
    key_hash text not null unique,
    created_at timestamp with time zone default now() not null,
    last_at timestamp with time zone
);
