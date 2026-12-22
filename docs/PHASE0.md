# Phase 0 runbook: one Railway Postgres, Supabase for sign-in only

At the end of this, one sign-in reads your notes from the Railway Postgres, Vitals
reads and writes in the same database, and Supabase holds only logins.

```
Railway pgvector Postgres
├── public   extensions only: vector, pg_trgm, pgcrypto
├── app      Doppelgänger web app   (db/migrations, scripts/db/migrate.mjs)
└── vitals   Vitals engine          (Alembic, version table inside vitals)
```

Nothing below writes to the Supabase database or the old Vitals database. Both stay
as they are for two weeks as the way back.

## Shorter route: reuse the Vitals Postgres

Checked on 2026-12-22: the Vitals Postgres is version 18, already has `vector` 0.8
installed and offers `pg_trgm`, uses 71 MB of a 5 GB volume, and has no public address.
It can be the shared database itself, which replaces sections 1–3:

1. The one-off `copy-job` service (`scripts/db/copy-job.sh`) copies the Vitals database
   to `vitals_before_move` on the same server. Railway's manual volume backups need the
   Pro plan; this covers a bad move, not a lost server.
2. Saving `SOURCE_DATABASE_URL` on that service (the old web app's `DATABASE_URL`) makes
   it copy the person's own materials in with `scripts/db/copy-own-materials.sh`. That
   was decided on 2026-12-22: the feed articles are out of date and stay behind.
   `COPY_SCOPE=all` copies every row instead, as section 2 does. Either way it only adds
   the `app` schema; the Vitals tables are not touched.
3. Move Vitals' own tables from `public` to `vitals` in place, together with deploying
   the new Vitals code: `vitals db adopt-schema`, then `alembic upgrade head`. This one
   does change the live Vitals database; the way back is the copy from step 1.
4. Continue at section 4. The web app must join the Vitals Railway project, because the
   database is reachable only from there.

The live Supabase tables were compared with `0001_app_baseline.sql` the same day: no
column would be lost. The target only adds `rate_limits` and two `profiles` columns.

### Done on 2026-12-22

The shorter route was run on production, in the `vitals` Railway project:

- **Backups:** `vitals_before_move` and, just before the move, `vitals_before_switch`
  (`BACKUP_ONLY` on `copy-job`). Both sit on the same server as the live database.
- **Vitals:** `api` and `sync` run `claude/loving-rubin-x59y29`, pinned to one commit.
  All 22 tables moved to `vitals`; 88,176 rows re-keyed to the Supabase user id. The
  Supabase project signs with ES256, so the JWKS URL is enough. `api` listens on
  `PORT=8000` for the private address. The old `VITALS_AUTH_JWT_SECRET` is still set, for
  the way back; remove it from both services once the switch has settled.
- **Web app:** the `doppelganger` service, also pinned to one commit, runs
  `node scripts/db/migrate.mjs` before each deploy. `ALLOWED_EMAILS` and
  `VITALS_SERVICE_KEY` are references to the `api` service's values.
- **Way back for Vitals:** restore from `vitals_before_switch` and point both services at
  `claude/affectionate-allen-bkb5m8` again, with the two `VITALS_AUTH_*` URLs removed.
- The old 2nd-Brain (`grateful-wonder`) was not touched.

A pinned service ignores pushes: connect its source again with a newer commit to deploy.

## What you need

- `psql`, `pg_dump` and `pg_restore` at least as new as the **newest** server involved
  (check each with `psql "<url>" -c 'show server_version'`; as of December
  2026 Supabase runs 17 and the Vitals Postgres runs 18, so you need the version 18
  tools). If your laptop's are older, run them from a `postgres:18` container.
- The Supabase project **running**. A free project that has been paused must be
  restored from the Supabase dashboard first; sign-in is down until it is.
- Node 20 and `npm ci` in this repo; `uv sync` in `vitals/backend`.
- The public (proxy) URLs of the databases. From a laptop, use Railway's
  `DATABASE_PUBLIC_URL`. For Supabase, use the **direct** or **session pooler** URL
  (port 5432), never the transaction pooler (6543).

Shell variables used below:

```bash
export SUPABASE_DB=<Supabase direct/session URL>
export OLD_VITALS_DB=<current Vitals Postgres public URL>
export SHARED_DB=<new pgvector Postgres public URL>
```

## 1. Create the shared database (staging first)

1. In the Railway project that holds **Vitals**, add a Postgres from the **pgvector**
   template (the standard Postgres image has no `vector`), on Postgres **18** so the
   Vitals dump restores into the same version. Name it `postgres-shared`. Turn on backups.

   The web app and Vitals are in separate Railway projects, and private networking and
   `${{service.VARIABLE}}` references only work inside one project. Move the web app
   into the Vitals project (a new service from the same repo, then switch the domain),
   or give the web app the public proxy URL instead.
2. Check it:

   ```bash
   DATABASE_URL=$SHARED_DB node scripts/db/migrate.mjs check
   ```

   Both `vector` (0.7 or newer, for `halfvec`) and `pg_trgm` must show ✓.

Do steps 2–4 against a **staging** copy first: a second pgvector Postgres in a Railway
staging environment, with the same commands. Only when staging passes step 5's checks,
repeat against production.

## 2. Move 2nd-Brain's data (app schema)

For the person's own materials only, use `scripts/db/copy-own-materials.sh` with the same
two variables (`--dry-run` lists what moves and what stays). For every row:

```bash
DATABASE_URL=$SHARED_DB node scripts/db/migrate.mjs --to 0001  # creates app.*, old shape
SOURCE_DATABASE_URL=$SUPABASE_DB DATABASE_URL=$SHARED_DB \
  scripts/db/copy-from-supabase.sh --dry-run                   # schema diff + row counts
SOURCE_DATABASE_URL=$SUPABASE_DB DATABASE_URL=$SHARED_DB \
  scripts/db/copy-from-supabase.sh                             # backup, copy, compare
```

The dry run must show no "source columns with no home" lines. If it does, the live
Supabase schema has drifted from `db/migrations/0001_app_baseline.sql`: add the column
to `0001_app_baseline.sql`, recreate the shared database, and rerun. The copy keeps a
full backup in `./db-backups/` (git-ignored), loads everything in one transaction and
fails if any table's row count differs.

Only once the copy has passed, apply the rest:

```bash
DATABASE_URL=$SHARED_DB node scripts/db/migrate.mjs
```

> **0002 deletes data.** It drops the tables behind Rabbithole, ThinkTank, Books and XP.
> The backup in `./db-backups/` and the untouched Supabase database are the only copies
> left. Run it after the copy, never before: the copy needs the old tables to land in.

## 3. Move Vitals' data (vitals schema)

Pause the Vitals `sync` cron in Railway first, so nothing writes to the old database.

```bash
cd ../vitals/backend
OLD_DATABASE_URL=$OLD_VITALS_DB DATABASE_URL=$SHARED_DB scripts/move_to_shared_db.sh
```

It backs up the old database, restores it into the shared one, moves the tables into
`vitals`, runs `alembic upgrade head` and compares row counts.

## 4. Switch the services

**Doppelgänger web app** (Railway variables):

| Variable | Value |
|---|---|
| `DATABASE_URL` | `${{postgres-shared.DATABASE_URL}}` if it is in the same project, else the public proxy URL |
| `ALLOWED_EMAILS` | your email, plus the two invited ones when they join |
| `VITALS_API_URL` | the Vitals API's private address, `http://<service>.railway.internal:<port>`; the Body tab is hidden without it |
| `VITALS_SERVICE_KEY` | a new random value of 32+ characters, the same on the Vitals `api` service |
| `APP_ENCRYPTION_KEY` | a new random value of 32+ characters (`openssl rand -hex 32`); seals IBKR tokens |
| `INBOUND_EMAIL_ADDRESS`, `INBOUND_EMAIL_SECRET` | optional, for bank alerts; see `docs/money.md` |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | optional, for the evening reminder: a pair from `npx web-push generate-vapid-keys`, and the app's https address |
| `CRON_SECRET` | the same value as the `CRON_SECRET` secret in GitHub Actions; the reminder and the nightly snapshot need it |

`railway.json` is gone (Railway stops reading it on 2027-01-01). Before deploying this
code, set on the web service: healthcheck path `/api/health`, timeout 300 seconds,
restart on failure, 3 retries. The default build and start commands are right.

Keep `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and
`SUPABASE_SERVICE_ROLE_KEY`: sign-in and invite sign-up still use them.

**Vitals** `api` and `sync` services:

| Variable | Value |
|---|---|
| `DATABASE_URL` | `${{postgres-shared.DATABASE_URL}}` |
| `VITALS_AUTH_ISSUER` | `https://<project-ref>.supabase.co/auth/v1` |
| `VITALS_AUTH_JWKS_URL` | `https://<project-ref>.supabase.co/auth/v1/.well-known/jwks.json` |
| `VITALS_ALLOWED_EMAILS` | same list as `ALLOWED_EMAILS` |

Remove `VITALS_AUTH_JWT_SECRET`, unless the Supabase project still signs with the
legacy shared secret (Supabase dashboard → Project Settings → JWT Keys); then set it to
that secret instead of the JWKS URL. `vitals doctor` reports which path is active.

Redeploy both, then re-key your Garmin history to your Supabase id. Your Supabase
user id is in Supabase → Authentication → Users, or:
`psql $SHARED_DB -c "select id from app.profiles where email = 'you@example.com'"`.

```bash
DATABASE_URL=$SHARED_DB uv run vitals users rekey --email you@example.com --to-id <supabase id>
```

It does nothing if the ids already match. Unpause the `sync` cron.

## 5. Check

- [ ] Sign in to Doppelgänger: Today, a note, Ask and a flashcard review all work.
- [ ] A different, non-allowed Supabase account cannot get past the login page.
- [ ] `curl -H "Authorization: Bearer <Supabase access token>" https://<vitals-api>/auth/me`
      returns your Supabase id; the Vitals dashboard shows your history.
- [ ] The next `sync` cron run writes a `sync_run` row with `status=success`.
- [ ] `psql $SHARED_DB -c '\dn'` lists `app` and `vitals`; `public` holds no tables.
- [ ] The GitHub Actions crons (feeds, trending, embeddings) succeed on their next run.

**Done when** one sign-in reads your notes from Railway Postgres, and Supabase holds
only logins.

## Rolling back

Point `DATABASE_URL` back at the Supabase URL **and** set
`DATABASE_SEARCH_PATH=public` on the web app; point Vitals back at the old database
and `VITALS_DB_SCHEMA=public`. Neither old database was written to. Writes made in the
shared database after the switch are lost on rollback.

## After two weeks

Delete the old Vitals Postgres service and, in Supabase, the 2nd-Brain tables (or the
whole database). Uploaded ePub files from the old Books reader stay in Supabase Storage;
delete that bucket by hand if you do not want them. Keep the dumps in
`db-backups/` somewhere outside Railway.

## What changed in code

- `db/migrations/0001_app_baseline.sql`: the schema after Supabase migrations
  0001–0038, in `app`, without RLS policies or the `auth.users` trigger. New schema
  changes go in `db/migrations/`, applied by `node scripts/db/migrate.mjs`
  (`supabase/migrations/` is history).
- The app's connection sets `search_path=app,public`.
- A profile row is created on first sign-in, not by a database trigger.
- `ALLOWED_EMAILS` is checked in the middleware, in every server-side auth check and in
  invite sign-up.
- Vitals: `VITALS_DB_SCHEMA` (default `vitals`) on every connection and for Alembic's
  version table; extensions are always created in `public`; `vitals db adopt-schema`
  and `vitals users rekey` for the move.
