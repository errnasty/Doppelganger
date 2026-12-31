-- Money moved between someone's own accounts: one payment in each account, and
-- each knows the other.
alter table app.transactions
    add constraint transactions_user_id_key unique (user_id, id),
    add column pair_id uuid,
    -- Its owner said it's no move between accounts, or that the other side isn't
    -- in the app. It isn't matched again.
    add column apart boolean default false not null,
    -- Checked at the end, so both sides can be written in one go.
    add constraint transactions_pair_fkey foreign key (user_id, pair_id)
        references app.transactions (user_id, id)
        on delete set null (pair_id) deferrable initially deferred;

create unique index transactions_pair_idx on app.transactions (pair_id) where pair_id is not null;

-- "transfer": the app wrote down the other side of a move it saw in one account.
alter table app.transactions drop constraint transactions_source_check;
alter table app.transactions add constraint transactions_source_check
    check (source in ('manual', 'email', 'file', 'transfer'));
