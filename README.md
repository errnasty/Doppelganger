# Doppelgänger

> Formerly Second Brain. Doppelgänger is one installable app for three people:
> a character sheet (Strength, Stamina, Knowledge, and skills) with Body, Mind and
> Money behind it. This codebase is its web app; the Mind tab is everything
> described below. Phase 0 moved the data off Supabase into a shared Railway
> Postgres (`app` schema here, `vitals` schema for the Vitals engine); Supabase
> now handles sign-in only. See [docs/PHASE0.md](docs/PHASE0.md).
>
> For the whole app as it is now, read [docs/project-summary.md](docs/project-summary.md).

A self-hosted reading, research, and study system. It pulls your RSS feeds and
uploaded documents into one library, embeds everything for semantic search,
writes you a daily brief, and turns what you read into tasks, flashcards, and
spaced-repetition reviews.

Built on **Next.js 15** (App Router, React 19 + React Compiler), **Supabase**
(Postgres + `pgvector` + Auth), **Drizzle ORM**, **Tailwind + shadcn/ui**, and
the **Vercel AI SDK** with Anthropic / OpenRouter providers. Ships as a web app
(installable PWA).

**👉 Deploying? [DEPLOY.md](DEPLOY.md) is the step-by-step walkthrough** —
Supabase setup, then [Railway](DEPLOY.md#7-deploy-to-railway), plus GitHub
Actions cron.

---

## What it does

**Read**
- RSS/Atom ingestion with folder organisation, drag-and-drop, OPML import.
- Three-column reader: feed nav, virtualised article list, reader pane.
  Optimistic mark-as-read, star, unread/all/starred filters.
- On-demand full-text extraction via `@mozilla/readability`, cached to the DB.
- **Trending** — cross-feed corroboration scored against GDELT, Google News,
  Google Trends, and the HN search API, so the list can rank by what's actually
  being covered rather than by recency.
- Reader translation through a real MT engine (Lingva / MyMemory), not an LLM.
- Keyboard shortcuts throughout: `j`/`k` navigate, `m` mark, `s` star, `v` open
  original, `esc` close.

**Collect**
- Drag-and-drop upload for PDF, ePub, DOCX/PPTX/XLSX, Markdown, and TXT.
- Recursive ~1000-token chunker with overlap, written to `document_chunks`.
- **Directory** — one unified library view over articles and documents, with
  grouping, filtering, and tags.
- Auto-tagging and smart folder routing via structured LLM output.

**Think**
- **Today** — a daily brief that ranks what matters, remembers which stories it
  already told you about, and tracks reading progress through the day.
- **Ask** — chat over your library with threads and persistent memory, plus
  document-scoped Q&A.
- **Related Knowledge** — cosine-similarity sidebar across articles and docs.
- **Weekly synthesis**, **gaps** analysis, and **connections** surfacing.

**Study**
- **Study hub** (`/study`) — Overview, Tasks, Review, and Calendar in one place.
- Flashcards scheduled with **FSRS**.
- Curriculum and study-plan generation from your own material.
- Quizzes with saved attempts.

**Elsewhere**
- **MCP server** at `/api/mcp` — point Claude Desktop or mobile at your brain.
- Export, offline reading via service worker, invite-only signup, and a daily
  per-user AI token budget for multi-user self-hosting.

---

## Prerequisites

- **Node.js 22 LTS** — pinned in `.nvmrc`, and what the hosts build with.
  Minimum is 18.18 (Next 15).
- A **Supabase** project, for sign-in only.
- A **Postgres** with `pgvector` 0.7 or newer.
- An **Anthropic** API key (or an OpenRouter key — see below).
- An embeddings provider: **Voyage** (default), **OpenAI**, or **local**
  (`@xenova/transformers`, offline, no key).

> Anthropic ships no embeddings API. The default is Voyage `voyage-3-large`
> (1024 dims, matching the `pgvector` column). Switching providers requires
> re-embedding the whole library — vectors from different models are not
> comparable.

> `OPENROUTER_API_KEY` redirects background AI work through OpenRouter. Web
> search stays Anthropic-only.

## Quick start

```powershell
# 1. Install
npm install
copy .env.example .env.local     # then fill it in

# 2. Create the schema (any Postgres with pgvector >= 0.7)
npm run db:migrate

# 3. Run
npm run dev
```

## Scripts

| Command | Does |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` | Production build (`postbuild` stamps the service worker build id) |
| `npm run start` | Serve the production build |
| `npm run lint` | ESLint, zero-warnings gate |
| `npm test` | Vitest unit tests (via `scripts/vitest.mjs`) |
| `npm run test:e2e` | Playwright smoke suite |
| `npm run db:migrate` | Apply `db/migrations` to `DATABASE_URL` |
| `npm run db:studio` | Drizzle Studio |

## Layout

```
src/
  app/
    (app)/            # Authenticated routes: home, body, money, today, feeds,
                      # directory, documents, ask, study, search, settings…
    api/              # Route handlers: brief, ask, embeddings, cron, mcp,
                      # export, jobs, curriculum, weekly-synthesis, health…
    auth/callback/    # Magic-link / OAuth exchange
    login/ signup/    # Public auth pages
  modules/            # One folder per tab. A module may import shared code and
                      # another module's index.ts, nothing else (lint-enforced)
    home/ body/ money/
    mind/             # Reading, asking, studying: actions/ components/ db/ lib/
      lib/            # embeddings, feeds, srs, study, offline, activity
                      # (reading time)…
  components/         # Shared UI: shell/ (tabs, sidebar), settings/, ui/ (shadcn)
  lib/                # Shared code: ai/ (providers, models), db/ (client, shared
                      # tables), supabase/, auth, rate limits, flags
  middleware.ts       # Session refresh + auth gate
e2e/                  # Playwright; signed-in tests need E2E_DATABASE_URL (a local
                      # Postgres with pgvector) and `npm run build:e2e`
db/migrations/        # The schema (`app`), applied by scripts/db/migrate.mjs
supabase/             # The old Supabase schema, kept for the data copy
.github/workflows/    # ci, sync-feeds, trending, backfill-embeddings
```

## Hosting

**Railway**; settings are in [DEPLOY.md](DEPLOY.md). The app runs as a long-lived Node
server (`next start`), and the code assumes that rather than merely tolerating
it:

- Cron passes work to a **4-minute** budget instead of ~8 seconds, so a large
  feed list finishes a lap in one run and trending scores the whole library.
- Uploads are **20 MB** — there is no serverless body
  cap to duck under.
- The Daily Brief, quizzes and study plans use the **stronger model** with full
  output budgets; those were downgraded purely to fit a 10-second function.
- The database pool is sized for **one process** (`max: 10`), not for a fleet of
  functions each opening their own.

Work is still split into steps — brief sections, quiz batches,
translation chunks — but now for the reason that survives the host change:
results stream in as they land, and one failed step doesn't cost the rest.

A serverless host would still build this repo, but the timings above would not
hold and several features would time out.

Cron is **GitHub Actions** (`sync-feeds` every 2h, `trending` hourly),
authorised with a `CRON_SECRET` bearer token — free, inspectable, and portable
if the host ever changes.

`/api/health` is an unauthenticated liveness probe — it touches no database, and
is excluded from the middleware matcher so it answers `200` rather than
redirecting a cookieless prober to `/login`.

## Architecture notes

- **Drizzle over Prisma** — first-class `pgvector` column type, smaller bundle.
- **`postgres-js` over `node-pg`** — single connection, low overhead.
- **Supabase SSR pattern** — `middleware.ts` refreshes the session cookie on
  every request and forwards the verified user in a stripped-then-set header,
  so server components don't pay a second auth round-trip.
- **HNSW over IVFFlat** — faster cold queries, no `ANALYZE` seeding step.
- **CSP is built in `next.config.ts`** from `NEXT_PUBLIC_SUPABASE_URL`, which is
  why that variable must be present at **build** time, not just runtime.
- **Changelog is a shipping step.** User-facing changes prepend an entry to
  `src/data/changelog.ts`; the newest `id` drives the in-app "What's New" panel.
  See [CLAUDE.md](CLAUDE.md).
