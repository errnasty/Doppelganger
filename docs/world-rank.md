# Points and world rank

Strength, Stamina and Knowledge are each a number out of 100, and each has a rank. Both come from the same estimate of where someone stands among the world's adults, from published studies, so a better rank never has a lower number. It is not a live leaderboard: no other user is compared, and nothing leaves the app.

## How it is worked out

1. Vitals answers `GET /world` with figures only, for today or any day (`?date=`), and `GET /world/weeks` for the last twelve weeks (`api/routers/world.py` there). Mind adds days and minutes of reading and flashcards over the last 28 days, or since the first of them but no less than 14, the cards still remembered, and the books finished in twelve months. Hours logged on a reading or study skill count too; on a day with both, the larger counts.
2. Each figure becomes the share of adults of the same sex, and where the study allows the same age, who do at least as well (`src/modules/home/lib/world`), and so a distance from the middle adult on the normal curve, `z`.
3. Within each part the distances are averaged by the weights below, over what is known. The overall rank is the plain average of the parts that have one, and needs at least two.
4. **Points = 50 + 50 × z ÷ 3.29.** The middle adult has 50, the top 25% start at 60, the top 10% at 69 and the top 1% at 85. 100 is one in two thousand, which is as far as the studies go.

| Part | Weights | Needs |
|---|---|---|
| Stamina | VO2 max 45, 5 km 20, resting heart rate 15, active minutes 10, training load 10* | VO2 max or a 5 km |
| Strength | Squat, bench press and deadlift 20 each, overhead press and row, pulldown or pull-up 7.5 each, weight lifted a week 15*, gym days 10 | One lift and a body weight |
| Knowledge | Days 40, minutes 25, cards remembered 20*, books finished 15* | One day of reading or flashcards |

Figures marked * can only raise a score. They are taken from the best down for as long as each still raises the average, and left out otherwise, so starting something new never costs points. The weights are this app's own choice: more for direct measures of ability and for better studies, less for habits and estimates.

Longest run, pull-ups and the share of cards up to date are shown without a comparison. Race goals, quizzes and steps aren't counted: a goal is personal, some quiz answers are marked by the person, and the steps study is of much older adults.

An average of several figures comes out nearer the middle than someone who is strong in all of them really is, so the overall rank is on the careful side.

### Scales of this app's own

No study was found for three figures (`own-scales.ts`). They are marked as estimated and stop at 80 points.

| Figure | Scale |
|---|---|
| Flashcards still remembered | 50 cards are 50 points, 200 are 69 |
| Weight lifted a week, in body weights | 25 are 50 points, 50 are 63, 100 are 75 |
| Training load over 42 days | 25 is 56 points, 50 is 69, 80 is 80 |

A card counts its chance of being recalled today, and less while its memory would last under 30 days.

### Books

A book counts in the twelve months after it was finished. A web novel can run for years, so every 60 chapters logged count as a book, never more chapters than minutes spent on them. Where someone already was when they added it doesn't count. Time logged in a book is reading time like any other.

### Numbers from before

`stat_snapshots.scale` is 1 for numbers kept before January 2027, which were worked out another way, and 2 since. Only scale 2 is read. Strength and Stamina of any earlier day are worked out again from Vitals; Knowledge is known from the first night on the new scale.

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
| Books finished in a year | 60% finished at least 1, 32% at least 5, 19% at least 10, 10% at least 20 and 4% at least 50 ([YouGov, 2025](https://yougov.com/en-us/articles/53804-most-americans-didnt-read-many-books-in-2025)) | United States, from memory |

No study says what everyone can lift. So everyone who trains twice a week is taken to be as strong as people who compete, and below the weakest tenth of those the share runs in a straight line to nothing. That ranks lifters lower than they probably are.

No study or competition covers overhead presses, rows, pulldowns or pull-ups either. They are compared as the bench press that usually goes with them: a press is taken as 0.63 of a bench press and a pull as the same as one. Those are this app's own ratios, so they count less than half as much and are marked as estimated.

Lifts count for 12 weeks. After a longer break Strength doesn't drop out, which could raise the rank: it stays as it was at the last lift that is compared, gym days included, and the page says from when it is. The next lift replaces it.

Both dumbbells of a dumbbell press count. A bench or overhead press that the watch didn't name, with less than 15 kg, is lighter than an empty bar, so it is taken as a dumbbell in each hand.

A skill counts as reading when it is linked to a tag in Mind, or when its name says so ("Reading", "Study", "Books") and it isn't linked to a sport (`src/modules/home/lib/feeds.ts`).

Knowledge measures how steadily someone reads and studies, not how clever they are, and says so.

## Birth year and sex

Both are asked for on the World rank page, and wherever a number needs them. Nothing else uses them, and without them there are no numbers out of 100. The studies have only male and female. Changing them starts the badge afresh, because another group of people may give a lower rank.

## The badges

A medal in a wreath from Bronze to Platinum, then the same medal with the moon, the earth or the sun behind it. The shapes are in `src/modules/home/lib/world/badge-art.ts`; `node scripts/make-ranks.mjs` writes them as picture files.

A rank or step higher than any before it (`rank_seen`, 0 to 20) is shown once, on Home or on the World rank page. Each rank has its own way of arriving and a step has a shorter one (`rank-stage.ts`). With symbol art or motion turned off, the badge is simply there.
