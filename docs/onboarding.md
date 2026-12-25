# Getting started

What someone sees in their first minutes, where it is kept, and how to change it.

## The pieces

| Piece | What it does | Where |
| --- | --- | --- |
| Welcome (`/welcome`) | What the app is, and two ways on: sample data or their own. Skippable. The menus work all the while. | `src/modules/start/components/welcome.tsx` |
| Sample data | An account full of made-up data, kept apart from their own. A bar at the top leaves it. | `src/modules/start/sample.ts`, `src/lib/sample/` |
| Getting started, on Home | One next step, with the rest a tap away. Steps tick themselves. | `src/modules/start/steps.ts`, `components/guide-card.tsx` |
| Tips | One line in the page, closed for good with one tap. | `<Hint id="…" />` from `src/components/start/hint.tsx` |
| Empty screens | What goes here, and one button that begins it. | `<Blank … />` from `src/components/blank.tsx` |
| Again | Replay, sample data and the welcome. | Settings, under Help |

## Where it is kept

In the person's own row of `user_settings`, under `settings.start`, so it holds on every device:

```json
{ "on": true, "done": ["search"], "hints": ["looks"] }
```

- `on`: whether the list and the tips show. It is off for everyone who was here before there was a list, and after Hide.
- `done`: the few steps that leave nothing behind to look at, such as opening search.
- `hints`: the tips that were closed.

Everything else is read from their data each time: a skill, a note, a workout, a site, an account, a changed look.

**Replay getting started** puts this back to `{ on: true, done: [], hints: [] }`. It never touches their data, so what they have already added still counts as done.

## The sample account

- It is a separate `profiles` row whose `sample_of` names its owner. The `dg-sample` cookie says that this browser is looking at it; `src/lib/auth.ts` checks that it belongs to the signed-in person before it lets any screen read it.
- Body's figures are made in `src/lib/sample/body.ts`; the Vitals service is never asked.
- Scheduled jobs skip it, and whatever would reach the outside (a broker, bank alerts, a phone, reminders, deleting the account) refuses inside it: call `refuseInSample` first in any new action like that.
- Leaving it deletes it. Ticks for search and for a changed look are kept.

## Adding to it

- **A step:** add it to `ownSteps`, with `done` read from their data. Only if nothing in the data can tell, add an id to `TICKED_BY_DOING` and send the tick from `milestones.tsx`.
- **A tip:** add its sentence to `HINTS` in `src/lib/start/state.ts` and place `<Hint id="…" />` on the screen. One tip to a screen.
- **An empty screen:** use `Blank`, with one main button.
- **A number that can’t exist yet:** leave it out until something feeds it. Home shows the double, a sentence and their skills before it shows any tiles.

`e2e/onboarding.spec.ts` walks both ways in, on a phone and on a computer.

## Steps for connecting something

`src/components/guide.tsx` draws every "how to connect this" list: one step open at a time, with the place kept in the
browser for people who leave for another site halfway. When adding or changing one:

- Write for someone who has never done it. Name the exact button to press, in bold, and leave out words like token,
  header or CSV unless that word is on the page they are looking at.
- Put what to do on the other page before the button that opens it, since the guide is out of sight after that.
- Say up front how long it takes, what they need, and whether it has to be a computer or an iPhone (`on`).
- Put what goes wrong under `stuck`, starting with what the person sees.
- The names of other companies' buttons change. If one can't be checked, say what to look for as well.
