# World rank

Home → the line under the name. It estimates where someone stands among the world's adults, from published studies. It is not a live leaderboard: no other user is compared, and nothing leaves the app.

## How it is worked out

1. Vitals answers `GET /world` with figures only: VO2 max, best 5 km, resting heart rate, active minutes, longest run, best lifts and gym days (`api/routers/world.py` there). Mind adds days and minutes of reading and flashcards over the last 28 days, or since the first of them but no less than 14. Hours logged on a reading or study skill count too; on a day with both, the larger counts.
2. Each figure becomes the share of adults of the same sex, and where the study allows the same age, who do at least as well (`src/modules/home/lib/world`).
3. Within Stamina, Strength and Mind the figures are averaged on the normal curve, each by its weight. The overall rank is the plain average of the parts that have one, and needs at least two.
4. The share times 5.8 billion adults is the number shown, in two figures.

An average of several figures comes out nearer the middle than someone who is strong in all of them really is, so the overall rank is on the careful side. Nothing goes past one in two thousand: the studies have too few people there.

| Part | Weights | Needs |
|---|---|---|
| Stamina | VO2 max 5, 5 km 2, active minutes 1.5, resting heart rate 1.5 | VO2 max or a 5 km |
| Strength | Squat, bench press and deadlift 3 each, overhead press and row, pulldown or pull-up 1.5 each, gym days 1 | One lift and a body weight |
| Mind | Days 6, minutes 4 | One day of reading or flashcards |

The weights are this app's own choice. Longest run, pull-ups and flashcards are shown without a comparison, because no fair study was found.

| Rank | Starts at the top |
|---|---|
| Bronze | 100% |
| Silver | 50% |
| Gold | 25% |
| Platinum | 10% |
| Moon | 3% |
| Earth | 1% |
| Sun | 0.2% |

Each has three steps, III to I, by equal factors.

## Studies

| Figure | Compared with | Weak point |
|---|---|---|
| VO2 max | 7,783 treadmill tests in the United States, by age and sex ([Kaminsky 2015](https://pmc.ncbi.nlm.nih.gov/articles/PMC4919021)) | A watch estimates it. Healthy adults who agreed to a test |
| 5 km | Turned into a VO2 max (Daniels and Gilbert, 1979) and compared with the same table, so with all adults rather than with people who race | A predicted time is less sure than a run |
| Resting heart rate | 92,457 adults with a wearable, by sex ([Quer 2020](https://pmc.ncbi.nlm.nih.gov/articles/PMC7001906)) | People who own a wearable |
| Active minutes | 96,244 adults with a wrist sensor: 60, 135 and 250 minutes at the quarters ([UK Biobank, 2022](https://pmc.ncbi.nlm.nih.gov/articles/PMC9440134)) | Mostly over 45, United Kingdom. Vigorous minutes count once here |
| Lifts | Drug-tested lifters without equipment, by age and sex, from the public results of [OpenPowerlifting](https://www.openpowerlifting.org), read in December 2026. The strongest tenth agrees with [van den Hoek 2024](https://pubmed.ncbi.nlm.nih.gov/39060209/) within 4% | See below |
| Gym days | 19.8% of men and 15.0% of women train their muscles twice a week or more: 280,605 adults in 28 countries ([Bennie 2020](https://pmc.ncbi.nlm.nih.gov/articles/PMC7688125)) | More than twice counts the same |
| Days with reading | 59% read weekly and 30% on most days ([GfK 2017](https://nielseniq.com/global/en/news-center/2017/majority-of-internet-users-read-books-either-daily-or-at-least-once-a-week/), 22,000 people in 17 countries); 16% on any one day ([Bone 2025](https://pmc.ncbi.nlm.nih.gov/articles/PMC12496190), United States) | Books or reading for pleasure. The app also counts flashcards |
| Minutes on those days | Half of those who read that day read for an hour, 97 minutes on average (Bone 2025) | United States |
| Adults | 8.23 billion people less 2.41 billion under 18 ([UN, 2025](https://www.unfpa.org/data/world-population/WORLD)) | |

No study says what everyone can lift. So everyone who trains twice a week is taken to be as strong as people who compete, and below the weakest tenth of those the share runs in a straight line to nothing. That ranks lifters lower than they probably are.

No study or competition covers overhead presses, rows, pulldowns or pull-ups either. They are compared as the bench press that usually goes with them: a press is taken as 0.63 of a bench press and a pull as the same as one. Those are this app's own ratios, the ones behind the Strength stat, so they count half as much and are marked as estimated.

Lifts count for 12 weeks. After a longer break Strength doesn't drop out, which could raise the rank: it stays as it was at the last lift that is compared, gym days included, and the page says from when it is. The next lift replaces it.

Both dumbbells of a dumbbell press count. A bench or overhead press that the watch didn't name, with less than 15 kg, is lighter than an empty bar, so it is taken as a dumbbell in each hand.

A skill counts as reading when it is linked to a tag in Mind, or when its name says so ("Reading", "Study", "Books") and it isn't linked to a sport (`src/modules/home/lib/feeds.ts`).

Mind measures how steadily someone reads and studies, not how clever they are, and says so.

## Birth year and sex

Both are asked for on the World rank page and only used there. The studies have only male and female. Changing them starts the badge afresh, because another group of people may give a lower rank.

## The badges

A medal in a wreath from Bronze to Platinum, then the same medal with the moon, the earth or the sun behind it. The shapes are in `src/modules/home/lib/world/badge-art.ts`; `node scripts/make-ranks.mjs` writes them as picture files.

A rank or step higher than any before it (`rank_seen`, 0 to 20) is shown once, on Home or on the World rank page. Each rank has its own way of arriving and a step has a shorter one (`rank-stage.ts`). With symbol art or motion turned off, the badge is simply there.
