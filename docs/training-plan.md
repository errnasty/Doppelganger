# Training plan

Body → Plan. Garmin's workouts come first and are never changed. The AI adds at most one session a day around them: gym, at home, or a run on a day without one of Garmin's.

## How a change is made

1. The app gathers this week and the next, the last four weeks, readiness, the training load below, goals, equipment and the exercises Garmin knows (`src/modules/body/lib/plan/brief.ts`).
2. The AI answers with the days that should be different (`planner.ts`).
3. The app checks every day of it (`rules.ts`, `limits.ts`): only exercises that exist, only days still to come, the time available, and the limits below. How long a session takes and how heavy a lift may be are worked out by the app, not the AI.
4. The person sees what would change, why, and what was held back. "Use this" saves it, with an undo.

On Sunday from 17:00 the next week is drafted, once. From 9:00 each day the plan is looked over, once, and a change is suggested after a missed session, on a day that should be easier, or when Garmin moved a run (`tend.ts`). Both wait on the screen as a suggestion.

A suggestion is kept until it is answered, also one they asked for on the Plan screen. A new one takes its place, and undoing an accepted one makes it wait again. The app plans only on the training days under Goals, unless they ask for something themselves. With **No equipment**, a home session keeps only what needs a floor (`equipment.ts`).

## The chat

Everything said about the plan is kept in `training_messages`, by week, and the AI is given this week's with every request (`talk.ts`). A new week begins a new chat; Sunday's draft already belongs to the next one.

After each week, from Monday, the timed job has the AI shorten that chat into at most 12 notes: injuries, preferences, what was turned down and why (`memory.ts`). They replace the notes before them, so they hold all earlier weeks, and every later request carries them. Until that is done, the AI reads the old week itself. **Earlier weeks** shows the old chats and the notes, which can be taken out one by one. What is asked through Ask isn't in this chat, but the answer takes it into account.

What goes to the AI: training figures, sleep and heart figures, goals and the text under Goals, this week's chat and the notes. Vitals' day notes and money never do.

## Limits

Most of the evidence below is observational or comes from small studies. The limits make injury less likely. They can't rule it out, and they aren't medical advice.

| Limit | From | Source |
|---|---|---|
| A run at most 10% longer than the longest of the last 30 days; 20 minutes when there was none | Injuries rose with a single run more than 10% longer than that. Weekly totals and the acute-to-chronic ratio were poor guides, so neither is used | [Frandsen 2025](https://pmc.ncbi.nlm.nih.gov/articles/PMC12421110) |
| Today, when readiness is under 50 or the week's HRV is under the usual range: 2 sets each, about 10% lighter, or half the run | Training led by HRV does as well or a little better, with fewer people who don't improve | [Vesterinen 2016](https://pubmed.ncbi.nlm.nih.gov/26909534/) |
| At most 6 leg sets the day before a hard run | Heavy leg work slows running for a day or two | [Doma 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6548784) |
| A lift goes up by 2.5 kg or 5% at most, aiming for 2 reps left | Strength grows as well short of failure | [Robinson 2024](https://doi.org/10.1007/s40279-024-02069-2) |
| Between sets: 3 min for heavy ones of up to 5 reps, 2 min for up to 8, 90 s for lighter ones, 1 min without a weight (`rest.ts`) | Trained lifters gain most strength with over 2 minutes. For size, more than 60 s helps a little and more than 90 s adds nothing measurable | [Grgic 2018](https://pubmed.ncbi.nlm.nih.gov/28933024/), [Singer 2024](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC11349676/) |
| In the last week before an event, or any race in Garmin's calendar, 2 sets each, and rest for the last 2 days | Less volume at the same intensity before a race | [Bosquet 2007](https://pubmed.ncbi.nlm.nih.gov/17762369/) |

The studies support the idea of each rule. The exact sets, percentages for lifting and rest days are this app's own cautious choice.

The AI is also told that heavy lifting twice a week helps running economy ([Llanos-Lagos 2024](https://pmc.ncbi.nlm.nih.gov/articles/PMC11052887)), that about 80% of running should be easy, and that push-ups and sit-ups improve by practising them.

"Usual" for HRV and resting heart rate is the mean of the last 60 days, give or take half a standard deviation, against the average of the last 7 (Vitals, `gym/load.py`).

## IPPT

Points come from the tables published by [NS Portal](https://www.ns.gov.sg) (`ippt-tables.ts`), read in December 2026. If the scoring changes, replace the tables.

## Garmin

Accepting a change also adds its sessions to Garmin's calendar, from where they reach the watch (`lib/plan/garmin.ts`, then Vitals' `POST /garmin/workouts`). "Add to Garmin" does the same for a session that isn't there yet, and "Add 3 sessions to Garmin" for the rest of a week.

- Each session takes Garmin a few seconds, so the server does it after the plan is saved, one session at a time, and carries on when the page is closed.
- A session that changes takes the place of its earlier copy. One taken out of the plan is taken off Garmin too.
- The app remembers the workouts it made, and only ever replaces or removes those.
- When Garmin refuses one, the plan keeps it and the button stays.
