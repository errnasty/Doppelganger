-- One person's sign-in to Tiger Brokers. Separate from broker_connections,
-- which holds IBKR's report token, because someone may have both.
create table app.tiger_connections (
    user_id uuid primary key references app.profiles(id) on delete cascade,
    -- What Tiger calls this app for this person. Not a secret.
    client_id text not null,
    -- Sealed. Null until Tiger is signed in to, and again once Tiger signs them out.
    tokens_encrypted text,
    -- Sealed. A sign-in waiting to be approved on Tiger's own page.
    pending_encrypted text,
    last_sync_at timestamp with time zone,
    last_error text,
    -- What the last working update had to leave out.
    last_note text,
    created_at timestamp with time zone default now() not null
);
