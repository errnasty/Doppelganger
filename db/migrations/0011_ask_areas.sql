-- The areas of someone's own data an answer looked at, shown under it again
-- when the chat is reopened.
alter table app.ask_messages add column if not exists areas jsonb not null default '[]'::jsonb;
