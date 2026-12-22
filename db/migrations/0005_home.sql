-- Home: skills and their hours, the evening check-in, daily stats and reminders.

create table app.home_settings (
    user_id uuid primary key references app.profiles(id) on delete cascade,
    -- When the first run was finished (or skipped).
    set_up_at timestamp with time zone,
    setup_list_hidden boolean default false not null,
    -- Minutes after midnight, in the person's own timezone. Null: no reminder.
    reminder_minutes smallint check (reminder_minutes between 0 and 1439),
    last_reminded_on date
);

create table app.mastery_skills (
    id uuid default gen_random_uuid() primary key,
    user_id uuid not null references app.profiles(id) on delete cascade,
    name text not null check (name <> ''),
    -- Stopped skills keep their hours and come back if the name is added again.
    archived boolean default false not null,
    created_at timestamp with time zone default now() not null,
    unique (user_id, id)
);
create unique index mastery_skills_user_name_key on app.mastery_skills (user_id, lower(name));

-- Where a skill's hours come from. None means "I'll log it".
create table app.skill_sources (
    id uuid default gen_random_uuid() primary key,
    user_id uuid not null,
    skill_id uuid not null,
    -- A kind of Garmin activity (lib/activities.ts), or a Mind tag.
    activity text,
    tag_id uuid references app.tags(id) on delete cascade,
    foreign key (user_id, skill_id) references app.mastery_skills(user_id, id) on delete cascade,
    check ((activity is null) <> (tag_id is null)),
    unique (skill_id, activity),
    unique (skill_id, tag_id)
);

create table app.skill_checkins (
    user_id uuid not null,
    skill_id uuid not null,
    day date not null,
    detected_minutes smallint default 0 not null check (detected_minutes between 0 and 480),
    minutes smallint default 0 not null check (minutes between 0 and 480),
    -- Set by hand: detection never changes `minutes` again.
    corrected boolean default false not null,
    confirmed boolean default false not null,
    updated_at timestamp with time zone default now() not null,
    primary key (skill_id, day),
    foreign key (user_id, skill_id) references app.mastery_skills(user_id, id) on delete cascade
);
create index skill_checkins_user_day_idx on app.skill_checkins (user_id, day);

-- One row per person and day. A stat is null while it is still calibrating.
create table app.stat_snapshots (
    user_id uuid not null references app.profiles(id) on delete cascade,
    day date not null,
    strength smallint check (strength between 0 and 100),
    stamina smallint check (stamina between 0 and 100),
    knowledge smallint check (knowledge between 0 and 100),
    primary key (user_id, day)
);

create table app.level_events (
    id uuid default gen_random_uuid() primary key,
    user_id uuid not null,
    skill_id uuid not null,
    level smallint not null check (level between 1 and 100),
    day date not null,
    seen boolean default false not null,
    foreign key (user_id, skill_id) references app.mastery_skills(user_id, id) on delete cascade,
    unique (skill_id, level)
);
create index level_events_user_idx on app.level_events (user_id, day);

create table app.push_subscriptions (
    endpoint text primary key,
    user_id uuid not null references app.profiles(id) on delete cascade,
    p256dh text not null,
    auth text not null,
    created_at timestamp with time zone default now() not null
);
create index push_subscriptions_user_idx on app.push_subscriptions (user_id);
