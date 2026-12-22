-- What went wrong, for the person it happened to: Settings > Problems lists the
-- last 30 days. The same code is on their screen and in the server's log.
-- Messages are redacted before they get here (src/lib/problems/describe.ts).

create table app.problems (
    id uuid default gen_random_uuid() primary key,
    -- Null until the browser that saw a page fail says whose it was.
    user_id uuid references app.profiles(id) on delete cascade,
    at timestamp with time zone default now() not null,
    code text not null check (char_length(code) <= 40),
    place text not null check (char_length(place) <= 80),
    message text not null check (char_length(message) <= 500),
    detail text check (char_length(detail) <= 4000),
    screen text check (char_length(screen) <= 200),
    version text not null check (char_length(version) <= 40)
);
create index problems_user_idx on app.problems (user_id, at desc);
create index problems_code_idx on app.problems (code) where user_id is null;
