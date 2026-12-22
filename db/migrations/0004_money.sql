-- The Money tab. Every row carries its owner, and the composite foreign keys
-- mean a transaction can never point at another person's account or category.

-- Whose "today" it is, for dates typed or counted on the server.
alter table app.profiles add column timezone text default 'Asia/Singapore' not null;

create table app.money_settings (
    user_id uuid primary key references app.profiles(id) on delete cascade,
    currency text default 'SGD' not null check (currency ~ '^[A-Z]{3}$'),
    -- Optional setup steps this person chose not to do: 'alerts', 'broker'.
    skipped text[] default '{}' not null
);

-- Balances are signed: what is owed on a card or loan is negative.
create table app.accounts (
    id uuid default gen_random_uuid() primary key,
    user_id uuid not null references app.profiles(id) on delete cascade,
    name text not null,
    kind text not null check (kind in ('cash', 'card', 'investment', 'loan')),
    currency text not null check (currency ~ '^[A-Z]{3}$'),
    -- Endings of the card and account numbers bank alerts mention.
    last4 text[] default '{}' not null,
    -- Set on accounts the IBKR sync keeps.
    broker_account_id text,
    closed boolean default false not null,
    created_at timestamp with time zone default now() not null,
    unique (user_id, id),
    unique (user_id, broker_account_id)
);

-- Known balances only: the ones a person set, and a broker's daily values.
-- Every day in between is worked out from the transactions.
create table app.account_balances (
    user_id uuid not null,
    account_id uuid not null,
    day date not null,
    balance numeric(18, 2) not null,
    set_at timestamp with time zone default now() not null,
    primary key (account_id, day),
    foreign key (user_id, account_id) references app.accounts (user_id, id) on delete cascade
);

create table app.categories (
    id uuid default gen_random_uuid() primary key,
    user_id uuid not null references app.profiles(id) on delete cascade,
    name text not null,
    -- Transfers move money between someone's own accounts; they are neither
    -- income nor spending.
    kind text not null check (kind in ('expense', 'income', 'transfer')),
    monthly_limit numeric(18, 2) check (monthly_limit > 0),
    unique (user_id, id)
);
create unique index categories_name_idx on app.categories (user_id, lower(name));

create table app.transactions (
    id uuid default gen_random_uuid() primary key,
    user_id uuid not null references app.profiles(id) on delete cascade,
    account_id uuid not null,
    day date not null,
    -- In the account's currency. Negative is money out.
    amount numeric(18, 2) not null,
    -- What was charged, when that was in another currency.
    original_amount numeric(18, 2),
    original_currency text,
    -- As the bank wrote it, and the name shown instead of it.
    description text not null,
    merchant text not null,
    category_id uuid,
    note text,
    source text not null check (source in ('manual', 'email')),
    external_id text,
    needs_review boolean default false not null,
    created_at timestamp with time zone default now() not null,
    foreign key (user_id, account_id) references app.accounts (user_id, id) on delete cascade,
    foreign key (user_id, category_id) references app.categories (user_id, id)
        on delete set null (category_id),
    unique (user_id, external_id)
);
create index transactions_user_day_idx on app.transactions (user_id, day desc, created_at desc);
create index transactions_account_idx on app.transactions (account_id, day);
create index transactions_review_idx on app.transactions (user_id) where needs_review;

-- "When the bank's text contains this, name it that and file it there."
create table app.rules (
    id uuid default gen_random_uuid() primary key,
    user_id uuid not null references app.profiles(id) on delete cascade,
    contains text not null check (length(contains) >= 2),
    merchant text,
    category_id uuid,
    created_at timestamp with time zone default now() not null,
    foreign key (user_id, category_id) references app.categories (user_id, id) on delete cascade,
    check (merchant is not null or category_id is not null)
);
create unique index rules_contains_idx on app.rules (user_id, lower(contains));

-- One private forwarding address per person. gmail_code is the confirmation
-- code Google mails to a new forwarding address, shown during setup.
create table app.inbound_addresses (
    user_id uuid primary key references app.profiles(id) on delete cascade,
    token text not null unique,
    gmail_code text,
    last_received_at timestamp with time zone
);

-- One row per forwarded email. A 'waiting' one is not in any balance until its
-- owner says which account it belongs to.
create table app.email_ingest_log (
    id uuid default gen_random_uuid() primary key,
    user_id uuid not null references app.profiles(id) on delete cascade,
    message_id text not null,
    sender text not null,
    subject text not null,
    status text not null check (status in ('booked', 'waiting', 'ignored', 'dismissed')),
    -- What was read from it, and the text itself while a person may need it.
    parsed jsonb,
    excerpt text,
    received_at timestamp with time zone default now() not null,
    unique (user_id, message_id)
);
create index email_ingest_waiting_idx on app.email_ingest_log (user_id) where status = 'waiting';

create table app.broker_connections (
    user_id uuid primary key references app.profiles(id) on delete cascade,
    token_encrypted text not null,
    query_id text not null,
    expires_on date not null,
    last_sync_at timestamp with time zone,
    last_error text,
    created_at timestamp with time zone default now() not null
);

-- What is held now; replaced on every sync.
create table app.holdings (
    user_id uuid not null,
    account_id uuid not null,
    external_id text not null,
    symbol text not null,
    name text not null,
    currency text not null,
    quantity numeric(24, 8) not null,
    price numeric(24, 8) not null,
    value numeric(18, 2) not null,
    cost numeric(18, 2),
    fx_to_account numeric(24, 10) not null,
    day date not null,
    primary key (account_id, external_id),
    foreign key (user_id, account_id) references app.accounts (user_id, id) on delete cascade
);

create table app.trades (
    user_id uuid not null,
    account_id uuid not null,
    external_id text not null,
    day date not null,
    symbol text not null,
    name text not null,
    side text not null check (side in ('buy', 'sell')),
    quantity numeric(24, 8) not null,
    price numeric(24, 8) not null,
    fee numeric(18, 2) default 0 not null,
    currency text not null,
    primary key (account_id, external_id),
    foreign key (user_id, account_id) references app.accounts (user_id, id) on delete cascade
);
create index trades_user_day_idx on app.trades (user_id, day desc);

-- Money in and out of a broker account, in the account's currency.
create table app.investment_flows (
    user_id uuid not null,
    account_id uuid not null,
    external_id text not null,
    day date not null,
    kind text not null check (kind in ('deposit', 'dividend', 'interest', 'tax', 'fee')),
    amount numeric(18, 2) not null,
    description text not null,
    primary key (account_id, external_id),
    foreign key (user_id, account_id) references app.accounts (user_id, id) on delete cascade
);

-- European Central Bank reference rates: units of a currency per euro.
create table app.fx_rates (
    currency text not null,
    day date not null,
    per_euro numeric(24, 10) not null check (per_euro > 0),
    primary key (currency, day)
);
