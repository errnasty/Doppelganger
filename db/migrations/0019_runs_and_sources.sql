-- How each scheduled job's turn went (src/lib/jobs). A run holds `running_until`
-- while it works and keeps moving it on, so two copies of the app, or a run
-- started by hand, never do the same job at once, and a run that was cut off
-- lets go by itself. A turn that isn't `done` is tried again.
alter table app.job_runs
    add column done boolean not null default true,
    add column tries smallint not null default 0,
    add column retry_at timestamptz,
    add column run_id uuid,
    add column running_until timestamptz,
    add column started_at timestamptz,
    add column finished_at timestamptz,
    add column succeeded_at timestamptz,
    add column problem text;

-- The same payment can reach the app twice: in two emails, or in a bank's file or
-- by hand before its alert. 'here' is an alert whose payment was here already;
-- `transaction_id` is that payment, or the one a waiting alert may be about.
alter table app.email_ingest_log
    add column fingerprint text,
    add column transaction_id uuid references app.transactions (id) on delete set null,
    drop constraint email_ingest_log_status_check,
    add constraint email_ingest_log_status_check
        check (status in ('booked', 'waiting', 'ignored', 'dismissed', 'here'));
create index email_ingest_fingerprint_idx on app.email_ingest_log (user_id, fingerprint);
create index email_ingest_transaction_idx on app.email_ingest_log (transaction_id) where transaction_id is not null;

-- What Ask had to say about how it answered: another model, or something it couldn't read.
alter table app.ask_messages add column notes jsonb not null default '[]'::jsonb;
