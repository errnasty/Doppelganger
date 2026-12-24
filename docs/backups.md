# Backups

Everything is in one Postgres database: notes, health history and money, in the `app` and `vitals` schemas. A Railway
job, `backup`, copies all of it every night into a private Railway bucket. The code is in `ops/backup`.

## What it keeps

| In the bucket | Kept |
|---|---|
| `daily/01.dump` to `daily/31.dump`, by day of the month | about a month, until the same day comes round |
| `monthly/2026-12.dump` | for good; the last copy made in that month |

The job never deletes anything, so if it stops, the old copies stay.

A copy only counts once the job has restored it into an empty database, saved it, read it back and found it unchanged.
Settings → Help → Connections shows the last good one to the first address in `ALLOWED_EMAILS`, and says so when a
night fails or is missed.

## What it doesn't cover

- **Losing the Railway account.** The bucket is in the same account as the app. Keep a copy elsewhere now and then: a file
  from the bucket, or Settings → Backup and reset → Download everything (readable, but the app can't restore from it).
- **Sign-in and uploaded files**, which are in Supabase, and **the keys** in Railway's variables. Without
  `APP_ENCRYPTION_KEY` the saved broker and Garmin connections can't be read, and have to be made again.
- **Changes since the last night.**

## Setting it up

A bucket, and a service built from this repository with these variables. The schedule is `43 19 * * *` (UTC), and it
restarts never.

| Variable | Value |
|---|---|
| `RAILWAY_DOCKERFILE_PATH` | `ops/backup/Dockerfile` |
| `DATABASE_URL` | the Postgres service's private address |
| `ENDPOINT`, `BUCKET`, `REGION`, `ACCESS_KEY_ID`, `SECRET_ACCESS_KEY` | the bucket's own, as references |

When the database moves to a newer Postgres, change the version in `ops/backup/Dockerfile` first.

## Getting a copy back

Restore into a new database, never over the live one.

1. Create a second Postgres service in Railway, of the same version or newer.
2. Download the file you want from the bucket.
3. `pg_restore --dbname="<the new database's address>" --no-owner --no-acl --exit-on-error --single-transaction 24.dump`
4. Look at it: `select count(*) from app.profiles`, and the newest rows of whatever was lost.
5. Point `DATABASE_URL` of the app and of the Vitals services at the new database, and redeploy them.
