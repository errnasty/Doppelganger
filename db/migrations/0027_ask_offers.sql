-- What an answer offered to do and the charts it showed, kept with the conversation.
alter table app.ask_messages
  add column if not exists offers jsonb not null default '[]'::jsonb,
  add column if not exists charts jsonb not null default '[]'::jsonb;
