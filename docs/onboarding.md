# Getting started

What someone sees in their first minutes, where it is kept, and how to change it.

## The pieces

| Piece | What it does | Where |
| --- | --- | --- |
| Welcome (`/welcome`) | What the app is, and two ways on: sample data or their own. Skippable. The menus work all the while. | `src/modules/start/components/welcome.tsx` |
| Sample data | An account full of made-up data, kept apart from their own. A bar at the top leaves it. | `src/modules/start/sample.ts`, `src/lib/sample/` |
| Getting started, on Home | The next thing to do, with one picture and one button that starts its lesson. The rest is a list, folded away. They tick themselves. | `src/modules/start/steps.ts`, `components/guide-card.tsx` |
| The tour | A ring around the real control and two to five words beside it. Doing it moves it on. | `components/tour.tsx`, `components/coach.tsx` |
| Lessons | What the tour points at, in order. The cards, the Guide and the pictures all come from this one list. | `src/modules/start/lessons.ts` |
| Pictures | Real screens with rings and numbers, for phone and computer, light and dark. | `src/modules/start/shots/`, drawn by `components/shot.tsx` |
| The Guide (`/guide`) | Every lesson in pictures, with everything in words folded away below. | `src/app/guide/page.tsx`, `src/data/guide.ts` |
| Tips | One line in the page, closed for good with one tap. | `<Hint id="…" />` from `src/components/start/hint.tsx` |
| Empty screens | What goes here, and one button that begins it. | `<Blank … />` from `src/components/blank.tsx` |
| Again | Any one lesson, all of them, sample data and the welcome. | Settings, under Help; “Show me around” in search |

## Where it is kept

In the person's own row of `user_settings`, under `settings.start`, so it holds on every device:

```json
{ "on": true, "done": ["tabs", "search"], "hints": ["looks"] }
```

- `on`: whether the list and the tips show. It is off for everyone who was here before there was a list, and after Hide.
- `done`: lessons played to the end, and the few steps that leave nothing behind to look at, such as opening search.
- `hints`: the tips that were closed.

Everything else is read from their data each time: a skill, a note, a workout, a site, an account, a changed look.

Where someone is in a lesson is kept in the browser for that visit (`dg-tour`), so a page that loads anew carries on.

**Replay it all** puts this back to `{ on: true, done: [], hints: [] }`. It never touches their data, so what they have already added still counts as done.

## The sample account

- It is a separate `profiles` row whose `sample_of` names its owner. The `dg-sample` cookie says that this browser is looking at it; `src/lib/auth.ts` checks that it belongs to the signed-in person before it lets any screen read it.
- Body's figures are made in `src/lib/sample/body.ts`; the Vitals service is never asked.
- Scheduled jobs skip it, and whatever would reach the outside (a broker, bank alerts, a phone, reminders, deleting the account) refuses inside it: call `refuseInSample` first in any new action like that.
- Leaving it deletes it. Ticks for search and for a changed look are kept.

## Adding to it

- **A lesson:** add it to `lessons.ts`, mark what it points at with `data-tour="…"`, and list it in `GUIDE_LESSONS` or `SAMPLE_LESSONS`. Tags are six words at most, and a test holds them to it. If their data can tell that it's done without the tour, say so in `steps.ts`.
- **A link that starts one:** any address with `?tour=<lesson>`, or `startTour("<lesson>")` in the page.
- **A tip:** add its sentence to `HINTS` in `src/lib/start/state.ts` and place `<Hint id="…" />` on the screen. One tip to a screen.
- **An empty screen:** use `Blank`, with one main button.
- **A number that can’t exist yet:** leave it out until something feeds it. Home shows the double, a sentence and their skills before it shows any tiles.

`e2e/onboarding.spec.ts` walks both ways in and `e2e/tour.spec.ts` plays the tour, on a phone and on a computer.

## Taking the pictures again

After a change to a screen in a picture, run this against a local copy that has been built with `npm run build:e2e` and started, signed in as someone who may open the sample:

```sh
TOUR_EMAIL=… TOUR_PASSWORD=… node scripts/tour-shots.mjs http://localhost:3300
```

It plays every lesson in the sample, takes each screen four ways and writes the pictures and where their rings go. It takes about three minutes and stops with an error when a step can't be found. Only made-up data is ever in them.

## Steps for connecting something

`src/components/guide.tsx` draws every "how to connect this" list: one step open at a time, with the place kept in the
browser for people who leave for another site halfway. When adding or changing one:

- Write for someone who has never done it. Name the exact button to press, in bold, and leave out words like token,
  header or CSV unless that word is on the page they are looking at.
- Put what to do on the other page before the button that opens it, since the guide is out of sight after that.
- Say up front how long it takes, what they need, and whether it has to be a computer or an iPhone (`on`).
- Put what goes wrong under `stuck`, starting with what the person sees.
- The names of other companies' buttons change. If one can't be checked, say what to look for as well.
