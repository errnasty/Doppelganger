-- The conversation about the training plan, one for each week. `week` is its
-- Monday: a draft for the coming week begins that week's.
create table app.training_messages (
    id bigint generated always as identity primary key,
    user_id uuid not null references app.profiles (id) on delete cascade,
    week date not null,
    who text not null check (who in ('you', 'plan')),
    said text not null check (length(said) <= 4000),
    -- What the plan suggested, when it did, and what the app held back from it.
    changes jsonb,
    limits text[] not null default '{}',
    -- What became of the suggestion. Empty while it waits for an answer.
    outcome text check (outcome in ('used', 'kept', 'replaced'))
);
create index training_messages_user_idx on app.training_messages (user_id, week, id);

-- A suggestion that waits now begins the conversation. The version of the app
-- that is running while this is applied still reads training_suggestions, so a
-- later migration takes it away.
insert into app.training_messages (user_id, week, who, said, changes, limits)
select s.user_id, date_trunc('week', s.created_at at time zone p.timezone)::date, 'plan', left(s.answer, 4000), s.changes, s.limits
from app.training_suggestions s join app.profiles p on p.id = s.user_id;

-- What matters from the conversations of earlier weeks, in a few short notes,
-- and the last week that is in them.
alter table app.training_goals
    add column remembered text[] not null default '{}',
    add column remembered_to date;
