-- What a sale made, where the broker says so.
alter table app.trades add column realised numeric(18, 2);

-- The mix someone aims for, and the types of holdings they set themselves.
alter table app.money_settings add column allocation jsonb default '{"targets": {}, "types": {}}'::jsonb not null;
