-- A kind of category for tithes: money given, kept apart from spending.
alter table app.categories drop constraint categories_kind_check;
alter table app.categories add constraint categories_kind_check
    check (kind in ('expense', 'income', 'transfer', 'giving'));

-- For everyone who already has categories. New people get both with the rest.
insert into app.categories (user_id, name, kind)
select distinct user_id, 'Tithes', 'giving' from app.categories
on conflict (user_id, lower(name)) do update set kind = 'giving';
insert into app.categories (user_id, name, kind)
select distinct user_id, 'Split with friends', 'expense' from app.categories
on conflict (user_id, lower(name)) do nothing;

-- Filed by the app's own rules and not looked at since, so it can be checked or undone.
alter table app.transactions add column filed_by_app boolean default false not null;
create index transactions_filed_idx on app.transactions (user_id) where filed_by_app;
