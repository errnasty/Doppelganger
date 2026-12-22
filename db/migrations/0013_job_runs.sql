-- Which turn of each scheduled job was last taken, so that every turn runs once
-- whatever restarts in between (src/lib/jobs).
create table app.job_runs (
    name text primary key,
    turn timestamptz not null
);
