# Doppelgänger: project summary

What the app is for, what it does and how it is built, as of 23 December 2026.

## In short

Doppelgänger is one private web app that brings a person's training, reading and money together and shows how
they are coming along. It draws them as a character, their "double", with three stats from 0 to 100 (Strength, Stamina
and Knowledge) and a level for each skill they practise.

| | |
|---|---|
| **For** | Three people. Only invited email addresses can sign in, and nobody sees anyone else's data |
| **Runs on** | Phone and computer, as a website that can be added to the home screen |
| **Tabs** | Home, Body, Mind, Money and Ask |
| **Built from** | A web app in TypeScript, a health engine in Python called Vitals, and one shared database |
| **Hosted on** | Railway. Supabase handles sign-in only |
| **Live at** | https://doppelganger-production.up.railway.app |

## Why it exists

Training, notes and money usually sit in separate apps that know nothing about each other. Doppelgänger puts them in
one place and is built around a few ideas:

- **The app does the counting.** Watch activities, reading time and flashcard reviews become skill hours without a
  timer. In the evening you confirm the day in about ten seconds.
- **Home says what to do next.** It shows one suggestion at a time, chosen by fixed rules rather than by an AI.
- **Honest numbers.** A stat with too little data behind it says it is still calibrating instead of showing a score.
- **Progress without guilt.** There are levels and ranks, but no streaks to keep alive.
- **Private by default.** Money amounts on Home stay hidden until you ask for them.

## What it does

### Home

- **Your double:** a chart of the three stats, with a dashed outline of where you were 90 days ago.
- **World rank:** an estimate of where you stand among the world's adults, from published studies, with a badge from
  Bronze to the Sun ([how](world-rank.md)).
- **One suggestion**, with "Something else" to see the next one.
- **Today:** readiness, flashcards due, money left to spend and payments to sort.
- **Investment cards**, for whoever adds them: the return over 12 months, what moved most at the last close, and the allocation.
- **Daily result:** how investments moved at the last market close, and today's spending against your budgets.
- **Next levels:** the time left to each skill's next level, at your recent pace.
- **More, if you add it:** a short version of the Daily Brief, up to eight shortcuts, budgets, what you were reading, tasks from
  your notes and your latest activities. **Edit Home** chooses what shows and in which order.
- **Check-in:** the day's hours, already filled in, with an optional evening reminder. Messages to your phone can also say how the morning looks, how a workout went and how the week was, two a day at most. You can correct the last seven days.
- **Your year:** the triangle on 1 January against now, distance, best lifts, hours per skill, reading, and money for the months it knows. Home links to it from 20 December to 15 January, and Your week always does.
- **By time of day:** from 6pm, Home puts spending first and makes **Check in** its main button.
- **Your day:** any date on one page: sleep, training, practice, reading and spending, each as its own tab has it.
- **Your week:** a review on Sundays and Mondays. **Patterns** compares your own days, such as how long you sleep
  after training, and only says what holds up against chance.

### Body

- **Today:** how recovered you are, and what is behind it.
- **Strength and Stamina:** what each score is made of, and its history.
- **Muscles trained:** a figure with the parts of the body that got work in the last 14 days, and the sets for each.
- **Activities:** every run, ride and session. Open one for its route, laps, heart rate, pace and zones, or for the muscles a gym session worked.
- **Race plan:** the days left to your race, this week's running against your plan or your usual week, and whether Garmin's prediction is on its way to your goal time.
- **Plan:** Garmin's runs, with gym, home and extra running sessions made around them by the AI for your race, your IPPT and
  anything else you train for. Ask for a change in your own words; nothing changes until you accept it. The app holds every
  session to limits worked out from your own figures ([how](training-plan.md)). A session can be sent to a Garmin watch.
- **Gym log:** sets are filled in from the watch, so you only correct the weights. Open a session to compare it with the
  last one.
