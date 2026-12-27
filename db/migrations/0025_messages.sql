-- Messages to phones beside the evening check-in: the morning, the result of
-- an activity, and the week on Sundays.
alter table app.home_settings
    -- Minutes after midnight, in the person's own timezone. Null: none.
    add column morning_minutes smallint check (morning_minutes between 0 and 1439),
    add column training_result boolean default false not null,
    add column week_message boolean default false not null,
    -- When their watch was last asked for something new.
    add column watch_asked_at timestamp with time zone;

-- What has been dealt with, so that nothing is said twice and a day stays quiet.
create table app.push_messages (
    user_id uuid not null references app.profiles(id) on delete cascade,
    kind text not null check (kind in ('morning', 'activity', 'week', 'check-in')),
    -- The day it is about, or the activity.
    key text not null,
    day date not null,
    -- False when there was nothing worth saying.
    sent boolean not null,
    created_at timestamp with time zone default now() not null,
    primary key (user_id, kind, key)
);
