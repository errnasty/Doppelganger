-- What someone says a holding cost, for when neither the broker's report nor
-- its trades can tell. Trades after `day` move it on from there. Kept apart from
-- `holdings`, which every report replaces.
create table app.holding_costs (
    user_id uuid not null,
    account_id uuid not null,
    external_id text not null,
    day date not null,
    quantity numeric(24, 8) not null,
    average numeric(24, 8) not null,
    primary key (account_id, external_id),
    foreign key (user_id, account_id) references app.accounts (user_id, id) on delete cascade
);