- **Trends:** what has changed and whether that is good, training week by week, then sleep, heart rate, fitness and lifts against your usual.
- **Where the data comes from:** Garmin, Apple Health, a Strava export, or FIT, GPX and TCX files from another watch app.

### Mind

- **Today:** a daily brief written from your feeds, with numbered links to the articles behind each line.
- **Feeds:** RSS feeds and trending stories.
- **Unread** means the last two weeks. Older articles stay in their feed, and starred ones where they are.
- **From other apps:** on Android, share a page to the app to save it, and hold the app's icon for Add a payment, Log a workout and New note.
- **Directory:** saved articles, notes and documents in folders, uploads (PDF, ePub, Word, PowerPoint, Excel, Markdown and
  text) and tags.
- **While reading:** full text, summaries, simpler wording, translation, related items and questions about a document.
- **Study:** flashcards that come back just before you would forget them, quizzes, tasks and a study calendar.

### Money

- **Savings:** what is kept in a usual month, where more could be, going by the person's own better months, and regular bills by what they cost a year.
- **Overview:** net worth (hidden until you tap Show), savings goals, cash flow, spending by category and budgets. A budget has a base, suggested from what a usual month costs, and can be more or less for one month. Tithes and other giving are counted apart from spending.
- **Payments:** from forwarded DBS, POSB and UOB alert emails, from bank CSV files, or typed in. Rules file most of them, and
  the rest wait in Review.
- **Insights:** where money came from and went, by week, month, quarter or year, compared with the period before.
  **Regular bills** lists what comes back every month, quarter or year, when it is next due, and price rises.
- **Investments:** from Interactive Brokers, Tiger Brokers and moomoo, in three tabs. **Performance** has the return without
  deposits beside a world index (which can be switched off), the largest fall, and the gain by holding and from exchange rates.
  **Holdings** has the allocation against its targets, and each position. **Activity** has dividends, deposits, purchases and
  sales. Open a stock or ETF for its value over time, average cost and gain, and what Yahoo Finance adds: five years of prices, dividends and its 52-week range.

### Ask

One chat that answers from your training, sleep, skills, study, notes, articles and money totals. Each answer shows which
of your data it used, and a source opens to the lines the answer went by.

It picks its own tools (`src/app/api/ask/tools.ts`): looking further in the library, searching the web, drawing a small
chart, or offering to do something. An offer is a card, such as "Add task", that says what would change and what it is now.
Nothing is saved until it's tapped, and tapping twice saves once. What it remembers can be read, corrected and deleted in Settings.

What it can offer (`src/app/api/ask/changes.ts` and `tools.ts`):

| Tab | Changes |
|---|---|
| Body | Race goal and date, body weight, a gym session |
| Home | A new skill, practice, confirming a day, messages to the phone |
| Mind | Tasks, notes, flashcards, study plans, saving a page, following a site, folders, tags |
| Money | A payment, a budget for one month or all of them, a savings goal |
| The app | Light or dark, colours, text size and the rest of the look, and what Home shows |

Left out on purpose: deleting payments, accounts or workouts, connecting services, sign-in, and who is let in. The model gets
only the tools the conversation may need (`changesFor` in `src/lib/about/areas.ts`), and never hears which account a payment
goes to: that stands only on the card. The tap goes through the same checked actions as the screens.

What the AI costs: OpenRouter names its price in every reply, and `src/lib/ai/spend.ts` reads it at the one place all its
requests pass, then adds it up by the hour in `app.ai_spend`. Only the owner sees it: under each answer, in Settings →
Assistant → AI cost with the credit left, and on Home once the credit lasts less than two weeks. No host may charge more than
the default model's own maker (`MOST_TO_PAY` in `src/lib/ai/provider.ts`). Claude and Voyage are billed elsewhere and aren't counted.

How it finds things in the library (`src/modules/mind/lib/ai/retrieval`):

1. **Look two ways:** by meaning and by words. The two lists are joined by rank (reciprocal rank fusion, Cormack and
   others, 2009).
