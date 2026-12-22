-- The key someone's iPhone uses to deliver Apple Health. It can only add, never
-- read, and only its hash is kept: the key itself is shown once.
create table app.health_keys (
    user_id uuid primary key references app.profiles(id) on delete cascade,
    key_hash text not null unique,
    created_at timestamp with time zone default now() not null,
    last_at timestamp with time zone,
    -- Why the last delivery wasn't used, if it wasn't.
    last_problem text
);
