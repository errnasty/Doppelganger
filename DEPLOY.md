# Setting up and deploying

Doppelgänger is two services and one database on Railway, with Supabase for sign-in only.

```
Railway project
├── doppelganger   this repository            public address
├── api            the Vitals repository      private address, port 8000
├── sync           the Vitals repository      runs every 6 hours
└── Postgres       version 18 with pgvector
    ├── app        this app's tables          db/migrations, scripts/db/migrate.mjs
    └── vitals     the Vitals tables          Alembic
```

## On your own computer

You need Node 22 (`.nvmrc`), a Postgres with `pgvector` 0.7 or newer, and a Supabase project.

```bash
npm ci
cp .env.example .env.local   # each setting is explained there
npm run db:migrate
npm run dev
```

`npm run db:migrate -- check` says whether the database has the extensions it needs.

## Supabase (sign-in)

1. Create a project. Settings → API has the three values the app needs: the URL (with nothing after `.co`), the `anon` key
   and the `service_role` key.
2. Authentication → URL Configuration: set the Site URL to the app's address, and add `<address>/**` to the redirect URLs.
   Password-reset emails need this.
3. Authentication → Sign In / Up: turn off "Allow new users to sign up". The app creates accounts itself, for people with
   the invite code.

A free project is paused after a while without use, and sign-in stops with it.

## Railway

1. Add a Postgres from the pgvector template, then a service from this repository.
2. Settings → Deploy on that service: pre-deploy command `node scripts/db/migrate.mjs`, health check `/api/health` with 300
   seconds, restart on failure with 3 retries. The build and start commands are found by themselves.
3. Set the variables below, then Networking → Generate Domain. Set `PORT=8080` and give the domain the same port.

| Variable | Value |
|---|---|
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | from Supabase |
| `NEXT_PUBLIC_APP_URL` | the app's https address |
| `ALLOWED_EMAILS` | the owner, who can let others in under Settings → Account and change their AI model. Anyone after a comma may sign in too |
| `SIGNUP_INVITE_CODE` | the code new people type to create an account |
| `CRON_SECRET` | a random value; the timed jobs need it |
| `ANTHROPIC_API_KEY`, `OPENROUTER_API_KEY` | the AI services. OpenRouter is optional |
| `EMBEDDINGS_PROVIDER`, `VOYAGE_API_KEY` | `voyage` and its key |
| `VITALS_API_URL` | `http://api.railway.internal:8000`. Body is hidden without it |
| `VITALS_SERVICE_KEY` | a random value of 32 or more characters, the same on `api` |
| `APP_ENCRYPTION_KEY` | a random value of 32 or more characters. It seals broker tokens: change it and everyone connects again |
| `INBOUND_EMAIL_ADDRESS`, `INBOUND_EMAIL_SECRET` | for bank alerts, see [docs/money.md](docs/money.md) |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | for the evening reminder: `npx web-push generate-vapid-keys` |

Make a random value with `openssl rand -hex 32`. Never use the placeholder from `.env.example`, which anyone can read.

The `NEXT_PUBLIC_` values are built into the app, so changing one needs a new deploy and not only a restart.

**Vitals** (`api` and `sync`) needs the same `DATABASE_URL`, `VITALS_AUTH_ISSUER`
(`https://<project-ref>.supabase.co/auth/v1`), `VITALS_AUTH_JWKS_URL` (the issuer followed by `/.well-known/jwks.json`) and
`VITALS_ALLOWED_EMAILS`, where your own address is enough: the app vouches for whoever you let in. `api` also needs `PORT=8000` and `VITALS_SERVICE_KEY`. Its own repository explains the rest.

### Going live

The services can be pinned to one commit. A pinned service ignores pushes: connect its source again with the newer commit.
The migrations run before the new version starts, and a failed one leaves the old version running.

To go back, redeploy the version before in Railway. Migrations aren't undone, so write them so that the version before
still works. `0002` is the only one that deletes tables.

## Timed jobs

The app starts its own once `CRON_SECRET` is set. The list and the times are in `src/lib/jobs/turns.ts`. One run of a job
happens at a time, and one that doesn't finish is tried again. `SCHEDULED_JOBS=off` stops them.

The workflows in `.github/workflows` are buttons for running one by hand. They need two repository secrets: `CRON_SECRET`,
the same as on the server, and `APP_URL`, the full `https://` address.

## When something goes wrong

Settings → Problems explains most errors, and [docs/problems.md](docs/problems.md) how to read them.

- **"Application failed to respond":** the domain's port and `PORT` differ.
- **The browser can't reach Supabase:** `NEXT_PUBLIC_SUPABASE_URL` changed without a new deploy, or has a path after `.co`.
- **A workflow answers 401:** `CRON_SECRET` differs between Railway and GitHub. The answer's `diagnostic` says how.
  `receivedToken: "missing"` means that `APP_URL` redirects, which drops the secret: write the full `https://` address.
- **A workflow answers 301:** `APP_URL` is missing its `https://`.
- **A job didn't run:** Settings → Help → Connections shows the last time, and the server's log has `[jobs]` lines.
- **The build runs out of memory:** set `NODE_OPTIONS=--max-old-space-size=4096`.
- **Someone can't get in and the reset email doesn't arrive:** `node scripts/set-password.mjs <email> "<password>"`, with the
  Supabase values set.
