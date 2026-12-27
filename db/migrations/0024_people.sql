-- Who the owner has let in from Settings, beside the addresses in
-- ALLOWED_EMAILS, and who has signed up and is waiting to be.
create table app.people (
    email text primary key check (email = lower(btrim(email))),
    -- Null while they are waiting.
    let_in_at timestamp with time zone,
    created_at timestamp with time zone default now() not null
);
