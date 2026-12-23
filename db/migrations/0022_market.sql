-- What Yahoo Finance said about a stock or fund: its price, its past prices and
-- its dividends. Public facts about a symbol, the same for everyone, so there
-- is no owner here and nothing about who holds it.
create table app.market_data (
    -- As the broker writes them. The same symbol can be two listings in two currencies.
    symbol text not null,
    currency text not null,
    -- Null when nothing there matched.
    data jsonb,
    checked_at timestamp with time zone not null,
    primary key (symbol, currency)
);
