-- What OpenRouter charged, by the hour and by what it was for. The whole app
-- pays with one key, so nobody's name is on it.
create table app.ai_spend (
    hour timestamp with time zone not null check (hour = date_trunc('hour', hour, 'UTC')),
    use text not null check (use in ('ask', 'brief', 'other')),
    -- How many questions these charges answered.
    questions integer not null default 0,
    input_tokens bigint not null default 0,
    output_tokens bigint not null default 0,
    -- In US dollars. One answer costs a small part of a cent.
    cost numeric(14, 9) not null default 0,
    primary key (hour, use)
);
