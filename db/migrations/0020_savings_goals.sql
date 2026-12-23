-- Something to save for: a target, a day to reach it by if there is one, and how
-- far along it is. That's an account's whole balance, or an amount kept by hand.
create table app.savings_goals (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references app.profiles (id) on delete cascade,
    name text not null,
    currency text not null check (currency ~ '^[A-Z]{3}$'),
    target numeric(18, 2) not null check (target > 0),
    due date,
    account_id uuid,
    saved numeric(18, 2) not null default 0 check (saved >= 0),
    created_at timestamptz not null default now(),
    foreign key (user_id, account_id) references app.accounts (user_id, id) on delete set null (account_id)
);
create index savings_goals_user_idx on app.savings_goals (user_id);
create index savings_goals_account_idx on app.savings_goals (user_id, account_id) where account_id is not null;
