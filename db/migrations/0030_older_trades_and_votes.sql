-- How far back a broker's trades have been fetched, so that each earlier year is
-- asked for once. Null until any was.
alter table app.broker_connections add column trades_from date;

-- What someone thought of an answer in Ask, and what was wrong with it.
alter table app.ask_messages
    add column vote text check (vote in ('up', 'down')),
    add column vote_reason text check (vote_reason in ('wrong', 'missed', 'source', 'other'));
