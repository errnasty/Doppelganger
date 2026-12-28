-- More or less than a category's usual budget, for one month only. The usual one
-- stays in categories.monthly_limit, and the month after goes by that again.
create table app.budget_changes (
    user_id uuid not null references app.profiles (id) on delete cascade,
    category_id uuid not null,
    month date not null check (extract(day from month) = 1),
    amount numeric(18, 2) not null check (amount <> 0),
    primary key (user_id, category_id, month),
    foreign key (user_id, category_id) references app.categories (user_id, id) on delete cascade
);
