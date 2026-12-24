-- What friends owe of a payment one person made for all of them.
alter table app.transactions
    add column friends_part numeric(18, 2),
    -- Where that part counts until they pay it back, and what they pay back goes too.
    add column friends_category_id uuid,
    add constraint transactions_friends_part_check
        check (friends_part is null or (friends_part > 0 and friends_part <= -amount)),
    add constraint transactions_friends_category_fkey
        foreign key (user_id, friends_category_id) references app.categories (user_id, id)
        on delete set null (friends_category_id);

-- Payments as they count: a split one is two, its owner's share in its own
-- category and the friends' part in theirs. Both add up to what was paid.
create view app.payment_parts with (security_invoker = true) as
    select id, user_id, account_id, day, merchant, category_id,
           amount + coalesce(friends_part, 0) as amount, amount as paid, false as friends
    from app.transactions
    union all
    select id, user_id, account_id, day, merchant, friends_category_id,
           -friends_part, amount, true
    from app.transactions
    where friends_part is not null;