2. **Score each passage:** Voyage's reranker reads the question and a passage together. Clear matches are kept, clear
   misses dropped, and only the unsure ones are put to a small model (after Corrective RAG, arXiv 2401.15884).
3. **Send as little as it takes:** the passages that passed, not whole documents, and none when nothing fits. How many
   depends on the scores (after Adaptive-k, arXiv 2506.08479).
4. **Show what was cited:** a source is listed only when the answer cites it.

The cut-offs are in `passages.ts`. Each search logs its scores, never the question or the text, as `[library]`.

### Everywhere

- **Search:** `Ctrl K` or `⌘K` finds screens, notes, articles, payments, workouts, skills and holdings, and runs common actions.
- **Colour:** Body, Mind, Money and Ask each have their own, in every palette. One switch turns that off.
- **Settings:** looks, colours, fonts, text size, spacing, corners, which tabs and Home cards show and in what order,
  and keyboard shortcuts. They follow your account to other devices.
- **Getting started:** a short welcome, an optional account full of made-up data, and a tour that points at the real buttons, one
  step at a time.
- **Feedback:** anyone can report a bug or suggest a feature from any screen, and see what became of it. The owner sees
  them all, and can give Claude a key to read them (`docs/feedback.md`).
- **Problems:** every unexpected error gets a short code, kept for 30 days in Settings with details that can be copied.
- **Offline:** screens you have already opened still load, and flashcard answers are saved until you are back online.

## How the scores work

| Score | Made from | Trusted once there is |
|---|---|---|
| **Strength** | 75% best lifts of the last 12 weeks against body weight, 25% weekly volume over 4 weeks | Five weeks with training in them, covering three main kinds of lift |
| **Stamina** | 50% VO2max, 30% training over the last 42 days, 20% predicted time against your race goal | About five weeks of data |
| **Knowledge** | How many flashcards you still remember; 1,000 well-learned cards make 100. Hours of reading add up to 10 points, all of them at 100 hours. Days with the Daily Brief or the news in the last week add up to 5 | 10 reviewed cards, or 10 hours of reading |

**Skills:** a level is the square root of the hours practised, so level 1 takes 1 hour, level 10 takes 100 and level 100
takes 10,000. Ranks run from Novice to Master, and a skill counts at most eight hours a day.

## Architecture

```text
   Phone or computer (installable web app)
              |                    \
              |                     \---- sign-in ----> Supabase Auth
              v
 +---------------------------+   private network   +---------------------------+
 | doppelganger              | ------------------> | api (Vitals)              |
 | Next.js, TypeScript       |  the user's token   | FastAPI, Python           |
 | Home Mind Money Ask       |                     | body data and formulas    |
 | runs its own timed jobs   |                     +-------------+-------------+
 +------------+--------------+                                   |
              |                    +---------------------------+ |
              |                    | sync (Vitals)             | |
              |                    | Garmin, every six hours   | |
              |                    +-------------+-------------+ |
              v                                  v               v
 +-------------------------------------------------------------------------+
 | Postgres:   `app` schema (web app)      |   `vitals` schema (Vitals)     |
 +-------------------------------------------------------------------------+

 Coming in:   bank alert emails, Interactive Brokers, Tiger Brokers, moomoo, RSS feeds, Apple Health, Garmin
 AI services: Anthropic, OpenRouter (writing), Voyage (search by meaning)
```

### The parts

| Part | Job | Main technology |
|---|---|---|
| **doppelganger** | Every screen, plus the data for Home, Mind, Money and Ask | Next.js 16, React 19, TypeScript, Drizzle, Tailwind, Astryx |
| **api** | Body data: activities, gym sets, sleep, readiness, Strength and Stamina. Has no public address | FastAPI, SQLAlchemy, Python |
| **sync** | Fetches Garmin data every six hours, then recalculates | The same Python code |
| **Postgres** | Everything the app stores, in two separate areas | PostgreSQL 18 with `pgvector` |
| **Supabase** | Email and password sign-in | Supabase Auth |

