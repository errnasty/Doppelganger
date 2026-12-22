-- What each holding was worth on each day IBKR reported, so one holding can be
-- followed over time. `holdings` only ever keeps the latest report.
create table app.holding_days (
    user_id uuid not null,
    account_id uuid not null,
    external_id text not null,
    day date not null,
    quantity numeric(24, 8) not null,
    price numeric(24, 8) not null,
    fx_to_account numeric(24, 10) not null,
    primary key (account_id, external_id, day),
    foreign key (user_id, account_id) references app.accounts (user_id, id) on delete cascade
);

insert into app.holding_days (user_id, account_id, external_id, day, quantity, price, fx_to_account)
select user_id, account_id, external_id, day, quantity, price, fx_to_account from app.holdings;
