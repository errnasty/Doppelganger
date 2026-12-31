-- The Daily Brief and the list of news are read as well, not only one article at a time.
alter table app.reading_sessions drop constraint reading_sessions_item_kind_check;
alter table app.reading_sessions add constraint reading_sessions_item_kind_check
    check (item_kind in ('article', 'directory_item', 'brief', 'feeds'));

-- The weeks someone opened the app, and which tabs, for whoever runs it. No
-- times and nothing of what they did there. `tabs` stays empty for someone who
-- doesn't want to be counted, and rows are deleted after twelve weeks.
create table app.visits (
    user_id uuid not null references app.profiles(id) on delete cascade,
    -- The Monday.
    week date not null,
    tabs text[] not null default '{}' check (tabs <@ array['home', 'body', 'mind', 'money', 'ask']),
    primary key (user_id, week)
);