The web app is about 93,000 lines of TypeScript with its unit tests, and Vitals about 23,000 lines of Python without them.

### Inside the web app

Each tab is a module with its own screens, logic and tables. A module may use only what another one offers through its
index file, and lint rules enforce this.

| Folder | Holds |
|---|---|
| `src/app` | Routes and API endpoints |
| `src/modules/{home,body,mind,money,start}` | One module per tab, plus getting started |
| `src/components` | Shared interface pieces, the menus and Settings |
| `src/lib` | Shared code: sign-in, database, preferences, jobs, AI, problem reports, the Vitals client |
| `db/migrations` | Database changes in plain SQL |
| `e2e` | Browser tests, with stand-ins for the outside services |

How the tabs stay fast: a page loads only its own screens. Each module's `index.ts` names all of them, and `src/modules/package.json` tells the bundler that naming one runs nothing, so the rest is left out; a file there that does something just by being imported has to be listed in it. Every tab is fetched ahead (`src/components/shell/keep-warm.tsx`) and drawn again when its copy is over a minute old. Answers from Vitals are remembered per person (`src/lib/vitals/memory.ts`), because its server sleeps when nobody uses it; a screen shows the last ones and fills in the rest when it wakes. What a screen reads by itself goes through a `GET` route (`src/lib/read.ts`), not a server action, because leaving during an action makes Next load every tab again.

### Inside Vitals

Data moves one way, so a change at Garmin can't damage what is already stored:

1. **Raw:** each answer from Garmin is kept exactly as it arrived.
2. **Normalised:** readings from every source are turned into the same units and names.
3. **Calculated:** daily figures, readiness, Strength and Stamina, all worked out in Python.

Normalised and calculated data can be rebuilt from what was stored at any time.

### Database

| Area | Main tables |
|---|---|
| **Home** | Skills and their sources, check-ins, nightly stat records, level-ups |
| **Mind** | Feeds, articles, documents, directory, tags, flashcards, reviews, quizzes, reading time, briefs, Ask chats |
| **Body** | Training goals, planned sessions, a suggested change waiting for an answer |
| **Money** | Accounts, balances, transactions, categories with budgets, savings goals, rules, imports, holdings, trades, exchange rates |
| **Shared** | Profiles, settings, problem reports, job records |
| **Vitals** | Raw data, activities, gym workouts, training plans, sleep, daily readings, calculated figures, goals |

### Timed jobs

The web app starts its own jobs. Garmin has its own schedule on Railway.

| Job | When (UTC) |
|---|---|
| Evening reminder | Checks every 5 minutes for anyone whose chosen time has come |
| Morning, after-training and Sunday messages | Checks every 5 minutes; looks at Garmin once an hour in the daytime for whoever wants training results |
| Training plan | Checks every 30 minutes: drafts the next week on Sunday from 17:00, looks over the week once a day, and notes what mattered in last week's chat from Monday, each in your own time zone |
| Trending stories | Every hour |
| RSS feeds | Every 2 hours |
| Preparing new items for search | Every 6 hours |
| Garmin | Every 6 hours |
| Brokers and exchange rates | Daily at 06:40 |
| Nightly stats and level-ups | Daily at 14:50, which is 22:50 in Singapore |

Each job runs once at a time, even while a new version is starting. A failed or cut-off run is tried again after 10
minutes, then at longer gaps, up to five times. A late nightly run still counts for the day it was meant for.
Settings → Help → Connections shows each person when their own sources last worked.

### How three things travel

- **A run:** watch → Garmin → sync → Vitals → Activities, Stamina and the hours of the linked skill.
- **A card payment:** bank alert → Gmail filter → CloudMailin → the app reads it → a rule files it, or it waits in Review.
- **A question in Ask:** fixed rules decide which areas it needs → the figures and matching notes are gathered → the
  chosen AI model writes the answer with links to its sources, reaching for more with its tools when it needs to → a
  second, cheaper check says so if a cited source doesn't back what was written.

## Where AI is used, and where it isn't

