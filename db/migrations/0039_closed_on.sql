-- The day an account was closed. Its money counts until then and not after; the
-- history before it stays. For one closed already, the last day it had anything.
alter table app.accounts add column closed_on date;

update app.accounts a
set closed_on = least(
    current_date,
    1 + coalesce(
        greatest(
            (select max(b.day) from app.account_balances b where b.account_id = a.id),
            (select max(t.day) from app.transactions t where t.account_id = a.id)
        ),
        a.created_at::date
    )
)
where a.closed;
