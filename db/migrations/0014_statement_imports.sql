-- Past transactions read from a bank's own CSV file. Each file is one import,
-- kept so that it can be taken back whole: its transactions, the balance it set
-- and the card endings it taught the account.
create table app.statement_imports (
    id uuid default gen_random_uuid() primary key,
    user_id uuid not null,
    account_id uuid not null,
    balance_day date,
    endings text[] default '{}' not null,
    created_at timestamp with time zone default now() not null,
    foreign key (user_id, account_id) references app.accounts (user_id, id) on delete cascade
);
create index statement_imports_user_idx on app.statement_imports (user_id, created_at desc);

alter table app.transactions add column import_id uuid references app.statement_imports (id) on delete cascade;
create index transactions_import_idx on app.transactions (import_id) where import_id is not null;

alter table app.transactions drop constraint transactions_source_check;
alter table app.transactions add constraint transactions_source_check check (source in ('manual', 'email', 'file'));