- **Used for:** the daily brief, Ask, summaries, simpler wording, tags, flashcards and quizzes. Everyone gets
  DeepSeek V4.1 Flash, through OpenRouter. Only the owner, the first address in `ALLOWED_EMAILS`, can pick another for
  themselves in Settings. If a model refuses, Claude answers instead and the app says so. Ask's web search uses a
  plain search page first and Claude's own search when that finds nothing. A search never holds your own figures.
- **Not used for:** scores, levels, Home's suggestion, sorting payments or any sum. Those are fixed formulas and rules.
- **Money:** only Ask uses it, and only for a question that needs it. It sends monthly totals, budgets and percentages,
  never single payments, shops, account names or holdings.

## Privacy and security

- Only listed email addresses are let in, checked by both the web app and Vitals.
- Whose data to show always comes from the sign-in, never from the request. Tests check that one person can't read another's.
- Broker and Garmin credentials are encrypted before they are stored.
- Broker connections only read. The app cannot place a trade.
- Bank files are read for the import and never stored, and card numbers are cut to their last four digits.
- Everyone can download their own data as JSON, and their transactions as CSV. Keys and sign-ins to other services are left out.
- The text of bank emails is cleared after 30 days.
- Yahoo Finance is asked about a symbol only, never who owns it or how much. Its figures show only when its currency and price
  fit the broker's.
- The owner's **admin dashboard** (Settings → Account) shows who was let in, the week each last opened the app, how much of
  the setup is done, how many connections work, and how many errors they had. It never shows anything they keep, ask,
  measure or spend. Tab use is a total for everyone, hidden below three people, and anyone can leave it. What is kept for
  it, the weeks and the tabs, goes after 12 weeks. Everyone else can read all of this in their own Settings.
- Deleting an account removes its data from the web app and Vitals, then the sign-in itself.

## Quality and releases

- **Tests:** over 1,300 unit tests, 90 database tests and 100 browser tests for the web app. Vitals has its own suite.
- **On every change:** GitHub runs the type check, lint, unit, database and browser tests and a package check.
- **Design:** phone first, light and dark. A test keeps the text of every colour palette at a readable contrast.
- **Release:** changes are merged into `main`, then a chosen version is deployed to Railway. Database changes run just before
  the new version starts, and it must pass a health check before it takes over.

## Main design decisions

| Decision | Why | What it costs |
|---|---|---|
| One app with a module per tab | One thing to open, deploy and maintain | A bad release affects every tab |
| Vitals stays separate, in Python | Its formulas were already built and tested, and the Garmin library is Python | Two languages to look after |
| One database with two areas | Cheaper, and one thing to back up | Separation is kept in code |
| Bank alerts by email | No bank feed suits a personal app in Singapore | Each bank's wording needs its own reader |
| Garmin through an unofficial connection | Garmin's official access is for companies only | It can break without warning, so raw data is always kept |
| Strava by file, not by connection | Strava's rules don't allow its data to be kept long term or read by an AI | New activities are uploaded by hand |

The layout of Money was inspired by [Sure](https://github.com/we-promise/sure). None of its code is used.

## Still to come

- **To confirm with real use:** Tiger and moomoo sign-ins and dividends, and automatic Apple Health deliveries.
- **To review after a month:** whether Knowledge and the skill levels feel right.
- **Before the other two people join:** a one-page privacy note, and their agreement to the Garmin connection.

## Read more

| Document | About |
|---|---|
| [doppelganger-plan.md](doppelganger-plan.md) | The full plan, with its reasons and phases |
| [money.md](money.md) | Accounts, bank alerts, imports, insights and brokers |
| [customization.md](customization.md) | Settings, design tokens and how to add a setting |
| [onboarding.md](onboarding.md) | The welcome, sample data and first steps |
| [backups.md](backups.md) | The weekly copy, and getting one back |
| [problems.md](problems.md) | Tracing an error from its code |
| [next-steps.md](next-steps.md) | The to-do list: what only the owner can do |
