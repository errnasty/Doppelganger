-- Home shows money amounts only to those who asked for them.
alter table app.home_settings add column show_amounts boolean default false not null;
