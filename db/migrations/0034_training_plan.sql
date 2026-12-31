-- What someone trains for, besides the race that Body's own settings hold, and
-- how they can train. `outline` is the weeks up to it, one line each.
create table app.training_goals (
    user_id uuid primary key references app.profiles (id) on delete cascade,
    ippt_target smallint check (ippt_target between 51 and 100),
    ippt_date date,
    ippt_age smallint check (ippt_age between 16 and 60),
    push_ups smallint check (push_ups between 0 and 200),
    sit_ups smallint check (sit_ups between 0 and 200),
    run_s smallint check (run_s between 300 and 3600),
    notes text not null default '' check (length(notes) <= 8000),
    -- Days they can train, from 0 for Monday.
    days smallint[] not null default '{0,1,2,3,4,5,6}',
    longest_minutes smallint not null default 60 check (longest_minutes between 10 and 240),
    equipment text not null default '' check (length(equipment) <= 300),
    outline jsonb not null default '[]',
    -- The Monday of the last week that was drafted without being asked for, and
    -- the last day the plan was looked over.
    drafted_for date,
    checked_on date,
    -- Garmin's runs when it was last looked over, to notice one that moved.
    garmin_seen jsonb not null default '{}',
    -- Workouts sent to their watch. Garmin's calendar tells of them too, and they aren't its own.
    watch_ids text[] not null default '{}',
    -- Empty until they say what they train for. Only then is a week drafted for them.
    saved_at timestamptz
);

-- The sessions the plan adds around Garmin's own, one a day at most.
create table app.training_sessions (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references app.profiles (id) on delete cascade,
    day date not null,
    kind text not null check (kind in ('gym', 'home', 'run')),
    title text not null,
    minutes smallint not null,
    exercises jsonb not null default '[]',
    -- Garmin's number for the copy on their watch, and what it said, to know when it's out of date.
    watch_id text,
    watch_said text,
    created_at timestamptz not null default now(),
    unique (user_id, day)
);

-- A change suggested without being asked for, until it's used or turned down.
create table app.training_suggestions (
    user_id uuid primary key references app.profiles (id) on delete cascade,
    answer text not null,
    changes jsonb not null,
    limits text[] not null default '{}',
    created_at timestamptz not null default now()
);
