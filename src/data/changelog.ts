/**
 * User-facing changelog — the single source of truth the app reads to show the
 * "What's New" modal. Entries are newest-first; `id` is a sortable date string.
 *
 * AGENTS/DEVELOPERS: before committing a user-facing change (a new feature, a
 * visible behavior/UX change, or a notable fix), PREPEND an entry here in plain
 * language — no file paths, no code. `LATEST_CHANGELOG_ID` drives the per-user
 * "unseen" watermark, so a new top entry is what users get notified about.
 * Purely internal work (refactors, tests, infra, deps) can be skipped.
 */

export type ChangelogTag = "feature" | "improvement" | "fix";

export type ChangelogEntry = {
  /** Sortable, unique id. Use the date the change shipped: "YYYY-MM-DD". */
  id: string;
  /** Human display date, e.g. "July 13, 2026". */
  date: string;
  /** Short user-facing headline. */
  title: string;
  tag: ChangelogTag;
  /** One or two plain-language sentences. No code or file references. */
  summary: string;
  /** Optional finer-grained bullets. */
  items?: string[];
};

export const CHANGELOG: ChangelogEntry[] = [
  {
    id: "2027-01-02-d",
    date: "January 2, 2027",
    tag: "feature",
    title: "Your books, with their covers",
    summary: "Books in the Directory section keeps what you’re reading, have read and want to read. Search online by title, author or ISBN, and the real cover comes with it.",
    items: [
      "Light novels are found too. Web novels can be counted in chapters, finished or still going.",
      "Log how far you got and for how long. It counts as reading, and finished books count towards Knowledge.",
      "Add a book by hand when it isn’t found, with a cover of your own.",
    ],
  },
  {
    id: "2027-01-02-c",
    date: "January 2, 2027",
    tag: "improvement",
    title: "Your numbers and your rank now agree",
    summary: "Strength, Stamina and Knowledge now come from the same comparison as your world rank. 50 is the middle adult, so most numbers have moved.",
    items: [
      "More goes into each: weight lifted a week, training load, cards you still remember and books you finished.",
      "Those four can raise a number, but never lower it.",
      "Each number shows what it’s made of and how much each part counts.",
      "They need your birth year and sex, which you can add under World rank.",
      "Knowledge starts its comparison with 90 days ago afresh.",
    ],
  },
  {
    id: "2027-01-02-b",
    date: "January 2, 2027",
    tag: "fix",
    title: "Your changes win over work in the background",
    summary: "What you rename, move or save while the app is updating or sorting stays the way you left it.",
    items: [
      "A feed keeps the name and folder you give it while it's being updated.",
      "Sorting your library leaves alone anything you filed yourself in the meantime.",
      "An article saved while you unfollow its feed keeps its text.",
      "Your brief remembers the stories it told you on each device.",
      "After you reconnect IBKR, problems with the old connection no longer show, and older trades are looked for again.",
    ],
  },
  {
    id: "2027-01-02-a",
    date: "January 2, 2027",
    tag: "fix",
    title: "Safe on two devices, and on a shared one",
    summary: "Working in two places at once no longer loses anything, and nobody finds the last person's things on a shared computer.",
    items: [
      "When a note was changed somewhere else, you're asked whether to keep both versions. Before, the last one saved replaced the other.",
      "Settings changed on two devices are both kept.",
      "A double tap does one thing, such as making one note or one set of flashcards.",
      "When someone else signs in on the same browser, tabs you left open close your things, and this device stops getting your messages.",
      "Reviews you did offline wait for you, even when someone else uses the computer first.",
      "A bank file added to two accounts at the same time is counted once.",
    ],
  },
  {
    id: "2027-01-01-f",
    date: "January 1, 2027",
    tag: "fix",
    title: "Nothing counted twice, nothing lost",
    summary: "A pass through the whole app for totals that counted something twice and things you could hide but not get back.",
    items: [
      "Your week's practice counts an hour once, even when two skills share it, and leaves out skills you stopped.",
      "Skills you stopped are listed under Add a skill, with a button to resume them.",
      "A gym session you deleted can be put back from its activity, and you're told if a workout is already logged that day.",
      "A bank file that is already in one account can't be added to another.",
    ],
  },
  {
    id: "2027-01-01-e",
    date: "January 1, 2027",
    tag: "fix",
    title: "Closed accounts no longer count",
    summary: "An account you closed was hidden but still added to your net worth, so adding it again counted it twice. It now stops counting on the day you close it.",
    items: [
      "Closed accounts are listed under Accounts in Money, where you can reopen or delete them.",
      "Adding an account you already have warns you first.",
    ],
  },
  {
    id: "2027-01-01-d",
    date: "January 1, 2027",
    tag: "feature",
    title: "UOB bank alerts",
    summary: "Payment emails from UOB can now be added for you, as DBS and POSB ones are. Pick UOB under Money → Payments → Bank alerts to get its Gmail search.",
    items: [
      "Card, PayNow, NETS and cash machine emails are read, and refunds and reversed payments count as money back.",
      "Two payments of the same amount on one day no longer wait in Review.",
    ],
  },
  {
    id: "2027-01-01-c",
    date: "January 1, 2027",
    tag: "improvement",
    title: "World rank keeps your Strength after a break",
    summary: "After 12 weeks without lifts, Strength stays in your rank as it was, with the date of your last lift. Your next lift brings it up to date.",
  },
  {
    id: "2027-01-01-b",
    date: "January 1, 2027",
    tag: "improvement",
    title: "Your training plan is a conversation",
    summary: "What you write under Body, Plan stays, and the AI remembers it. Each week gets a new chat that starts with what mattered in the ones before.",
    items: [
      "Ask why, or tell it how training felt, without changing the plan",
      "Accepted and declined suggestions stay in the chat",
      "Earlier weeks holds the old chats and what is remembered from them, which you can remove",
      "Goals and training load are now two small rows you can open",
      "Home's rank, chart and numbers line up",
    ],
  },
  {
    id: "2027-01-01-a",
    date: "January 1, 2027",
    tag: "fix",
    title: "Fairer world rank, and a steadier training plan",
    summary: "Taking a break from reading no longer lifts your world rank, and next week's training plan still arrives when something fails on Sunday evening.",
    items: [
      "A suggestion you haven't answered is no longer replaced by one that forgets it",
      "Knowledge shows how close you are by hours read too, not only by cards",
      "One bank email or account that can't be read no longer holds up everyone else's transfers",
    ],
  },
  {
    id: "2027-01-01",
    date: "January 1, 2027",
    tag: "fix",
    title: "New Year's Day payments get the right year",
    summary: "A payment from a bank email in the first hours of 1 January was filed a year early. It now goes in the new year.",
  },
  {
    id: "2026-12-31-l",
    date: "December 31, 2026",
    tag: "fix",
    title: "The tour no longer pulls you back to Home",
    summary: "Opening another screen just after starting the tour could take you back to Home. Now it leaves you where you went.",
  },
  {
    id: "2026-12-31-k",
    date: "December 31, 2026",
    tag: "feature",
    title: "What the app's owner can see",
    summary: "The person who runs this app now has a dashboard showing whether it works for everyone, without anything you keep in it.",
    items: [
      "They see the week you last opened the app, how much of the setup is done, whether your connections work and how many errors you had.",
      "Your notes, questions, health, money, skills and ranks are never on it.",
      "Settings, under Account, lists what is shown and lets you leave the tab totals.",
    ],
  },
  {
    id: "2026-12-31-j",
    date: "December 31, 2026",
    tag: "improvement",
    title: "Points for keeping up with the news",
    summary: "Reading the Daily Brief or going through your feeds now adds to Knowledge, up to 5 points for a full week.",
    items: ["The time you spend there counts as reading too.", "Study shows how many points come from flashcards, reading and the news."],
  },
  {
    id: "2026-12-31-i",
    date: "December 31, 2026",
    tag: "improvement",
    title: "Fairer Strength and Mind ranks",
    summary: "Your world rank now looks at more of your lifts, and at the reading hours you log yourself.",
    items: [
      "Strength also counts dumbbell presses, overhead presses, rows, pulldowns and pull-ups, and shows which lifts have no figure yet.",
      "Mind counts the hours you log on a reading or study skill.",
      "Reading now adds a little to Knowledge, up to 10 points.",
    ],
  },
  {
    id: "2026-12-31-h",
    date: "December 31, 2026",
    tag: "feature",
    title: "World rank",
    summary: "See roughly where you stand among the world's adults, with a badge under your name on Home: Bronze, Silver, Gold and Platinum, then the Moon, the Earth and the Sun.",
    items: [
      "Add your birth year and sex, so you're compared with people like you",
      "Open it for Stamina, Strength and Mind, every figure behind them, and what the next rank takes",
      "Every rank arrives in its own way, and so does each step inside it",
      "Mind counts how steadily you read and study, not how clever you are",
      "It's an estimate from published studies, which are listed on the page",
    ],
  },
  {
    id: "2026-12-31-g",
    date: "December 31, 2026",
    tag: "feature",
    title: "Rest between sets",
    summary: "Every exercise now says how long to rest between sets, from 3 minutes for heavy lifts to 1 minute without a weight.",
    items: [
      "Shown in your plan, while you log a workout, and in every gym session",
      "Sessions from your watch also show how long you really rested",
      "Ask for shorter or longer rests and the plan follows",
    ],
  },
  {
    id: "2026-12-31-f",
    date: "December 31, 2026",
    tag: "improvement",
    title: "Clearer goals, and a plan that keeps to them",
    summary: "Your race, IPPT and other goals now save with one button, and the plan follows them more closely.",
    items: [
      "The IPPT part asks for your current results, and accepts a 2.4 km under 10 minutes",
      "Equipment at home is a choice: none, some, or a full gym. Home workouts keep to it",
      "The app no longer plans on your rest days, unless you ask for one",
      "Goals you haven’t saved yet are still there when you come back",
      "A suggested change waits at the top of your plan until you answer it",
      "After you save your goals, one tap fits the plan to them",
      "New here: your plan shows in Body before a watch is connected",
    ],
  },
  {
    id: "2026-12-31-e",
    date: "December 31, 2026",
    tag: "improvement",
    title: "Approve your week, and it’s on Garmin",
    summary: "Check the week the plan suggests and tap once. Every session is saved and added to your Garmin, ready to start from your watch.",
    items: [
      "Sessions already in your plan have one button that adds the rest of the week.",
      "Change or remove a session later, and Garmin follows. Garmin’s own workouts are never touched.",
    ],
  },
  {
    id: "2026-12-31-d",
    date: "December 31, 2026",
    title: "A training plan made for you",
    tag: "feature",
    summary:
      "Body has a Plan screen. It keeps your Garmin runs as they are and plans gym, home and extra running sessions around them, for your race, your IPPT and whatever else you train for.",
    items: [
      "Say what you want in your own words, such as “Push and legs tomorrow, in 1h 15m”. You see what would change, and nothing does until you say yes. Ask can do it too.",
      "On Sunday evening it suggests the week ahead. After a missed session, a bad night or a change in Garmin, it suggests a fix.",
      "Limits worked out from your own figures keep runs, weights and leg sets from going up too fast. They’re under Training load, with the studies behind them.",
      "Goals shows your IPPT points and what would make up the rest.",
      "Add to Garmin puts a session on your watch. It never changes Garmin’s own plan.",
      "Gym log and Goals are now under Plan: tap Plan again to see them.",
    ],
  },
  {
    id: "2026-12-31-c",
    date: "December 31, 2026",
    tag: "feature",
    title: "Investments, in three tabs",
    summary: "Your return without the money you added, next to a world index, and where each gain came from.",
    items: [
      "Performance: your return, your largest fall, and the gain from prices, dividends and exchange rates. You can switch the world index off.",
      "Holdings: your allocation by type, currency or holding. Tap Edit to set targets.",
      "Activity: dividends and deposits by month, what's expected next, and each purchase and sale.",
      "Home: three new cards for your return, your movers and your allocation. Add any of them under Edit Home.",
      "Headings across the app now have plain names, such as Spending by category and Muscles trained.",
    ],
  },
  {
    id: "2026-12-31-b",
    date: "December 31, 2026",
    title: "Budget lines that warn you",
    tag: "improvement",
    summary: "A budget's line turns yellow once 90% of it is used, and red when you go over.",
  },
  {
    id: "2026-12-31-a",
    date: "December 31, 2026",
    title: "Learn the app by tapping it",
    tag: "feature",
    summary: "A small card on Home starts a short tour that points at the real button and moves on when you press it.",
    items: [
      "Skip it at any moment with the cross or Escape.",
      "Play any part again from Settings, under Help.",
      "The Guide is now mostly pictures, with the words folded away below.",
    ],
  },
  {
    id: "2026-12-31",
    date: "December 31, 2026",
    tag: "feature",
    title: "Savings goals that follow your account, and transfers that track themselves",
    summary:
      "Connect a savings goal to the account you save in and it goes up and down by itself. Money you move between your own accounts is now recognised, and both sides are kept.",
    items: [
      "Open a goal and pick the account under \"Where are you saving it?\". Goals on the same account share what's in it.",
      "When your bank's email or file names both of your accounts, both balances change.",
      "The app asks when it isn't sure, remembers the answer, and lets you undo it.",
      "Adding a payment by hand? Pick Transfer to move money between two accounts.",
      "Your net worth no longer dips while money is on its way from one account to another.",
    ],
  },
  {
    id: "2026-12-30-d",
    date: "December 30, 2026",
    tag: "improvement",
    title: "Pictures in answers are links",
    summary: "When Ask, your Daily Brief or a note written for you mentions a picture, you now get a link to open it. Your own notes and articles still show theirs, and a file that's too big to read now tells you so.",
  },
  {
    id: "2026-12-30-c",
    date: "December 30, 2026",
    tag: "feature",
    title: "See where you could save each month",
    summary: "A new Savings screen shows what you keep each month and where you could keep more. Budgets is now in Money's menu too.",
    items: [
      "Suggestions come from your own better months, with the places the money goes. Nothing is sent to AI.",
      "Pick the ones you like and set those budgets in one tap. You can undo it.",
      "Regular bills are listed by what they cost in a year, including any that went up in price.",
      "To open them, go to Insights in Money, then tap Budgets or Savings at the top. Tapping Insights again lists them too.",
    ],
  },
  {
    id: "2026-12-30-b",
    date: "December 30, 2026",
    title: "Report a bug or suggest a feature",
    tag: "feature",
    summary: "Tell us what's broken or missing without leaving the screen you're on. Open the account menu and tap Send feedback.",
    items: [
      "Write one line, and add a screenshot if it helps. The app adds the screen, your device and any recent errors.",
      "Error messages have a Report button that fills in what went wrong.",
      "See what became of everything you sent under Settings, Help, Feedback.",
    ],
  },
  {
    id: "2026-12-30-a",
    date: "December 30, 2026",
    title: "The same news once",
    tag: "improvement",
    summary: "When several sites cover the same story, Feeds shows it once and names the others underneath. Reading it counts for all of them.",
    items: [
      "Tap the line below a story to see the other versions.",
      "Copies that arrive after you've read a story are marked as read too.",
      "Prefer the full list? Turn off Same news once in the feed's sort menu, or in Settings under Reading.",
    ],
  },
  {
    id: "2026-12-30",
    date: "December 30, 2026",
    title: "Total volume for every gym session",
    tag: "improvement",
    summary: "All the weight you moved in a session now comes first when you open it. It's also in your list of activities, and adds up as you log your sets.",
  },
  {
    id: "2026-12-29-f",
    date: "December 29, 2026",
    title: "Your day on one page, and search that finds everything",
    tag: "feature",
    summary:
      "Open Your day from Home to see any date in full: sleep, training, practice, reading and spending together. Search now also finds your payments, workouts, skills and investments.",
    items: [
      "Payments: the list narrows as you type, and you can look for an amount, such as 23.60.",
      "A new payment starts with the account you use most.",
      "Money: one button now hides or shows your account balances together with your net worth.",
      "Feeds and Directory open on your articles and items on a phone, with folders one tap away. To pick several, hold one and choose Select.",
      "Ask keeps your thumbs up or down, and asks what was wrong when an answer didn't help.",
      "IBKR: when a report leaves out what you paid, the app looks through your trades from earlier years.",
      "Getting started has two new steps, and Home shows only what it has numbers for while you settle in.",
    ],
  },
  {
    id: "2026-12-29-e",
    date: "December 29, 2026",
    tag: "feature",
    title: "See what the AI costs",
    summary: "For whoever pays for the app's AI: each answer in Ask says what it cost, and Settings → Assistant → AI cost adds it up.",
    items: [
      "The credit you have left, and about how long it lasts.",
      "What you spent today, this week and this month, with a chart by day.",
      "What an average question costs, and what the Daily Brief and everything else use.",
      "A line on Home when it's time to top up.",
    ],
  },
  {
    id: "2026-12-29-d",
    date: "December 29, 2026",
    tag: "feature",
    title: "Ask can do much more for you",
    summary: "Tell Ask what to change, in your own words. It shows a card with the exact change, and nothing happens until you tap it.",
    items: [
      "Body: “Set my race date to 14 February”, “I weigh 70 kg now”, or a gym session with its sets and weights.",
      "Money: “Lunch was $12 at the cafe”, “Lower my food budget by $50 this month”, or a new savings goal.",
      "Home and Mind: start a skill, confirm your day, tick off a task, save a page or follow a site.",
      "The app itself: “Use dark mode”, “Make the text bigger”, or show and hide parts of Home.",
    ],
  },
  {
    id: "2026-12-29-c",
    date: "December 29, 2026",
    tag: "improvement",
    title: "Quicker to open, and tidier throughout",
    summary: "The app downloads less before it starts, and no longer waits as long for Body's server to wake up.",
    items: [
      "Picking from a drop-down on a phone no longer brings up the keyboard. Tap its search to type.",
      "Unread counts only the last two weeks. Older articles are still in their feeds.",
      "Each bar in Money shows how much of its own budget is used, and Cash flow starts at your first month.",
      "The daily chart in Insights leaves out regular bills, so rent no longer flattens every other day.",
      "Body starts with your readiness. From 6pm, Home puts spending and your check-in first.",
      "Study and the Daily Brief now look like the rest of the app, and Study's menu fits a phone.",
    ],
  },
  {
    id: "2026-12-29-b",
    date: "December 29, 2026",
    tag: "feature",
    title: "Your year, a race plan, and saving from other apps",
    summary: "Look back on your 2026 from Home, and follow your race goal in Body.",
    items: [
      "Your year: your double in January and now, distance, best lifts, skills, reading and money.",
      "Race plan: add a race day under Stamina to see the days left, this week's distance and whether you're on pace.",
      "On Android, share a page to Doppelgänger to save it in your Directory.",
      "On Android, hold the app's icon to add a payment, log a workout or start a note.",
    ],
  },
  {
    id: "2026-12-29-a",
    date: "December 29, 2026",
    tag: "improvement",
    title: "See the front page without signing out",
    summary: "Open the account menu and tap Front page. Its buttons take you straight back into the app.",
  },
  {
    id: "2026-12-29",
    date: "December 29, 2026",
    tag: "improvement",
    title: "The Directory has a place of its own",
    summary:
      "In Mind on your phone, Directory now sits beside Today, Feeds and Study instead of inside the Feeds list. Tap it again for Documents, Tags and your folders.",
  },
  {
    id: "2026-12-28-f",
    date: "December 28, 2026",
    tag: "feature",
    title: "Budgets that start from what you usually spend",
    summary:
      "Money → Budgets now works out a base budget for each category from your past months. Then add or take off a little for one month at a time.",
    items: [
      "The base comes from your last full months, up to six. One unusual month hardly counts.",
      "Tap + or − to change this month or next month only. The month after goes back to the base.",
      "Tap a category to see its past months, type an exact amount or change its base.",
      "What's left to spend on Home, and what Ask knows, follow the month's own budget.",
    ],
  },
  {
    id: "2026-12-28-e",
    date: "December 28, 2026",
    title: "Ask can do things, and picks its own tools",
    tag: "feature",
    summary: "Ask now decides by itself when to search your library, look on the web or draw a chart, so the Tools menu and Agent mode are gone. It can also do things for you, and nothing is saved until you tap the button on its card.",
    items: [
      "Ask it to add a task, a note or a flashcard, make a study plan, log practice, or remember something about you.",
      "Tap a source to see the lines the answer used, then open the note or document at that spot.",
      "Questions about your training, sleep, practice or spending can come with a small chart.",
      "See, correct and delete what Ask remembers about you in Settings → Assistant.",
      "The questions it suggests now come from your day.",
      "It checks its answer against the sources it cites, and tells you if one doesn't match.",
    ],
  },
  {
    id: "2026-12-28-d",
    date: "December 28, 2026",
    title: "Ask only uses sources that help",
    tag: "fix",
    summary: "Ask no longer lists notes and documents that have nothing to do with your question. It looks through your library more carefully, uses only the parts that help, and shows a source only when the answer cites it.",
    items: [
      "A question about your training or sleep is answered from your own figures, without unrelated documents.",
      "Long documents are searched all the way through, not only their first pages.",
      "The match percentages are gone, because they said little about how useful a source was.",
      "Your older chats now show only the sources their answers cite.",
    ],
  },
  {
    id: "2026-12-28-c",
    date: "December 28, 2026",
    tag: "feature",
    title: "More moments drawn in symbols",
    summary: "Small moments across the app now show what just happened. They're short, and never keep you waiting.",
    items: [
      "Confirm your day and its hours stream into your triangle on Home.",
      "Your week shows where your time went, with a wider stream the more there was.",
      "Home opens with the logo turning into your three stats.",
      "Connecting Garmin or a broker shows a stream into the logo, and a tick once it's in.",
      "A new best lift turns last time's number into the new one.",
      "Waiting shows a few changing symbols in place of a spinning ring.",
      "Offline, the logo is scattered. It comes together when you're back online.",
    ],
  },
  {
    id: "2026-12-28-b",
    date: "December 28, 2026",
    tag: "improvement",
    title: "A new front page",
    summary:
      "The page people see before signing in now opens with small symbols streaming in from every side to form the logo, their colours melting from one tab's into the next. Below it are the four tabs, and real screens from the app with sample data.",
  },
  {
    id: "2026-12-28-a",
    date: "December 28, 2026",
    tag: "improvement",
    title: "A smaller refresh badge",
    summary: "Pulling a page down now shows a small round badge that covers less of the page. Loose symbols gather in it and turn into the logo.",
  },
  {
    id: "2026-12-28",
    date: "December 28, 2026",
    tag: "feature",
    title: "Pictures made of symbols",
    summary: "Soft symbols now show up around the app. They change from one to another until they settle into a picture, a figure or a bar, and then stay still.",
    items: [
      "Home: symbols in your three colours fill the triangle, and figures and bars settle out of them. Progress bars are thicker, with dots for what's left.",
      "Ask: the logo loads while it thinks, in the colour of the tab it's reading.",
      "Runs: your route fills in from start to finish, denser where your heart rate was higher.",
      "New levels: your old level turns into the new one.",
      "Body: a heart beats at your own resting rate, and is stronger when you're rested.",
      "Money: a globe fills as you save, and hidden amounts turn into the figures when you show them.",
      "Charts are shaded with symbols, and pulling a page down gathers the logo.",
      "Undo shows how long you have left, and Save turns into Saved.",
      "You can turn them off in Settings, under Appearance.",
    ],
  },
  {
    id: "2026-12-27-d",
    date: "December 27, 2026",
    tag: "fix",
    title: "Study opens the tab you tapped",
    summary: "On a slow connection, tapping a tab in Study while it was still loading could take you back to Overview. It now stays where you tapped.",
  },
  {
    id: "2026-12-27-c",
    date: "December 27, 2026",
    tag: "feature",
    title: "Messages worth opening the app for",
    summary: "Your phone can now tell you how the morning looks, how a workout went and how your week was. Turn on the ones you want in Settings, under Notifications.",
    items: [
      "Morning: how ready you are to train, what's planned and what's due.",
      "After training: how it went, and how close you are to the next level.",
      "Your week: what changed and one thing to try, on Sundays at 6 pm.",
      "You get two a day at most, and none when there's nothing to say. They never mention money.",
    ],
  },
  {
    id: "2026-12-27-b",
    date: "December 27, 2026",
    tag: "feature",
    title: "Let people in from Settings",
    summary:
      "The owner of the app can now add and remove people under Settings, Account. Someone who signs up without being added first appears there, ready to let in with one tap.",
  },
  {
    id: "2026-12-27-a",
    date: "December 27, 2026",
    tag: "improvement",
    title: "Mind tells you when something didn't work",
    summary:
      "Changes in Mind that don't reach the app now say so, instead of looking as if they worked. Importing a long list of sites no longer keeps you waiting either.",
    items: [
      "Ask tells you if part of a conversation wasn't saved, so you can copy what you need.",
      "If you've been signed out while a page was open, it says so and how to get back in.",
      "Imported sites appear straight away, and their articles arrive in the background.",
      "A flashcard answered twice by accident counts once.",
      "Ticking tasks quickly, or on two devices at once, no longer undoes one of them.",
    ],
  },
  {
    id: "2026-12-25-c",
    date: "December 25, 2026",
    tag: "fix",
    title: "New people are told when they still need to be let in",
    summary:
      "Someone who signed up before their email was added to the app kept landing on the front page with no reason given. The sign-in page now says what is missing and who to ask.",
  },
  {
    id: "2026-12-25-b",
    date: "December 25, 2026",
    tag: "improvement",
    title: "Connecting things is much easier",
    summary: "Every connection now walks you through one small step at a time, in plain words, with buttons that open the right page.",
    items: [
      "Leave for your bank, Gmail or broker halfway and your place is kept.",
      "Bank alerts: a button opens Gmail with the search already filled in.",
      "Apple Health: a button fills in the iPhone app that sends your figures, so there is nothing to type.",
      "Settings, Help, Connections says what each one brings in and how long it takes.",
    ],
  },
  {
    id: "2026-12-25-a",
    date: "December 25, 2026",
    tag: "fix",
    title: "Fewer bank alerts missed",
    summary:
      "The text for your Gmail filter now also catches contactless NETS payments. Copy it again from Money → Payments → Bank alerts and replace your old filter.",
    items: [
      "When the bank doesn't name the shop, the payment waits in Review with its amount and day.",
      "Bank alerts now says which payments your bank may never email about, and how to fill them in.",
    ],
  },
  {
    id: "2026-12-24-i",
    date: "December 24, 2026",
    tag: "fix",
    title: "Back online by itself",
    summary: "After your connection dropped, the \"You're offline\" page could stay up until you tapped Try again. It now keeps checking and opens your page once you're connected.",
  },
  {
    id: "2026-12-24-h",
    date: "December 24, 2026",
    tag: "improvement",
    title: "A new look for messages",
    summary: "The short messages that say something was saved, deleted or went wrong are now small dark pills, or light ones in dark mode.",
    items: [
      "They cover less of the page, and Undo is easier to tap.",
      "Problems and warnings have a close button. Swipe the others away, or let them leave by themselves.",
    ],
  },
  {
    id: "2026-12-24-g",
    date: "December 24, 2026",
    tag: "improvement",
    title: "Undo, shortcuts and small touches",
    summary: "Change your mind after deleting or refiling something, get to common tasks faster, and see that what you did worked.",
    items: [
      "Undo: after you delete a payment or workout, split a payment or change its category, an Undo button shows for a few seconds. Deleting them no longer asks first.",
      "Hold a tab on your phone for its shortcuts, such as Add a payment or Log a workout.",
      "Pull a page down from its top to refresh it.",
      "Amounts and bars move to their new value, a new payment or workout slides into its list, and Save shows a tick.",
    ],
  },
  {
    id: "2026-12-24-f",
    date: "December 24, 2026",
    tag: "improvement",
    title: "The tab selector glides",
    summary:
      "On your phone, the coloured pill in the bottom bar now glides to the tab you tap and changes colour on the way, in step with the page.",
    items: ["Side panels, arrows, bars and finished tasks move smoothly again. An old colour setting had been making them jump."],
  },
  {
    id: "2026-12-24-e",
    date: "December 24, 2026",
    tag: "improvement",
    title: "Split a payment properly",
    summary:
      "Swipe a payment left and tap Split, or open it, to say how many people shared it or what your part was. Your share counts in the payment's own category, and the rest under Split with friends until they pay you back.",
    items: [
      "On phones, the + button now fades as you scroll, just as far as you do, and comes back the same way.",
      "Trending picks up stories from outside your feeds again.",
    ],
  },
  {
    id: "2026-12-24-d",
    date: "December 24, 2026",
    tag: "improvement",
    title: "Smoother to use, in many small ways",
    summary: "Lists open beside what you pick on a computer, payments can be filed with a swipe on a phone, and Mind now looks like the other tabs.",
    items: [
      "On a wide screen, a payment, activity or gym session opens next to its list. On a phone, the row you tap grows into its page.",
      "On a phone, swipe a payment left to change its category or split it with friends.",
      "Money's Activity is now called Payments, shows what each day cost, and Money starts with this month's spending.",
      "On a phone, changing tabs slides both pages across side by side, and the account menu fades in over the whole screen, line by line.",
      "In Mind, one tap on Feeds lists its other screens, and everything that shapes the Daily Brief is in one menu beside the greeting.",
      "Ticks draw themselves, finished tasks fold away, flashcards flip, charts bend from one period to the next, and a new level fills its ring.",
      "On Android, the phone gives a light tap when something is saved or done. All of it stays still if you turn motion off.",
    ],
  },
  {
    id: "2026-12-24-c",
    date: "December 24, 2026",
    tag: "improvement",
    title: "See whether the weekly backup worked",
    summary: "For whoever runs the app, Settings → Help → Connections now shows when everything was last backed up, and says so if a week was missed.",
  },
  {
    id: "2026-12-24-b",
    date: "December 24, 2026",
    tag: "fix",
    title: "Steadier on a slow phone or connection",
    summary: "Less code to download when you open the app, and three annoyances are gone.",
    items: [
      "Scrolling while the app is still starting no longer jumps back to the top.",
      "If the connection drops while a payment or gym session is saving, the app tells you it may already be saved, so you don't add it twice.",
      "A task you tick by mistake on Home can be unticked again.",
    ],
  },
  {
    id: "2026-12-24-a",
    date: "December 24, 2026",
    tag: "improvement",
    title: "Fix feeds that stopped updating",
    summary: "Feeds now lists the ones that aren't updating, with the reason in plain words and a way to fix each one.",
    items: [
      "Look for a new address finds where a feed has moved on its site, and keeps the articles you have.",
      "If you unfollow a feed, articles you saved to your Directory keep their text.",
      "Trending can read Google News and Hacker News again.",
    ],
  },
  {
    id: "2026-12-23-t",
    date: "December 23, 2026",
    tag: "improvement",
    title: "Faster tabs that stay up to date",
    summary:
      "Home opens at once instead of waiting for Body's server to wake up, and the tabs switch faster and refresh themselves.",
    items: [
      "Home and Body show your last figures straight away, then fill in the latest by themselves.",
      "A tab you come back to shows new figures without a reload, also after the app was in the background.",
      "Ask keeps your conversation when you visit another tab, and goes on writing its answer meanwhile.",
      "Tabs open where you left off. Tap the open tab's button to go back to its top.",
      "Without a connection, a screen that isn't on your phone says so and lists the ones that are.",
    ],
  },
  {
    id: "2026-12-23-s",
    date: "December 23, 2026",
    tag: "improvement",
    title: "Home’s sections are easier to tell apart",
    summary: "Each section now has its own box, an icon, and a soft hint of its tab’s colour, such as violet for the Daily Brief and green for your daily result.",
  },
  {
    id: "2026-12-23-r",
    date: "December 23, 2026",
    tag: "fix",
    title: "More of Home fits on a phone",
    summary: "The numbers beside the chart take less room, so Today no longer ends underneath the tab bar on many phones.",
    items: ["A very small gain or loss now shows as, say, −0.02% instead of −0.0%."],
  },
  {
    id: "2026-12-23-q",
    date: "December 23, 2026",
    tag: "feature",
    title: "More about each stock and fund you own",
    summary: "Open a holding to see up to five years of prices with your own trades on them, how it has moved, its dividends and where it stands in its year.",
    items: [
      "These come from Yahoo Finance and are checked against your broker’s price. If the two don’t fit, Yahoo’s figures are left out.",
      "Only the symbol is sent to Yahoo, never how much you own.",
    ],
  },
  {
    id: "2026-12-23-p",
    date: "December 23, 2026",
    tag: "improvement",
    title: "Body shows what you worked, and what changed",
    summary: "Gym sessions show the muscles you trained, front and back. Trends now tells you what changed and whether that’s good, before it shows you a chart.",
    items: [
      "Muscles worked: strong blue for the main ones, pale blue for those that helped.",
      "Trends: what stands out, your training week by week, and your sleep, heart rate, fitness and lifts against your usual.",
      "Every kind of activity has its own icon.",
      "On a computer, screens you open from another one now have a link back.",
    ],
  },
  {
    id: "2026-12-23-o",
    date: "December 23, 2026",
    tag: "improvement",
    title: "A newer AI model for everyone",
    summary: "DeepSeek V4.1 Flash now writes everyone's answers, brief, flashcards and quizzes. Claude still does web searches, and steps in when DeepSeek can't answer.",
    items: ["Only the person who runs this app can pick a different model."],
  },
  {
    id: "2026-12-23-n",
    date: "December 23, 2026",
    tag: "feature",
    title: "Connect moomoo",
    summary: "Your moomoo holdings, trades and dividends can now sit beside the rest of your investments. The app can only read them, never trade.",
    items: [
      "Go to Money, then Investments, and choose Connect moomoo. You sign in on moomoo's own page.",
      "Allow reading and leave trading off, or the app turns the sign-in down.",
      "moomoo ends the sign-in after about two weeks. The app tells you when to sign in again, and your holdings stay.",
    ],
  },
  {
    id: "2026-12-23-m",
    date: "December 23, 2026",
    tag: "improvement",
    title: "OCBC files, and the logo on Home",
    summary: "Files from OCBC now keep the name of the shop or person you paid. On a phone, Home shows the app's logo and name at the top.",
  },
  {
    id: "2026-12-23-l",
    date: "December 23, 2026",
    tag: "improvement",
    title: "A new icon in four colours",
    summary: "The triangle inside the logo now mixes the colours of Body, Mind, Money and Ask.",
    items: [
      "The app icon, the browser tab and the logo all have it, on white in the light theme and black in the dark one.",
      "Still seeing the old icon on your phone? Remove the app from your home screen and add it again, then sign in and turn the evening reminder back on. Your data stays in your account.",
    ],
  },
  {
    id: "2026-12-23-k",
    date: "December 23, 2026",
    tag: "feature",
    title: "More colour, and what you’ve trained",
    summary: "Each tab has its own colour now, and Body shows which parts of you got work lately.",
    items: [
      "Body is orange, Mind violet, Money green and Ask plum, whichever colours you picked in Settings. Your triangle on Home shows its three stats in colour.",
      "Body has a figure with the parts you trained in the last 14 days, each in its own blue, and how many sets they got.",
      "The Gym log says which part each exercise trains.",
      "Today on Home, and Strength and Stamina in Body, are simple lists.",
      "Prefer one colour? Turn off Tab colours in Settings, under Appearance.",
    ],
  },
  {
    id: "2026-12-23-j",
    date: "December 23, 2026",
    tag: "feature",
    title: "Your training plan, and your next gym session",
    summary: "Body now shows the plan you follow in Garmin, and the gym log suggests what to lift next.",
    items: [
      "Training plan is on Body: the coming days, ticked off as you do them.",
      "Next session is in the Gym log. It takes the workout you haven’t done for longest and suggests each weight from last time. Start with this fills it in for you.",
      "What goes together is in Your week on Home. It compares your own days, such as how long you sleep after training, and stays quiet until there’s enough to go on.",
    ],
  },
  {
    id: "2026-12-23-i",
    date: "December 23, 2026",
    tag: "feature",
    title: "Regular bills and savings goals",
    summary: "Money finds the payments that keep coming back, and helps you save towards something.",
    items: [
      "Regular bills is in Insights: what you pay every month, when it’s next due, and what went up in price.",
      "Savings goals are on Money’s Overview. Give one an amount and a date to see what it takes each month.",
      "Your net worth is now hidden until you tap Show.",
    ],
  },
  {
    id: "2026-12-23-h",
    date: "December 23, 2026",
    tag: "feature",
    title: "Add cards and shortcuts to Home",
    summary: "Home can now show more of your day, such as a short version of your Daily Brief. Tap Edit Home at the bottom of Home to choose what you see.",
    items: [
      "The Daily Brief card shows the top story, the next headlines and when it was written. Tap it to read the rest.",
      "Shortcuts are up to eight buttons for what you do most, such as logging a workout, writing a note or adding a payment.",
      "Other cards to add: budgets, what you were reading, tasks from your notes, and your latest activities.",
      "Drag everything into the order you like. It follows your account to your other devices.",
    ],
  },
  {
    id: "2026-12-23-g",
    date: "December 23, 2026",
    tag: "improvement",
    title: "See your connections, and take your data with you",
    summary: "Settings now shows what brings your data in and when each last worked, and lets you download what the app keeps about you.",
    items: [
      "Settings → Help → Connections covers Garmin, Apple Health, bank alerts, brokers, feeds and the nightly stats in one list.",
      "Settings → Backup and reset has a full download, and your transactions for a spreadsheet.",
      "A payment that seems to be here already is asked about instead of added twice, whether it came from an alert, a file or by hand.",
      "Ask tells you when Claude answered in place of the model you chose, and when part of your data couldn't be read.",
      "Nightly stats and daily updates are tried again by themselves if they fail.",
      "The text of bank emails is cleared after 30 days.",
    ],
  },
  {
    id: "2026-12-23-f",
    date: "December 23, 2026",
    tag: "improvement",
    title: "More of Home fits on your phone",
    summary:
      "Your double and its three numbers now sit side by side in the top half of the screen, so what needs doing today is in view without scrolling.",
  },
  {
    id: "2026-12-23-e",
    date: "December 23, 2026",
    tag: "feature",
    title: "See where your money goes, over time",
    summary:
      "Money has a new Insights screen, with a picture of your money flowing in and out. Pick a week, month, quarter or year, and step back through the earlier ones.",
    items: [
      "Each one is compared with the one before, and it names the category that made the difference.",
      "It shows the places you spend the most, your largest payments, and what a usual week looks like.",
      "Tap a category or a place to see the payments behind it.",
      "Tithes stay apart from spending here too, and moving money between your own accounts isn't counted.",
      "Also fixed: losing your connection just as something was saved could replace the app with an error screen. It now opens the page again by itself.",
    ],
  },
  {
    id: "2026-12-23-d",
    date: "December 23, 2026",
    tag: "feature",
    title: "An easier start, and sample data to look around in",
    summary:
      "New people now begin with one short screen and can open an account full of made-up data. You can too: it is under Help in Settings, and your own data stays apart.",
    items: [
      "Getting started is a short list on Home that ticks itself off as you do things. Hide it any time, or replay it from Settings.",
      "Screens with nothing in them say what goes there and have one button to begin.",
      "Your brief in Mind begins with one step: follow a site you like, and the first one is written straight away.",
      "Body asks what you record workouts with first, so nobody without a Garmin meets a Garmin sign-in.",
      "Leaving a new note straight away no longer leaves an empty one behind.",
    ],
  },
  {
    id: "2026-12-23-c",
    date: "December 23, 2026",
    tag: "feature",
    title: "Make it yours",
    summary:
      "Settings is new. Pick one of five looks, or change any part of the app and watch it happen as you go. Your choices follow you to every device.",
    items: [
      "Your own accent colour, adjusted if it would be hard to read. Fonts, text size, spacing, corners and cards too.",
      "Reorder or hide the tabs, the screens in the menus and the sections on Home. Choose the screen the app opens on.",
      "On a computer, fold the sidebar or drag its edge, and set your own keyboard shortcuts.",
      "Change a setting straight from the search window: try typing \u201cdark\u201d or \u201ccompact\u201d.",
      "Search every setting, reset one section or everything, and save your settings as a file.",
    ],
  },
  {
    id: "2026-12-23-b",
    date: "December 23, 2026",
    tag: "improvement",
    title: "A new logo and app icon",
    summary:
      "The triangle from Home, inside the bigger one you are growing into. The icon is white in the light theme and black in the dark one.",
    items: [
      "The icon in a browser tab changes along with your theme.",
      "Your home screen keeps the icon it was given. For the new one, remove the app from your home screen, open it in your browser, pick the theme you want there, and add it again.",
      "Removing the app can turn off your evening reminder, so check it in Settings afterwards.",
    ],
  },
  {
    id: "2026-12-23-a",
    date: "December 23, 2026",
    tag: "improvement",
    title: "Check that your bank alerts get through",
    summary:
      "Bank alerts now shows whether emails reach the app and whether Gmail forwards them by itself. Send a test to see how the app reads one, without adding anything.",
    items: [
      "If you made the Gmail filter earlier, replace its search text with the new one on that screen. The old text missed PayNow, NETS and money received.",
      "The app now reads PayNow, NETS and incoming transfer alerts from DBS and POSB.",
      "The latest emails and what became of each are listed there too.",
    ],
  },
  {
    id: "2026-12-23",
    date: "December 23, 2026",
    tag: "feature",
    title: "Transactions that file themselves, and a place for tithes",
    summary:
      "The app now files most imported payments and bank alerts by the name of the place. Tithes have their own category and total, apart from your spending.",
    items: [
      "Already have a long list to review? Open Review and tap File for me.",
      "Everything it files is listed under Filed for you, where you can check it, change it or put it all back.",
      "Payments to a church go to Tithes. Money shows this month, this year and the share of what came in.",
      "Small PayNow payments to and from friends go to Split with friends, so what they pay back lowers what you spent.",
    ],
  },
  {
    id: "2026-12-22-v",
    date: "December 22, 2026",
    tag: "improvement",
    title: "Clearer from the first minute, and nothing typed gets lost",
    summary:
      "We went through every screen as a brand-new person and fixed what was confusing, broken or a dead end.",
    items: [
      "A half-typed note, workout, transaction, flashcard edit or question is still there when you come back, even after closing the app.",
      "New notes open ready to name, stay open after a reload, and leave nothing behind if you don't type.",
      "Sign-in, sign-up and password reset say what went wrong beside the field, and what to do next.",
      "Review counts the cards you actually did, and brings back the ones you got wrong.",
      "Empty screens now have a button for the next step, and budgets come with starter categories.",
      "Finding and adding feeds works properly on a phone, and accepts any way of writing an address.",
      "Tapping a link while a missing page was still loading could crash the whole app. It now opens the link.",
      "Buttons, fields and corners in Mind, Ask and Settings now look like the ones in Home, Body and Money.",
      "Tasks and the study calendar now go by your own date. Early in the morning they could be a day behind.",
      "Search shows your notes as plain text, and the row you reach with the keyboard is outlined in Body and Money.",
      "In Today, Desks are now called Topics, and the reading time says what it is.",
      "The calendar starts on Monday.",
    ],
  },
  {
    id: "2026-12-22-u",
    date: "December 22, 2026",
    tag: "feature",
    title: "Apple Health in Body",
    summary:
      "Sleep, heart rate, steps, weight and workouts from an iPhone or Apple Watch now count in Body, with or without Garmin.",
    items: [
      "Bring in years of history with the Health app's own export.",
      "Your iPhone can send new figures by itself, through an app or a Shortcut.",
      "Where Garmin and Apple both have a day, Garmin's figures are used.",
    ],
  },
  {
    id: "2026-12-22-t",
    date: "December 22, 2026",
    tag: "feature",
    title: "Bring in past months from your bank's files",
    summary:
      "Money can read the CSV files your bank lets you download, so the months before your alerts started aren't empty.",
    items: [
      "Choose one file or several under Transactions, Import. DBS and POSB files work best.",
      "Payments you already have are skipped, so overlapping files are fine.",
      "Pick a category once for each place and it files all of that place's payments.",
      "Every import can be removed again in one tap.",
    ],
  },
  {
    id: "2026-12-22-s",
    date: "December 22, 2026",
    tag: "feature",
    title: "Ask about yourself",
    summary:
      "Ask has its own tab and answers from your whole life here: training, sleep, skills, study, notes, articles and money totals.",
    items: [
      "Under each answer you see which of your data it looked at, with a link to it.",
      "Money goes to the AI only when you ask about it, and only as monthly totals, budgets and percentages. Single payments, account names and what you hold stay in the app.",
      "The big button in Mind now writes a new note.",
      "Fixed: where your broker leaves out what you paid, you can now enter your average cost, and later trades are added to it.",
      "Fixed: the evening reminder and daily updates now run on time.",
    ],
  },
  {
    id: "2026-12-22-r",
    date: "December 22, 2026",
    tag: "feature",
    title: "Connect Tiger Brokers",
    summary:
      "Your Tiger account can sit beside IBKR in Investments, with its holdings, trades and dividends. You approve it on Tiger's own page, so your password never comes here.",
    items: [
      "It can only read. If trading is switched on when you approve it, the app turns the sign-in down.",
      "Holdings from every broker add up to one total and one daily result on Home.",
      "It updates once a day, or whenever you tap Update now.",
      "Also fixed: the time of the last update could show in the wrong time zone for a moment.",
    ],
  },
  {
    id: "2026-12-22-q",
    date: "December 22, 2026",
    tag: "fix",
    title: "Average cost and gain are right again",
    summary:
      "Some holdings showed an average cost of 0.00 and counted their whole value as gain. The cost now comes from whichever figure your broker's report fills in, or from your own trades. When neither knows, the app says so instead of guessing.",
  },
  {
    id: "2026-12-22-p",
    date: "December 22, 2026",
    tag: "feature",
    title: "No Garmin? Upload your activities",
    summary:
      "Body now works without a Garmin watch. Upload your whole Strava export, or files from almost any watch or app, and your runs, rides and gym sessions count towards Stamina and your skills.",
    items: [
      "Strava's .zip goes in as it is, and nothing is added twice",
      "Find it in Body → Activities → Upload",
    ],
  },
  {
    id: "2026-12-22-o",
    date: "December 22, 2026",
    tag: "feature",
    title: "Open any holding, activity or gym session",
    summary:
      "Tap a stock or fund in Investments, or anything in Activities and the Gym log, to see it in full.",
    items: [
      "Holdings: the price over time against your average cost, your gain, your trades and the dividends it paid",
      "Runs, rides and the rest: the route, laps, heart rate, pace, climb and heart rate zones, beside what is usual for you",
      "Gym sessions: every set, how your best one compares with last time, and which lifts are your best so far",
      "Older activities fetch their details from Garmin the first time you open them",
      "To change a gym session, open it and tap Edit sets",
    ],
  },
  {
    id: "2026-12-22-n",
    date: "December 22, 2026",
    tag: "fix",
    title: "Activities opens again",
    summary:
      "Activities in Body showed an error instead of your Garmin history. It now lists everything, and the app also runs on newer, safer versions of the software underneath it.",
  },
  {
    id: "2026-12-22-m",
    date: "December 22, 2026",
    tag: "feature",
    title: "A new Home, with your double at the top",
    summary:
      "Home now shows your three stats as a shape, with a dashed outline of you 90 days ago. Below it are one thing worth doing, your day at a glance and what each day did to your money.",
    items: [
      "Your double, the numbers and the rest of the page build up when you open the app. If you've turned motion off, everything is simply there",
      "One suggestion at a time, drawn from Body, Mind, Money and your skills. Tap Something else for the next",
      "Today shows your readiness, cards due, what's left to spend and payments to sort, plus anything in Money that needs you",
      "Daily result shows what your investments did at the last close and what you spent, for the last seven results of each",
      "Money amounts are hidden until you tap Show amounts. Home remembers your choice",
      "Each skill says how long until its next level, at the pace of your last four weeks",
    ],
  },
  {
    id: "2026-12-22-l",
    date: "December 22, 2026",
    tag: "feature",
    title: "All your Garmin activities, and a brief that explains itself",
    summary:
      "Every activity from your watch now appears in Body, whatever the sport. If the model you chose can't write your brief, Claude writes it and tells you why.",
    items: [
      "Activities is a new screen in Body with your whole history. Filter it by type and page back as far as it goes",
      "Gym sessions, runs and other activities from Garmin are read properly now. Before, they arrived without a type or a time, so none of them showed up",
      "A brief section that fails says what went wrong and gives a reference you can find in Settings → Problems",
      "Body waits for its server to wake up instead of showing an error on your first visit",
      "Bank alerts can confirm your forwarding address with Gmail's link as well as its code",
    ],
  },
  {
    id: "2026-12-22-k",
    date: "December 22, 2026",
    tag: "fix",
    title: "Password reset links work again",
    summary:
      "The link in a password reset email now opens the right page. If it has expired or was already used, the sign-in page says so and offers a new one.",
  },
  {
    id: "2026-12-22-j",
    date: "December 22, 2026",
    tag: "improvement",
    title: "Easier to read, on every screen",
    summary:
      "Every screen was checked on a phone and a computer, in light and dark. Text is larger and clearer, and nothing is cut off on a phone.",
    items: [
      "Buttons, lists and labels share one typeface. The reading font you picked in Settings is now for articles, notes, answers and the daily brief",
      "Small capitals and tiny text are gone, and warnings are readable in dark mode",
      "On a phone, Study's tabs have names and the row of screens keeps the one you are on in view",
      "Home and Body use the full width on a computer",
      "The app follows your device's light or dark setting until you choose one",
      "Fixed a rare crash when opening Feeds or Directory",
    ],
  },
  {
    id: "2026-12-22-i",
    date: "December 22, 2026",
    tag: "fix",
    title: "Easier typing and tapping",
    summary:
      "Typing in Chinese or Japanese, Enter now confirms the word instead of sending your question or saving a name half-written. Small buttons are easier to tap on a phone.",
    items: ["Screen readers now read out the Study tabs, the Ask model picker and the Reduce motion setting"],
  },
  {
    id: "2026-12-22-h",
    date: "December 22, 2026",
    tag: "fix",
    title: "Every tap counts",
    summary:
      "Tapping a button the moment a screen appears now works, even while the app is still starting. Buttons no longer stay greyed out after a save that worked.",
  },
  {
    id: "2026-12-22-g",
    date: "December 22, 2026",
    tag: "improvement",
    title: "Errors that say what went wrong",
    summary:
      "When something fails, the message now says what couldn't be done and why, with a short reference. Settings has a new Problems page that keeps the last 30 days.",
    items: [
      "Copy a problem's details in one tap and send them on to get it fixed",
      "Losing your connection, a slow server and an out-of-date page each get their own message",
      "Details leave out what you typed, and your passwords",
    ],
  },
  {
    id: "2026-12-22-f",
    date: "December 22, 2026",
    tag: "improvement",
    title: "Smoother motion",
    summary:
      "Screens slide the way you're heading, bars and charts grow into place, and rows open gently. Nothing waits for an animation, and your device's reduced motion setting is respected.",
  },
  {
    id: "2026-12-22-e",
    date: "December 22, 2026",
    tag: "improvement",
    title: "Smoother to get around",
    summary:
      "A pass over the whole app to make the four tabs feel like one. Getting back, finding things and reading dates now work the same everywhere.",
    items: [
      "Screens opened from another one have a Back link at the top on phones",
      "Search and keyboard shortcuts reach Home, Body and Money, not only Mind",
      "Early-morning workouts count toward the right day from the very first visit",
      "Several skills levelling up at once share one celebration",
      "Settings, the gym log and forms fit a phone properly, and the guide and tour cover every tab",
    ],
  },
  {
    id: "2026-12-22-d",
    date: "December 22, 2026",
    tag: "feature",
    title: "Meet your double",
    summary:
      "Home is now a character sheet: Strength, Stamina and Knowledge, and the skills you're working on. Every hour you put into a skill moves it up a level.",
    items: [
      "Create your double, pick a few skills, and link them to Garmin activities or tags in Mind so hours count by themselves",
      "The evening check-in is already filled in: confirm it with one tap, or tap a skill to correct it",
      "Skills climb from Novice to Master, with a moment to enjoy each new level",
      "Your week, every Sunday: what moved and where the hours went",
      "An optional evening reminder, sent only if you haven't checked in",
    ],
  },
  {
    id: "2026-12-22-c",
    date: "December 22, 2026",
    tag: "feature",
    title: "The Money tab",
    summary:
      "Net worth, spending and investments in one place, private to you. Forward your bank's alert emails and payments arrive by themselves.",
    items: [
      "Overview shows net worth over time, cash flow, and this month's spending against your budgets",
      "DBS and POSB alerts become transactions; anything uncertain waits for you and changes no balance",
      "Pick a category once and the same place is filed for you next time, or write your own rules",
      "Connect IBKR to see holdings, gains and dividends, updated every day",
    ],
  },
  {
    id: "2026-12-22-b",
    date: "December 22, 2026",
    tag: "feature",
    title: "The Body tab",
    summary:
      "Your training now has a home. Connect Garmin once, and Body shows how ready you are, how strong and how fit, and keeps your gym log.",
    items: [
      "Strength and Stamina are scored from 0 to 100, and say what is missing while there is too little to go on",
      "Open the gym log after training and today's session is already filled in from your watch; fix the weights and save",
      "Workouts can be logged by hand too, and the recording joins them when your watch catches up",
      "Set a race goal or your bodyweight from Stamina and Strength",
      "Trends for readiness, fitness, sleep, heart-rate variability, weight and steps",
    ],
  },
  {
    id: "2026-12-22-a",
    date: "December 22, 2026",
    tag: "feature",
    title: "New navigation and a Home tab",
    summary:
      "The app is now organised into tabs. Everything you already use lives under Mind, and Home shows your week at a glance.",
    items: [
      "On a phone, tabs run along the bottom, with Today, Read, Ask and Study at the top of Mind",
      "Search and your account menu are at the top of every screen on a phone, and in the sidebar on a computer",
      "Home shows your reading time and cards reviewed over the last 7 days; Strength, Stamina and Knowledge read \"Calibrating\" until there is enough data",
      "Reading time counts only while an article or note is on screen and you are actively reading it",
    ],
  },
  {
    id: "2026-12-22",
    date: "December 22, 2026",
    tag: "improvement",
    title: "A simpler app",
    summary:
      "Doppelgänger now concentrates on reading, asking and studying. Several extras have been removed to make room for the Home, Body and Money tabs.",
    items: [
      "Rabbithole, ThinkTank, the Knowledge Map, and XP with its levels and streaks are gone",
      "ePubs are ordinary documents now: searchable, askable and readable as text, without the page-turning book reader",
      "The Windows, Mac and Linux desktop app is retired; install the web app to your home screen instead",
      "Trending, the Daily Brief, Ask, the Directory and Study all stay",
    ],
  },
  {
    id: "2026-12-13",
    date: "December 13, 2026",
    title: "Second Brain is now Doppelgänger",
    tag: "improvement",
    summary:
      "The app has a new name and a new home for your data. Your notes, feeds, flashcards and settings come with you unchanged; body and money tabs arrive in later updates.",
    items: [
      "Only invited accounts can sign in.",
      "Your library now lives on the same server as your health data, ready for the new tabs.",
    ],
  },
  {
    id: "2026-09-19",
    date: "September 19, 2026",
    title: "Semantic search keeps a rolling month, and stops growing forever",
    tag: "improvement",
    summary:
      "Every article the app had ever seen kept a search vector for good, and that was the largest thing in the database. Articles now keep theirs for a month, and keep it permanently the moment you star, save, open or file them.",
    items: [
      "Nothing about your articles changes — they stay in your feeds with their titles and text, and searching by word still finds every one of them.",
      "What an expired article loses is its place in meaning-based search and in the Related panel. Star it, save it for later, open it, or add it to your Directory and it comes back on the next refresh.",
      "Ask is untouched: it only ever searched things you had saved to your Directory, and those keep their vectors forever. The Daily Brief is untouched too.",
      "Meaning-based search results are now exact rather than approximate, so the closest match really is the closest one. On a big library a search takes a few tens of milliseconds longer.",
    ],
  },
  {
    id: "2026-09-16-d",
    date: "September 16, 2026",
    title: "Sign-in links can only ever send you back into the app",
    tag: "fix",
    summary:
      "The address you land on after signing in was taken from the link you clicked without being checked. A carefully written link could have sent you to another site straight after a successful sign-in. It is now restricted to pages inside the app.",
  },
  {
    id: "2026-09-16-c",
    date: "September 16, 2026",
    title: "Feeds that only ever showed one article now show all of them",
    tag: "fix",
    summary:
      "Some feeds leave the hidden id field on their items blank. We were treating that blank as a real id, so every article in such a feed looked like the same article and only the first one was ever kept. Those feeds now import properly.",
    items: [
      "Articles from affected feeds will appear on the next sync.",
      "Items with a blank headline now read \"Untitled\" instead of showing as an empty row, and a feed with no name of its own falls back to its website address.",
    ],
  },
  {
    id: "2026-09-16-b",
    date: "September 16, 2026",
    title: "Old read articles are actually cleared out now",
    tag: "fix",
    summary:
      "Feeds were meant to clear out articles you had already read and left alone. That clean-up silently failed every time it ran, so nothing was ever removed and libraries grew without limit. It works now, and keeps a rolling month of read articles.",
    items: [
      "Articles you starred, put in Read Later, or saved to your Directory are kept no matter how old they are. Unread articles are never removed at any age.",
      "Your XP, level, streak, stat block, achievements and Study figures are unaffected by the clean-up — they are counted as you earn them, not recounted from articles later. Feed quality scores now measure the same month that is kept, so clearing out old articles cannot change them either.",
      "On the desktop app, the indexes that keep Feeds and the Directory quick were not being created at all, so both got slower as your library grew. They are created properly now.",
    ],
  },
  {
    id: "2026-09-16-a",
    date: "September 16, 2026",
    title: "Ask follows the connections you made",
    tag: "fix",
    summary:
      "Ask was supposed to follow your own links, tags and folders out from whatever it found, so it could reach a note that never uses your words but sits next to three that do. That step silently did nothing. It works now.",
    items: [
      "Asking a question now pulls in items connected to the ones it found — linked from a note, filed under the same tag, or sitting in the same folder — and tells you which connection it followed.",
      "Searching your library for several words at once no longer quietly skips the plain word-match pass, so short and unusual phrasings find more.",
    ],
  },
  {
    id: "2026-09-16",
    date: "September 16, 2026",
    title: "Your library takes up less than half the storage",
    tag: "improvement",
    summary:
      "The same library now fits in a fraction of the space it did before, so a big collection of feeds and saved reading stops bumping into storage limits. Nothing was removed, and search and Ask work exactly as before.",
    items: [
      "The index behind semantic search — the thing that finds related reading and answers questions about your library — was by far the biggest thing stored. It is now roughly a third of its former size, with no change to the results you get.",
      "A copy of every article's title and opening lines was being kept a second time, purely as leftovers. It is gone.",
      "Two indexes on your articles that could never be picked over the ones next to them have been removed, which also makes syncing feeds a little lighter.",
    ],
  },
  {
    id: "2026-08-31-d",
    date: "August 31, 2026",
    title: "Folders full of books open on the shelf, and open faster",
    tag: "improvement",
    summary:
      "A folder that is mostly books now opens as a shelf of covers instead of a list of titles, book folders load noticeably quicker however many books you add, and uploads show a real progress bar.",
    items: [
      "A folder that is mostly books opens on the shelf. Walk into a folder of notes and you get the list back. Pick a view yourself and it stays picked.",
      "Uploading a book now shows how far along it is, not just a spinner — the bar fills as the file goes up, then says it is processing while the book is unpacked. It sits in the strip at the top of the app, so you can carry on working or leave the page.",
      "Book folders open faster, and stay fast as the library grows. Opening a book is quicker too.",
      "Books with no cover art no longer make the app go looking for one.",
      "Books on the board now show their author instead of the first stray lines of a title page.",
    ],
  },
  {
    id: "2026-08-31-c",
    date: "August 31, 2026",
    title: "See where a sort put everything, and stop losing your page",
    tag: "improvement",
    summary:
      "After a sort you can now see exactly which items went into which folder, and put it all back from there. And tapping the middle of a book to check your progress no longer skips you forward a page.",
    items: [
      "“See what moved” after any sort — both sorting unsorted items and reorganising everything — listing every item that moved, which folder it landed in and where it came from, plus anything left where it was and any empty folders cleared out. Undo is in that same window, so you can look before deciding.",
      "It’s on the notification when a sort finishes, and stays available in the sort window afterwards, because the notification is long gone by the time you’ve opened two folders and started wondering.",
      "Fixed: tapping the middle of a book to bring the bars back was nudging you forward a page. The bars now sit over the page instead of squeezing it, so showing them never re-flows the text under you.",
    ],
  },
  {
    id: "2026-08-31-b",
    date: "August 31, 2026",
    title: "A quieter page, and a reader that knows where you are",
    tag: "improvement",
    summary:
      "The bars around a book now get out of the way while you read, the contents list ticks off the chapters you have finished, and the footer tells you how long is left in this one. Plus typeface, line spacing and margins.",
    items: [
      "The top and bottom bars get out of the way while you read, and come back when you move the mouse or tap the middle of the page — on a phone that hands the book most of the screen back.",
      "The contents list ticks the chapters you have actually finished, so it reads as a map of where you have been rather than a flat list.",
      "“About 12 min left” in the footer, for this chapter rather than the whole book — the number you actually want at eleven at night.",
      "Typeface (serif or sans), line spacing and margins, in the reading settings. These three follow you to every book; type size and page colour still belong to the book you set them on.",
      "Reopening a book says where it is picking up, instead of dropping you mid-paragraph with no idea where you are.",
      "The very first book you open shows, once, where to tap to turn the page and where the menus are.",
      "Closing a book takes you back to the folder you opened it from, not to the top of your Directory.",
    ],
  },
  {
    id: "2026-08-31-a",
    date: "August 31, 2026",
    title: "Chapters pay as you read, and any passage can explain itself",
    tag: "feature",
    summary:
      "Reaching the end of a chapter now earns XP, so a book rewards the evenings that read it rather than only the day you finish. And selecting any passage lets you ask what it means, answered from the book itself.",
    items: [
      "Finish a chapter and you get 12 XP, shown briefly above the progress bar rather than as a toast over what you are reading. Each chapter pays once, only once you reach the end of it, and front matter shorter than a few hundred words does not count. A new badge for 100 chapters.",
      "Select a passage and press the sparkle: the reader explains it in a panel beside the page — who that person was, what the term means, what the sentence is actually saying. You can ask a follow-up about the same passage.",
      "The explanation only ever draws on the chapter you are in and the ones before it, so it cannot spoil a book for you even with the spoiler setting off. It uses earlier parts of the book itself, which is how a character introduced three hundred pages ago gets recognised.",
    ],
  },
  {
    id: "2026-08-31",
    date: "August 31, 2026",
    title: "Finishing a book pays properly, and sorting runs in the background",
    tag: "feature",
    summary:
      "A finished book is now the biggest single XP award in the app, scaled by how long the book actually was. Sorting your Directory moved into the background, learned to build folders from scratch, and can now be undone.",
    items: [
      "Mark a book read and you get hundreds of XP — a short book pays 120, a long one up to 600 — credited to the skill that book belongs to, with three new badges for your first, fifth and twenty-fifth book. It pays once per book, so putting one back on the pile and finishing it again is not a way to farm it.",
      "Sorting now runs in the background: start it, close the dialog, and carry on. A progress strip at the top of the app counts items as they are filed, it survives changing page or reloading, and a summary lands when it is done.",
      "Sorting builds folders when there are none. A brand-new library with nothing in it but loose items now gets a structure proposed for it, instead of being told there was nothing to suggest.",
      "New: sort the whole Directory, not just the loose items. It rethinks the structure across everything you have, re-files items that were already in folders, and optionally clears out folders left holding nothing.",
      "Undo. Every sort records where each item came from, so one press puts the whole thing back — folders it removed included. The undo is on the finish notification and stays available in the sort dialog afterwards.",
    ],
  },
  {
    id: "2026-08-30-c",
    date: "August 30, 2026",
    title: "Mark up a book, search it, and see your library",
    tag: "feature",
    summary:
      "Highlights and margin notes that leave the book as a real note, a search across the whole book that lands on the page, and a shelf of your library by cover.",
    items: [
      "Select any passage to highlight it in one of four colours, and add a note to it. Tap a highlight to recolour it, write on it, or remove it.",
      "Highlights do not stay stuck in the reader: one press writes every one of them into an ordinary note in your Directory, grouped by chapter with your own notes underneath and a link back to the book — so they are searchable, linkable, and answerable by Ask like anything else.",
      "Search the whole book from the reader. A result opens the chapter and turns to the page the phrase is actually on.",
      "A shelf view for the Directory: your books as covers, with how far through each one you are, and a tick on the ones you have finished.",
      "Turn the last page and the reader asks whether you have finished, instead of leaving you to find the setting.",
    ],
  },
  {
    id: "2026-08-30-b",
    date: "August 30, 2026",
    title: "A proper contents list, and a two-page spread",
    tag: "improvement",
    summary:
      "The reader now uses the book’s own table of contents instead of a list of its files, reads as two pages side by side on a wide screen, and lets you mark a book read when you finish it.",
    items: [
      "Contents: what the author called the contents, in their order and their nesting — not a list of the book’s internal files with the cover page numbered as Chapter 1. Entries that point partway into a chapter now land where they point.",
      "On a wide screen a book opens as two pages side by side, with the text held to a readable width instead of running the whole way across the window.",
      "Mark a book read when you finish it, from the book’s page or from the reader. Finished books show it on the shelf.",
      "Books on the shelf lead with a larger cover, and show only what you need before opening one: cover, title and tags.",
    ],
  },
  {
    id: "2026-08-30",
    date: "August 30, 2026",
    title: "Read ePubs as books",
    tag: "feature",
    summary:
      "An ePub used to arrive as one long wall of text with the book itself thrown away. Now it opens in a proper reader: real pages you turn, a contents list, your place kept, and the cover on the shelf.",
    items: [
      "Turn pages: arrow keys, a swipe, or a tap near either edge. Where you stopped is remembered and is still right after you change the type size, rotate the phone, or pick the book up on another device — it remembers the words you were on, not the page number.",
      "Find your way: the book’s own contents list, a progress bar, and a page count. Footnote and cross-reference links inside the book work, and take you to the right chapter.",
      "Read how you like: seven type sizes, and a page that can follow the app, or be paper, or be night.",
      "Ask about the book: everything you already had for documents — Ask, Distill, flashcards, Rabbithole — works on a book. If you are reading fiction, one switch keeps the assistant to the chapters you have actually reached, so a question cannot spoil the ending.",
      "Bigger books are welcome: ePubs can now be up to 50MB, because only the chapter you are reading is ever sent to you. Books with their own fixed page designs, like comics, scroll instead of paginating. A book locked with DRM says so plainly rather than failing.",
    ],
  },
  {
    id: "2026-08-29",
    date: "August 29, 2026",
    title: "Notes that read like notes",
    tag: "feature",
    summary:
      "Writing a note used to mean typing into a plain box, and reading one meant reading it at newspaper size. Both have been rebuilt on every screen: the editor now formats as you type, notes are set at a scale meant for headings, bullets and code rather than long-form articles, and on a phone the tools sit where your thumb already is.",
    items: [
      "Formatting as you write: bold, italic and headings show their real shape instead of their asterisks and hashes. Put the cursor on a line and the raw Markdown comes back, so nothing is ever hidden from you.",
      "Shortcuts that work: Cmd/Ctrl+B for bold, +I for italic, +K to turn a selection into a link, +E for code. Enter carries on a list, a numbered list, a quote or a checklist; Tab and Shift+Tab indent inside one.",
      "Linking without remembering: type [[ and pick from your own titles. A link to a note you have not written yet is now a button that writes it and takes you there.",
      "An outline for long notes: your headings become a jump list, following along as you scroll, with a live word count and reading time. It sits beside wide notes and behind a button on narrower screens.",
      "Checkboxes you can tick: a checklist in a note is now clickable where you read it, and the title stays with you in the bar once you scroll past it.",
      "On a phone: a formatting strip rides just above the keyboard — headings, bold, lists, checklists, quotes, code, links and undo — so none of it depends on a keyboard shortcut you cannot press. Done takes you back to reading.",
      "Also on a phone: switching between writing and reading is a button under your thumb rather than a reach to the top corner, titles and spacing are sized for the screen, and what a note links back from is tucked away until you ask for it.",
    ],
  },
  {
    id: "2026-08-24-b",
    date: "August 24, 2026",
    title: "Tap any number in the brief",
    tag: "feature",
    summary:
      "The bracketed numbers in your brief now open a small card: why that story is in front of you, a button to keep the brief on it until it stops running, and a way to say it was filed under the wrong desk. That is the only new thing to learn — everything else in this update either happens on its own or turns up where you were already looking.",
    items: [
      "Why it's here: which desk claimed the story, how many of your feeds carried it, and where it ranked today. No waiting — the brief already knew all of it.",
      "Keep me on this: follows one story rather than a whole desk, so it stays in your brief even on a quiet day. It lets go by itself once the story stops running, so there is no list to tidy up.",
      "Wrong desk: that desk stops claiming the story straight away. And when a few corrections turn out to be about the same subject, the Desks menu offers to give it a desk of its own — as it does when you keep saving articles about something no desk covers.",
      "New in the brief: a short Threads section when several stories on different desks turn out to be circling the same thing — the connection a desk-by-desk brief can't otherwise make. It says so plainly when there isn't one.",
      "Quietly, in the background: feeds you actually read now count for more when the brief works out which stories matter, and each section is checked against its own sources after it lands. You'll only hear about that check if something doesn't hold up.",
    ],
  },
  {
    id: "2026-08-24-a",
    date: "August 24, 2026",
    title: "Tell the brief how you want to be written to",
    tag: "improvement",
    summary:
      "Customizing the brief used to mean replacing it: your prompt, one pass, and none of the desks, depth, clustering or repeat-removal the brief has learned since. Now you write standing instructions instead — voice, emphasis, what to leave out — and they apply to every part of the brief while everything else keeps working.",
    items: [
      'Open Instructions on Today and write one per line: "Write in British English", "always give me the second-order effect", "skip anything that is a product launch". There are one-tap examples to start from.',
      "They apply to the lead, every desk and the quick-clear list at once — and they change how the brief is written, never which stories it covers or where a citation points.",
      "Instructions are saved to your account rather than the browser, so they follow you to your phone. The old custom prompt never did.",
      "If you had written a custom prompt, it is waiting for you in the Instructions panel — nothing was thrown away — with the option to reuse it or discard it.",
    ],
  },
  {
    id: "2026-08-24",
    date: "August 24, 2026",
    title: "Add your own desks, and a brief that stops repeating itself",
    tag: "feature",
    summary:
      "You can now add desks of your own — Singapore, semiconductors, one company, whatever you actually follow — and each gets its own section written up under its own name. The brief also reads a much wider slice of your unread queue, and no longer covers the same story twice.",
    items: [
      "Add a desk from the Desks menu on Today: give it a name and the terms that belong to it. Your desks claim their articles ahead of the built-in ones, so a Singapore story is filed under Singapore rather than World Affairs.",
      "Anything the lead covers is now left out of the desks below it, and the freed space goes to a story you would not otherwise have been told about.",
      "The quick-clear list only offers what nothing else in the brief covered, so it stops handing back articles you have just read about.",
      "Every telling of one story now lands on a single desk, instead of the same event being written up twice under two headings.",
      "The brief now considers several hundred unread articles rather than at most 120, choosing the strongest stories from across all of them — and it says what it was built from at the end.",
    ],
  },
  {
    id: "2026-08-22-b",
    date: "August 22, 2026",
    title: "Reader settings open again, and Ask reads better on a phone",
    tag: "fix",
    summary:
      "The T button in the article reader now opens its font, size, and theme panel — on a phone it was opening into a hidden strip and looked broken. Ask's answers also had the long-form reading size applied to them, which was far too large on a narrow screen; they now use a size meant for reading in a chat column.",
  },
  {
    id: "2026-08-22-a",
    date: "August 22, 2026",
    title: "Ask now follows the connections between your notes",
    tag: "improvement",
    summary:
      "Ask used to judge every item on its own wording, so a note you had deliberately linked, tagged, or filed alongside a match could still be missed. It now follows those connections outward from what it finds and pulls in the strongly connected neighbours.",
    items: [
      "Sources reached this way are marked \"linked\" and say how they connect, instead of showing a match percentage they never earned.",
      "A loose connection only counts when something else backs it up — a second kind of link, or a second matching item — so related material surfaces without dragging in everything that happens to share a busy tag.",
    ],
  },
  {
    id: "2026-08-22",
    date: "August 22, 2026",
    title: "Background updates are running again",
    tag: "fix",
    summary:
      "Since the move to the new host, the scheduled jobs were being bounced to the login page instead of being let through, so feeds, trending scores, and Ask's memory of new material only updated when you did it by hand. They run on their own again.",
    items: [
      "Ask now picks up newly added articles and documents without a manual Refresh memory.",
      "Connecting to your library from an outside app works again for the same reason.",
    ],
  },
  {
    id: "2026-08-21-e",
    date: "August 21, 2026",
    title: "Write your answer, and have it checked",
    tag: "feature",
    summary:
      "Open-ended quiz questions now have a box to write your answer in before you reveal the real one, and a Check my answer button that says whether it holds up and what it missed. You still decide the final grade — the check only suggests one.",
    items: [
      "Both are optional: skip the box and the quiz behaves exactly as before.",
      "Quizzes and flashcards now read far more of each document, so questions stop clustering on the opening pages.",
      "Flashcards are written by the stronger model, and a run that produces the same card twice now keeps one.",
      "A quiz that comes up short says how many questions weren't usable, instead of just handing you fewer than you asked for.",
      "Follow-up questions in Ask are understood more reliably, and answers are ranked against better sources.",
    ],
  },
  {
    id: "2026-08-21-d",
    date: "August 21, 2026",
    title: "Quizzes were sometimes marking the wrong answer correct",
    tag: "fix",
    summary:
      "A quiz question could be graded against the wrong option, so a correct answer came back marked wrong. Questions where the answer was never actually stated are now left out rather than silently defaulting to the first option.",
    items: [
      "Flashcards now read the whole document instead of roughly the first two pages, so cards cover more than the introduction.",
      "A card-making run that produced slightly too many cards used to return none at all. It now just keeps the ones you asked for.",
      "Asking a question on a library that has never been indexed now waits for the one-off indexing to finish, and tells you it's happening, instead of quietly answering with nothing to go on.",
    ],
  },
  {
    id: "2026-08-21-c",
    date: "August 21, 2026",
    title: "Duplicate articles actually collapse now",
    tag: "improvement",
    summary:
      "Hiding duplicates only ever caught headlines that matched character for character, which almost never happens. It now also recognises the same link shared by two feeds and the same headline wearing two different outlet names.",
    items: [
      "\"Quake hits Japan - Reuters\" and \"Quake hits Japan | NHK\" are one row, not two.",
      "The same article carried by two feeds with different tracking links collapses together.",
      "A headline that's another one plus a trailing clause is recognised as the same story.",
      "Long source names no longer push the buttons off the top of the reader on a phone.",
      "Rabbitholes can be deleted from the list — the document itself stays in your Directory.",
    ],
  },
  {
    id: "2026-08-21-b",
    date: "August 21, 2026",
    title: "Trending finally shows the day's actual news",
    tag: "improvement",
    summary:
      "Trending was surfacing mundane articles over the stories that mattered. An article from a single source that happened to mention a widely-talked-about word could outrank a story three of your outlets had independently run. Coverage across your feeds now counts for far more than keyword coincidence.",
    items: [
      "A story several of your sources agree on now clearly beats a lone article using popular words.",
      "Outside signals still help — but only to lift stories your own feeds have actually corroborated.",
      "Scoring reads twice as much of your recent library, so a story no longer looks like a one-off just because its earlier coverage fell outside what was checked.",
      "Every feed and every story now gets scored on each run, instead of the run stopping after a few seconds.",
    ],
  },
  {
    id: "2026-08-21-a",
    date: "August 21, 2026",
    title: "More detail everywhere, and bigger uploads",
    tag: "improvement",
    summary:
      "A lot of the app was quietly holding back to fit a ten-second limit that no longer exists. The brief, quizzes and study plans were being cut short or written by a faster, weaker model to beat the clock.",
    items: [
      "The Daily Brief writes noticeably more in every section.",
      "Quizzes and study plans now use the stronger model and the full length the desktop app always had — plans are detailed instead of deliberately brief.",
      "Uploads go up to 20MB on the web, matching desktop, instead of stopping at 4.5MB.",
      "Translating an article usually takes one pass now rather than five or six, so it finishes much sooner.",
      "Feeds finish a full sync in a single run, so the tail of a long feed list is no longer perpetually stale.",
      "Removed the pixel view and pixel character from Study.",
    ],
  },
  {
    id: "2026-08-05-b",
    date: "August 5, 2026",
    title: "The Directory stops falling over",
    tag: "fix",
    summary:
      "A long session in the Directory could end with \"Something went wrong\" and the whole view gone. The most likely cause was a list row losing the item behind it — usually just after deleting or filtering — which took the entire page down instead of the one row. Several quieter faults went with it.",
    items: [
      "Deleting, filtering and grouping no longer risk crashing the list in either the Directory or Feeds.",
      "If the app updates while you have a tab open, you now get \"A new version is available\" and a reload that actually fixes it, instead of a Try again button that never works.",
      "Scrolling to the end of a long library tells you when it can't fetch more, rather than quietly stopping.",
      "Opening an item with a bad connection says so instead of showing a blank panel.",
      "Folders that somehow ended up inside each other no longer disappear from the sidebar or hang the page when opened.",
    ],
  },
  {
    id: "2026-08-05-a",
    date: "August 5, 2026",
    title: "Your reading progress stays put",
    tag: "fix",
    summary:
      "Leaving the Today tab and coming back used to blank the reading progress bar and the XP line, as though the morning's reading hadn't counted. It had — the brief was just being redrawn as one block with no desks in it. Your progress, XP and streak now come back exactly as you left them.",
    items: [
      "Sections you haven't got to yet are still live: you can finish the brief later in the day and the rest of the XP lands normally.",
      "\"Outside your feeds\" links work after a revisit too, instead of going flat.",
    ],
  },
  {
    id: "2026-08-04-b",
    date: "August 4, 2026",
    title: "A brief that remembers, and feeds that group",
    tag: "feature",
    summary:
      "Your Daily Brief now knows what it told you yesterday and what you have already read today, so it opens with what changed instead of starting every story from scratch. Feeds groups the same story into one row and tells you why it ranked where it did.",
    items: [
      "Stories carried over from a previous brief are marked as such — you get the development, not the background again.",
      "Anything you have already read today is handed to the brief as context, so it stops re-telling you things you know.",
      "Thumbs up or down on any section. More of that desk tomorrow, less of the other one — and the effect fades over a few weeks, so an off day doesn't follow you around.",
      "The depth picker is now a reading time: pick how many minutes you have, not how deep you'd like it to go.",
      "\"Group by story\" in Feeds collapses every telling of a story into one row you can expand, and reading it marks the whole story read.",
      "Feed rows say why something is trending — \"9 outlets in 2h\" rather than a bare count — and stay quiet on ordinary articles.",
    ],
  },
  {
    id: "2026-08-04-a",
    date: "August 4, 2026",
    title: "Trending now means today",
    tag: "improvement",
    summary:
      "Trending used to rank two days of news at once, so yesterday's big story could still be sitting at the top of your feeds this morning. It now covers the day, and your Daily Brief is built from that same day — it opens with the stories breaking now, not the ones that broke last night.",
    items: [
      "A story that carried over from yesterday keeps the credit for every outlet that covered it, but it's today's write-up that gets ranked, not last night's first take.",
      "Older articles stay exactly where they were in your feeds, still showing how many outlets carried them — they just no longer compete with today's news.",
      "\"Outside your feeds\" now only offers stories from the last day, as it always said it did.",
    ],
  },
  {
    id: "2026-08-02-a",
    date: "August 2, 2026",
    title: "Your character sheet",
    tag: "feature",
    summary:
      "The Study hub now has a character: a sigil that is uniquely yours, a five-stat block worked out from how you actually study, and a title that describes your habits rather than your total. There is a pixel-art view if you want it, and a switch back to the normal look if you don't.",
    items: [
      "Five stats — Intellect, Memory, Grit, Precision and Craft — each derived from what you've genuinely done. Nothing is allocated or bought.",
      "Your title changes with your strongest stat and your level: a Rememberer becomes a Mnemonist, then an Archivist.",
      "Your sigil's shape never changes — it's yours. Only its colours shift as you climb the ranks.",
      "Pixel view is off by default and switches on from the character panel; both views show exactly the same numbers.",
    ],
  },
  {
    id: "2026-08-01-k",
    date: "August 1, 2026",
    title: "Brief XP shows up, quizzes reach your chosen length, folders open faster",
    tag: "fix",
    summary:
      "Three fixes to things that were quietly not working: XP from the Daily Brief, quizzes coming back shorter than your setting, and the first visit to a Directory folder being slow.",
    items: [
      "XP earned reading the brief was saved correctly, but the Study hub kept showing its cached total — so the XP looked lost the moment you left the brief. It now updates on its own.",
      'A quiz set to 10 questions could come back with 7: one batch producing nothing was treated as the whole quiz being finished. It now tries again, and if it genuinely falls short it says "7 of 10" instead of just "7".',
      "Directory list previews are stored rather than rebuilt on every load, which is what made the first visit to a folder slow while later visits felt fine.",
    ],
  },
  {
    id: "2026-08-01-j",
    date: "August 1, 2026",
    title: "See quizzes and flashcards being made",
    tag: "improvement",
    summary:
      "A status strip now appears at the top of the app while a quiz or a set of flashcards is being generated, and stays there until the work is done — including when you move to another page.",
    items: [
      "Quizzes show a live count as questions arrive, so you can tell progress from a stall.",
      "It no longer matters that the menu or dialog you started from has closed — the progress is not tied to that button.",
    ],
  },
  {
    id: "2026-08-01-i",
    date: "August 1, 2026",
    title: "Quizzes build a few questions at a time",
    tag: "fix",
    summary:
      "Making a quiz often failed with \"an unexpected response was received from the server\". It was writing every question in one go and running out of time on the server before it finished — so you got nothing, however good the source was.",
    items: [
      "Questions are now written in small batches, one request each, with a live count as they arrive.",
      "The quiz is saved and openable from the first few questions onward, so a hiccup part-way through gives you a shorter quiz instead of no quiz.",
    ],
  },
  {
    id: "2026-08-01-h",
    date: "August 1, 2026",
    title: "No more blank screens on mobile, and faster folders",
    tag: "fix",
    summary:
      "On a phone, opening a folder or tapping an article could show a completely empty page until you reloaded. The page was loading the whole time — the loading placeholder was only ever set up to appear on desktop, so there was nothing on screen to say so.",
    items: [
      "Feeds, Directory and the article and item views now show a loading state on every screen size.",
      "Opening a busy folder is much faster: the list is sorted by Trending by default, but the database had no matching index, so a folder with thousands of unread articles was re-sorted from scratch every time you opened it.",
      "Simplifying an article no longer replaces it with a message from the AI asking for the content. Sections with nothing to rewrite are now left alone, and a reply that isn't a rewrite is discarded in favour of the original text.",
    ],
  },
  {
    id: "2026-08-01-g",
    date: "August 1, 2026",
    title: "AI usage is now counted everywhere",
    tag: "improvement",
    summary:
      "The AI usage figure in Settings only counted Ask and the Daily Brief. Everything else — flashcards, quizzes, tagging, study plans, ThinkTank, summarising and more — ran without being counted, so the number was well under what you were actually using.",
    items: [
      "Usage from every AI feature is now included, so the meter reflects real consumption.",
      "If you set a daily token limit, it now applies across the whole app rather than just a couple of places.",
      "Free-tier models are still not counted, since they cost nothing.",
    ],
  },
  {
    id: "2026-08-01-f",
    date: "August 1, 2026",
    title: "Daily Brief works on every model in the picker",
    tag: "fix",
    summary:
      "Sections of today's brief could come back blank — sometimes the whole brief — when you picked a model that thinks before it answers, like DeepSeek V4. Those models were using up the brief's whole length budget on thinking you never saw, leaving nothing for the write-up.",
    items: [
      "The brief now asks such models to skip the thinking step, and leaves room for it when they do it anyway.",
      "If a section still comes back empty, it is retried once automatically with more room before anything is reported as failed.",
      "Stray internal 'thinking' text no longer leaks into a section in place of the actual brief.",
      "When a section genuinely can't be written, the message now tells you that switching models in Settings is an option.",
    ],
  },
  {
    id: "2026-08-01-e",
    date: "August 1, 2026",
    title: "Quiz length setting is honored again",
    tag: "fix",
    summary:
      "On most setups the quiz generator silently stopped after 4 questions no matter how many you set in Settings. The generation time-budget was too tight and cut off after the first batch — it now runs long enough to actually deliver the question count you chose.",
  },
  {
    id: "2026-08-01-d",
    date: "August 1, 2026",
    title: "Quiz multiple-choice options are always distinct",
    tag: "fix",
    summary:
      "On fast/budget models, a multiple-choice question could come back with the same option repeated four times. The app now rejects and re-asks for genuinely different choices, and the generator is instructed to write four distinct, plausible options.",
  },
  {
    id: "2026-08-01-c",
    date: "August 1, 2026",
    title: "Every AI feature can now generate on any model",
    tag: "fix",
    summary:
      "On fast or budget models the app sometimes failed to generate things — quizzes, flashcards, tags, study plans, decks — with a “could not parse the response” error, because those models format their JSON slightly differently. Every AI-powered feature now retries in a more forgiving mode, so the budget model still produces results.",
  },
  {
    id: "2026-08-01-b",
    date: "August 1, 2026",
    title: "Fresh AI models, including DeepSeek V4 Flash",
    tag: "improvement",
    summary:
      "The built-in AI model list is updated to today's best-value options, headlined by DeepSeek V4 Flash — fast, cheap, and reliable at powering features like quiz generation. It's now the default for background AI work and available to pick in Settings.",
  },
  {
    id: "2026-08-01-a",
    date: "August 1, 2026",
    title: "Quiz generation is more reliable on every AI model",
    tag: "fix",
    summary:
      "Generating a quiz could fail with “could not parse the response” when your AI model returned the questions in a slightly non-standard format. The app now retries in a more forgiving mode and accepts the model's answer however it's wrapped, so a picky model still produces a quiz instead of an error.",
  },
  {
    id: "2026-07-31-h",
    date: "July 31, 2026",
    title: "Code blocks are syntax-highlighted",
    tag: "improvement",
    summary:
      "Code in your notes and documents is now coloured the way it would be in VS Code — keywords, strings, comments and numbers each get their own colour instead of one flat block of grey text. Works in both light and dark themes.",
  },
  {
    id: "2026-07-31-g",
    date: "July 31, 2026",
    title: "Quiz generation works again",
    tag: "fix",
    summary:
      "Generating a quiz often failed with “couldn't generate a quiz from this text”, however good the text was — the request was too large to finish before the server cut it off. Quizzes are now built a few questions at a time, and if something does go wrong you'll see the actual reason instead of a generic retry message.",
  },
  {
    id: "2026-07-31-f",
    date: "July 31, 2026",
    title: "ThinkTank can explore, not just teach a course",
    tag: "feature",
    summary:
      "A new Explore mode next to decks. Give it a topic and it shows you what you probably don't know about it yet — then every card links to a few related ideas, so you can keep following your curiosity instead of finishing a syllabus.",
    items: [
      "Every card is the same four parts: what it is, why it matters, a real-world example, and where to go next. Two minutes each, and the shape never changes.",
      "The “you may not know” list is built from your own library and what you've already read here — and if it guesses wrong, one tap moves a concept to “you already know”.",
      "Tap “Test me” for a question or two that check the idea landed. No marking, no exam.",
      "Save anything interesting and it comes back for a two-minute refresher after a day, then a week, then a month. Nothing to configure.",
      "Cards are kept, so revisiting anything you've already explored is instant.",
    ],
  },
  {
    id: "2026-07-31-e",
    date: "July 31, 2026",
    title: "Decks now actually finish building",
    tag: "fix",
    summary:
      "Deck generation was one long request that the server cut off before it could finish, so decks could sit on “Building…” forever and every retry failed the same way. Decks are now built a few cards at a time and pick up where they left off.",
    items: [
      "You can start reading as soon as the first cards land — the rest fill in behind you.",
      "A deck that hits a problem part-way through keeps the cards it already wrote instead of throwing them away.",
      "The hub shows how many cards are written so far rather than an unchanging spinner.",
    ],
  },
  {
    id: "2026-07-31-d",
    date: "July 31, 2026",
    title: "Decks no longer get stuck saying “Building…”",
    tag: "fix",
    summary:
      "A ThinkTank deck whose build died, or which finished without producing any cards, would sit on a spinner forever — and quietly re-check the server every few seconds while it did. Those decks now say what actually happened and offer a Retry.",
  },
  {
    id: "2026-07-31-c",
    date: "July 31, 2026",
    title: "A progress bar that follows you down the brief",
    tag: "improvement",
    summary:
      "The Daily Brief now has a progress bar pinned to the top of the screen, split into one segment per desk, filling as you scroll. Each desk's segment is as wide as that desk is long, so the bar is a real map of the brief rather than an even split.",
    items: [
      "Segments turn brand-coloured once a desk has actually counted as read, so you can tell “I scrolled past this” from “this counted”.",
      "Your progress and the XP you've earned now survive leaving the page — come back to Today later and the bar is where you left it.",
      "Brief XP is now paid per article rather than per section: every article the brief covers pays into the skill of the folder it came from.",
    ],
  },
  {
    id: "2026-07-31-b",
    date: "July 31, 2026",
    title: "Reading the brief now feeds your skills",
    tag: "feature",
    summary:
      "Reading the Daily Brief earns XP, and it goes into the skills the reading was actually about. A section covering three Data Science articles and one Geopolitics article moves Data Science roughly three times as far.",
    items: [
      "XP is split across the folders the articles came from, in proportion to how much of the section each one accounted for — you'll see “+4 Data Science” under each section as you finish it.",
      "A section counts once you've genuinely spent a few seconds on it. Scrolling to the bottom earns nothing.",
      "A progress rail across the top fills as you go, and finishing the whole brief pays a bonus and starts a brief-reading streak.",
      "Two new achievements for reading 10 and 50 briefs end to end.",
    ],
  },
  {
    id: "2026-07-31-a",
    date: "July 31, 2026",
    title: "Your feeds now lead with what's actually breaking",
    tag: "feature",
    summary:
      "Feeds and Today no longer just show you the newest thing — they show you what's biggest. A story counts as trending when several of your feeds independently pick it up in a short space of time, and that's now the default order everywhere.",
    items: [
      "Trending replaces the old “Hot” sort, which only ever meant “from the last three days”. Newest and Oldest are still one tap away.",
      "When several of your feeds cover the same story, you'll see a “4 sources” badge on it — that's the signal doing the ranking, in plain sight.",
      "Today's brief now writes one item per story instead of one per article, so six papers running the same wire report becomes a single write-up citing all six — and the space that frees up goes to stories that were getting missed.",
      "Standard depth now covers five desks instead of three, and reads a wider slice of your queue.",
      "A new closing section, “Outside your feeds”, shows big stories from the wider news world that none of your subscriptions carried — your blind spots, checked against what you already have.",
    ],
  },
  {
    id: "2026-07-30",
    date: "July 30, 2026",
    title: "Today is now a real brief, written desk by desk",
    tag: "feature",
    summary:
      "Instead of naming two or three articles and lumping the rest into “4 items on AI”, Today now sorts your unread queue into desks — Geopolitics, AI, Markets, Security and more — and writes a proper section on each, citing the articles as it goes. It builds in pieces so you can read the lead while the rest is still being written.",
    items: [
      "Choose how deep to go: Concise, Standard, or Deep. Deep covers every desk in your queue, notes where your sources disagree, and ends each desk with the question today's reading doesn't settle.",
      "Follow the desks you care about — Geopolitics and AI, say — and they lead the brief and get written up first. Your choice is saved to your account, so it holds on every device.",
      "The lead now argues why each story matters rather than restating the headline, and at Deep it tells you the specific thing to watch next.",
      "Any section that fails now has its own Retry button, so one hiccup no longer costs you the whole brief.",
      "A line at the end tells you honestly what was still unread and didn't get written up, with a one-tap way to cover it.",
    ],
  },
  {
    id: "2026-07-26-b",
    date: "July 26, 2026",
    title: "Cards you get right stop coming back tomorrow",
    tag: "improvement",
    summary:
      "A card graded anything other than “Again” now always waits longer than it did last time, so answering it correctly actually buys you a break instead of seeing the same handful every morning. Points have been rebalanced to match.",
    items: [
      "“Hard” no longer means “see you tomorrow” — it now buys at least a couple of days, and the gap keeps stretching every time you get the card right.",
      "“Again” still brings the card back the next day, and still re-appears later in the same session.",
      "Quizzes are worth considerably more, and much more of it depends on your score — up to 50 points for a perfect run, since a quiz is actually marked rather than self-rated.",
      "Individual card reviews are worth slightly less, to balance that out.",
      "Reading an article pays a bit more, and starring one or sending it to read-later now earns a little too — once per article, so flicking a star on and off doesn't count.",
    ],
  },
  {
    id: "2026-07-26-a",
    date: "July 26, 2026",
    title: "Simplified articles look like articles again",
    tag: "fix",
    summary:
      "A plainer version could come back with stray asterisks around phrases instead of bold text, and occasionally with a whole paragraph sitting where the headline should be. Both are fixed, and anything already simplified will be redone properly the next time you open it.",
  },
  {
    id: "2026-07-26",
    date: "July 26, 2026",
    title: "Translate and simplify actually work now",
    tag: "fix",
    summary:
      "Both features failed on anything longer than a few paragraphs — the work couldn't finish before the server cut it off. They now rewrite an article section by section, so the text fills in as it arrives instead of failing with nothing to show.",
    items: [
      "Translation no longer goes through an AI model. It uses a proper translation engine: much faster, consistent every time, and it can't decide to summarise your article instead.",
      "The translate option now appears whenever an article might not be in your language, rather than staying hidden when it wasn't sure.",
      "If a long article only partly finishes, you keep the part that did instead of losing all of it.",
    ],
  },
  {
    id: "2026-07-25-h",
    date: "July 25, 2026",
    title: "Every page starts up lighter",
    tag: "improvement",
    summary:
      "Roughly a fifth of the code the app used to load on every single page has moved off the startup path. The offline folder cache, the ⌘K palette and quick capture now load quietly in the background instead of holding up the first paint — they still open instantly when you reach for them.",
  },
  {
    id: "2026-07-25-g",
    date: "July 25, 2026",
    title: "The Directory opens faster",
    tag: "improvement",
    summary:
      "The Directory now downloads noticeably less before it can show your library. The item reader, the board view and the dialogs are fetched the moment you actually open one, instead of on every visit.",
  },
  {
    id: "2026-07-25-f",
    date: "July 25, 2026",
    title: "Levels come faster, and milestones look the part",
    tag: "improvement",
    summary:
      "Studying now levels you up several times quicker, and every milestone you cross changes how the Study tab looks — new rank colors, glowing skill tiers, and a track showing what's next.",
    items: [
      "Levelling is roughly three to four times faster, and the high tiers are actually reachable now instead of decorative.",
      "Skills climb eight tiers from Common to Celestial; Legendary and above glow.",
      "A rank track shows the milestone you're on and the one coming up, so you always know how close you are.",
      "Keeping a streak is worth more (up to +60% XP), a run of reviews in one sitting pays a growing momentum bonus, hitting your daily goal pays a bonus on the spot, and finishing a full session pays another.",
      "Confetti and level-up messages now match the colors of the milestone you just crossed.",
    ],
  },
  {
    id: "2026-07-25-e",
    date: "July 25, 2026",
    title: "Highlight passages, and see them first on re-read",
    tag: "feature",
    summary:
      "Selecting text now offers Highlight alongside Make flashcard. Re-open the article later and the passages you marked appear above it, so a second read starts from your own first read.",
    items: [
      "Highlighting is instant and costs nothing — use it for anything worth keeping, not just study material.",
      "Highlights are saved on the device you read on.",
    ],
  },
  {
    id: "2026-07-25-d",
    date: "July 25, 2026",
    title: "“Explain this more simply”",
    tag: "feature",
    summary:
      "Any article can now be rewritten at a plainer reading level: shorter sentences, everyday words, jargon explained the first time it appears. Useful for subjects outside your field or reading in a second language.",
    items: [
      "Nothing is left out — it's a rewrite, not a summary.",
      "The original wording is always one tap away.",
      "Remembered on your device, so re-opening the article is instant.",
    ],
  },
  {
    id: "2026-07-25-c",
    date: "July 25, 2026",
    title: "See what connected your week's reading",
    tag: "feature",
    summary:
      "A new section in your brief looks at the last seven days as one body of work: the thread running through it, the recurring themes, and the places your sources contradicted each other.",
    items: [
      "Generated only when you ask for it, then kept for the rest of the week.",
      "Disagreements between sources are called out separately — that's usually where the interesting part is.",
      "Needs at least five articles read in the week to say anything useful.",
    ],
  },
  {
    id: "2026-07-25-b",
    date: "July 25, 2026",
    title: "Points now reward remembering, not just reading",
    tag: "improvement",
    summary:
      "Reading an article earns a token amount, while reviewing cards, making cards, quizzes and finishing decks are worth considerably more. Getting through 30 articles isn't the same as learning from them.",
  },
  {
    id: "2026-07-25-a",
    date: "July 25, 2026",
    title: "A quick recall check in your daily brief",
    tag: "feature",
    summary:
      "Your brief now slips in a question or two from cards that are due, so a little review happens without opening Study at all. Nothing appears on days when nothing is due.",
    items: [
      "See the question, reveal the answer, rate how it went.",
      "Ratings feed the same review schedule as a normal study session.",
    ],
  },
  {
    id: "2026-07-25",
    date: "July 25, 2026",
    title: "Turn an article into flashcards as you finish it",
    tag: "feature",
    summary:
      "At the end of every article there's now a \"Make cards from this\" button that drafts a few flashcards from what you just read. Nothing is added to your deck unless you keep it — review each card and discard the rest.",
    items: [
      "Cards are drafted only when you ask, never automatically.",
      "Keep the ones worth remembering, discard the rest.",
      "Kept cards go straight into your normal review schedule.",
    ],
  },
  {
    id: "2026-07-23-v",
    date: "July 23, 2026",
    title: "Read news in any language",
    tag: "feature",
    summary:
      "Articles in a language you don't read now offer a one-tap translation that keeps the original formatting, headings and links intact. Turn on automatic translation and they'll simply arrive readable — and the original is always one tap away.",
    items: [
      "Pick the language you read in, and optionally translate foreign articles automatically.",
      "Flip between the translation and the original at any time.",
      "Listen and Ask follow whichever version you're reading.",
      "Translations are remembered on your device, so re-opening an article is instant.",
    ],
  },
  {
    id: "2026-07-23-u",
    date: "July 23, 2026",
    title: "More of the screen for the article on phones",
    tag: "improvement",
    summary:
      "The article toolbar now slides out of the way as you read down a story and comes straight back when you scroll up or reach the top — so a phone spends its screen on the words instead of the buttons.",
  },
  {
    id: "2026-07-23-t",
    date: "July 23, 2026",
    title: "Read straight through, instantly, without leaving the article",
    tag: "improvement",
    summary:
      "While you're reading, the next article is quietly loaded in the background — so scrolling into it is instant instead of showing a loading placeholder. Reading now also keeps pulling in more articles as you go, instead of stopping at the end of the first batch. And on a phone you can swipe left or right to move between articles.",
  },
  {
    id: "2026-07-23-s",
    date: "July 23, 2026",
    title: "A calmer, uninterrupted reading experience",
    tag: "fix",
    summary:
      "Scrolling the Feeds list no longer marks everything you scroll past as read — that's now an option you can turn on, and it waits until you've actually settled on a spot. Reaching the end of an article and continuing to scroll now opens the next one. And opening an article no longer breaks the navigation tabs.",
    items: [
      "Scrolling the list no longer silently clears your unread articles. Turn it back on under Sort & filter → \"Mark read while scrolling\" if you liked it.",
      "Keep scrolling at the end of an article to slide straight into the next one, with a \"Next up\" preview showing what's coming.",
      "Fixed being stuck in an article — tapping another tab did nothing until you reloaded the whole app.",
      "Opening a new article now starts you at the top instead of keeping the previous article's scroll position.",
    ],
  },
  {
    id: "2026-07-23-r",
    date: "July 23, 2026",
    title: "Knowledge map is far easier to read",
    tag: "improvement",
    summary:
      "The map now opens grouped into folder clusters with tags hidden, so it reads as neighborhoods instead of a hairball, and it uses your chosen colour theme's colours. Click any folder (or a row in the new Clusters panel) to isolate its cluster, click a legend entry to show or hide that kind of node, and tag connections now stay out of the way until you hover.",
    items: [
      "Opens in a cluster-by-folder layout with tags hidden by default.",
      "Node and link colours follow your selected colour theme, in light and dark.",
      "New Clusters panel lists your folders with item counts and their top tags.",
      "Isolate a folder to dim everything except its cluster.",
      "Click legend entries to toggle folders, tags, articles, documents, or notes.",
    ],
  },
  {
    id: "2026-07-23-q",
    date: "July 23, 2026",
    title: "Knowledge map labels no longer overlap into a soup",
    tag: "improvement",
    summary:
      "The Knowledge map used to draw every folder, tag, and item name on top of each other, so nothing was readable. It now shows as many labels as actually fit without overlapping — prioritizing folders and whatever you've hovered or selected — so you can read the map at a glance. Zoom in to reveal more.",
  },
  {
    id: "2026-07-23-p",
    date: "July 23, 2026",
    title: "Three new colour themes, and a tidier theme picker",
    tag: "feature",
    summary:
      "Added Soft Beach, Purple 90's, and Bright Power to the colour theme options in Settings — each one now shows its actual reference colours right in the picker, not just a single dot. The picker is also a compact dropdown instead of a row of buttons, so it fits comfortably on mobile screens too.",
  },
  {
    id: "2026-07-23-o",
    date: "July 23, 2026",
    title: "Directory bug fixes and reliability improvements",
    tag: "fix",
    summary:
      "Fixed a case where deleting a folder with subfolders inside could leave them stranded instead of properly reorganizing, dragging items onto a subfolder tile that also appeared in the sidebar, keyboard navigation skipping past hidden filtered items, and auto-organize silently skipping a group of items when its suggested folder name already existed.",
    items: [
      "Deleting a folder now correctly handles its subfolders (moved up or removed together, depending on your choice) instead of leaving them stranded.",
      "Drag-and-drop onto a folder now works reliably whether you drop on the sidebar or on a folder tile.",
      "Up/down keyboard navigation in the item list now respects your active filters.",
      "Recently-viewed items are now tracked no matter where you opened them from.",
      "Auto-organize now tells you if any items couldn't be filed, instead of silently skipping them.",
    ],
  },
  {
    id: "2026-07-23-n",
    date: "July 23, 2026",
    title: "Create folders right where you're browsing",
    tag: "feature",
    summary:
      "You can now add a new subfolder directly from inside the folder you're viewing, or with a quick hover button in the sidebar tree — no need to jump back to the top-level folder list.",
  },
  {
    id: "2026-07-23-m",
    date: "July 23, 2026",
    title: "Breadcrumbs, drag-to-nest, and bulk folder actions",
    tag: "feature",
    summary:
      "The Directory now shows a breadcrumb trail so you always know where you are, and you can drag folder tiles onto each other to nest them. Select multiple folders at once to move or delete them together.",
  },
  {
    id: "2026-07-23-l",
    date: "July 23, 2026",
    title: "Recently viewed, filtering, and saved views in the sidebar",
    tag: "feature",
    summary:
      "The Directory sidebar now keeps a short list of recently opened folders and notes, lets you filter the folder tree by typing, and lets you save a combination of tags as a named view you can jump back to.",
  },
  {
    id: "2026-07-23-i",
    date: "July 23, 2026",
    title: "Browse folders like a file tree",
    tag: "feature",
    summary:
      "The Directory sidebar now expands folders to show their subfolders and files right in the tree, like a code editor. Opening a folder that only contains subfolders now shows those subfolders as clickable tiles instead of a confusing empty screen.",
  },
  {
    id: "2026-07-23-j",
    date: "July 23, 2026",
    title: "A cleaner Directory toolbar",
    tag: "improvement",
    summary:
      "Less-used actions (curriculum, knowledge gaps, save from URL, study folder) are now tucked into a single \"More\" menu, and folder labels are simpler — so the toolbar and headings stay tidy on both desktop and mobile.",
  },
  {
    id: "2026-07-23-k",
    date: "July 23, 2026",
    title: "Review auto-organize suggestions before they apply",
    tag: "improvement",
    summary:
      "Auto-organize now shows exactly what it wants to do — including any new folders it wants to create — as a checklist you approve before anything moves, instead of silently reorganizing your library.",
  },
  {
    id: "2026-07-23-f",
    date: "July 23, 2026",
    title: "Ask no longer shows a scary error on long answers",
    tag: "fix",
    summary:
      "Long answers used to sometimes fail with a generic \"network error\" that threw away everything already written. Ask now starts streaming right away, and if the connection ever does drop mid-answer, whatever was written stays on screen with a Retry option instead of vanishing.",
  },
  {
    id: "2026-07-23-g",
    date: "July 23, 2026",
    title: "See what the model is thinking",
    tag: "feature",
    summary:
      "A new \"Show thinking\" option in the Tools menu streams the model's reasoning in a collapsible panel above the answer, for Claude models and several reasoning-capable OpenRouter models.",
  },
  {
    id: "2026-07-23-h",
    date: "July 23, 2026",
    title: "Agent mode can now propose changes to your library",
    tag: "feature",
    summary:
      "In Agent mode, the assistant can propose creating or editing notes, adding tasks, tagging, moving items, or deleting something — each shown as an Approve/Discard card so nothing changes in your Directory until you say yes. Deletions always require your explicit approval.",
  },
  {
    id: "2026-07-23-e",
    date: "July 23, 2026",
    title: "Ask is faster and more reliable",
    tag: "fix",
    summary:
      "A round of Ask fixes: asking a question right after creating a study plan no longer errors, the assistant now remembers facts in normal chats (not just Agent mode), Agent mode works whichever provider you use, and answers stream more smoothly.",
    items: [
      "Fixed an error that could occur on your next question after a study plan was created.",
      "Suggestions and follow-up chips now respect the mode you're in (Agent / Study plan).",
      "Remembered facts are used in ordinary Ask chats too, not only Agent mode.",
      "Faster: skips unnecessary work on self-contained questions and overlaps setup steps.",
    ],
  },
  {
    id: "2026-07-23-d",
    date: "July 23, 2026",
    title: "Ask can now work in multiple steps",
    tag: "feature",
    summary:
      "A new Agent mode lets Ask take several steps to answer harder questions — searching your library, opening specific items, and checking the web as needed — and it can remember lasting facts about you across conversations.",
    items: [
      "Turn on “Agent (multi-step)” in the Tools menu for questions that need digging — comparing across documents, following a trail, or blending your notes with fresh web facts. You'll see each step as it works.",
      "The agent can remember durable facts you tell it (like what you're studying) and use them in future chats.",
      "If your selected model can't run tools, the agent automatically uses a capable one for that answer.",
    ],
  },
  {
    id: "2026-07-23-c",
    date: "July 23, 2026",
    title: "Ask answers you can trust",
    tag: "improvement",
    summary:
      "The [1], [2] references in an Ask answer are now tappable and jump straight to the note or article they came from. And a new “Verify answers” option double-checks the answer against your sources and flags anything they don't actually support.",
    items: [
      "Tap any citation in an answer to open the exact source it's drawn from.",
      "Turn on “Verify answers” (in the Tools menu) to get a badge on each answer — verified, partly supported, or unsupported — with the specific claims your sources don't back.",
    ],
  },
  {
    id: "2026-07-23-b",
    date: "July 23, 2026",
    title: "Ask gives sharper, more honest answers",
    tag: "improvement",
    summary:
      "Ask now understands follow-up questions in context and digs up better sources — and when something genuinely isn't in your library, it says so instead of bluffing.",
    items: [
      "Follow-ups like “what about the second one?” now search correctly by resolving what you meant from the conversation.",
      "Retrieved sources are re-ranked by how well they actually answer your question, so the strongest evidence leads.",
      "When your library doesn't cover a question, Ask tells you plainly and suggests turning on web search — rather than answering as if it came from your notes.",
    ],
  },
  {
    id: "2026-07-23",
    date: "July 23, 2026",
    title: "Ask now remembers your conversations",
    tag: "feature",
    summary:
      "Ask has been rebuilt into a proper assistant: your conversations are saved, so you can leave and come back to them, and they follow you across your devices. It's the first step of a bigger Ask overhaul.",
    items: [
      "A conversation sidebar (and a slide-in drawer on mobile) with all your past chats — rename, delete, and jump back into any of them.",
      "“New chat” starts a fresh thread; refreshing the page no longer loses your conversation.",
      "A cleaner, roomier chat layout on both desktop and phone, with the extra tools (web search, study plan, voice, attach) tucked into one tidy menu so the composer stays uncluttered.",
    ],
  },
  {
    id: "2026-07-22",
    date: "July 22, 2026",
    title: "A new logo",
    tag: "improvement",
    summary:
      "Second Brain has a new mark — a small neural network standing for knowledge as a connected web. You'll see it in the sidebar, on the sign-in screen, and as the app icon and browser tab favicon.",
  },
  {
    id: "2026-07-21-b",
    date: "July 21, 2026",
    title: "A smarter, faster Today page",
    tag: "feature",
    summary:
      "Your daily brief now generates once and loads instantly on every device, and the Today page opens with an at-a-glance strip of everything due — reviews, new deck cards, tasks, and your streak.",
    items: [
      "Your brief is saved to your account, so opening Today on another device loads it instantly instead of regenerating (and burning tokens) again.",
      "A new day auto-refreshes the brief in the background — yesterday's stays on screen until the fresh one is ready.",
      "The [1], [2] references in the brief are now tappable and jump straight to that article.",
      "One tidy “at a glance” row replaces the stacked banners — due cards, unlocked deck cards, tasks due today, and your streak, in one place. In the evening it switches to a wind-down view that leads with your reviews.",
      "Briefs are leaner to generate, cutting their token cost roughly in half with no change to what you read.",
    ],
  },
  {
    id: "2026-07-21",
    date: "July 21, 2026",
    title: "Today page fits your phone",
    tag: "fix",
    summary:
      "The Regenerate button no longer runs off the edge of the screen on phones, the review reminder is tighter, and the greeting now matches the actual time of day instead of staying stuck on last night's.",
  },
  {
    id: "2026-07-20-d",
    date: "July 20, 2026",
    title: "Housekeeping AI now runs on free models",
    tag: "improvement",
    summary:
      "Auto-tagging, folder routing, auto-organize, and skill classification now run on free OpenRouter models (with automatic fallback to your regular model if they're busy) — the high-volume background chores stop costing you tokens.",
  },
  {
    id: "2026-07-20-c",
    date: "July 20, 2026",
    title: "Your model choice now applies everywhere",
    tag: "improvement",
    summary:
      "The model you pick in Settings (including “Auto — best value”) now drives every AI feature in the app — ThinkTank decks, quizzes, flashcards, summaries, tagging, and study plans — not just the Ask tab. Works with Claude direct, OpenRouter, and OpenAI models, and syncs across your devices.",
  },
  {
    id: "2026-07-20-b",
    date: "July 20, 2026",
    title: "Deck building works reliably at every depth",
    tag: "fix",
    summary:
      "Standard and Deep decks were running out of room mid-write and failing with “couldn't build a deck”. Decks now get a writing budget sized to their depth, a deck that comes back slightly short or long is kept instead of rejected, and when a build does fail the app tells you the actual reason.",
  },
  {
    id: "2026-07-20",
    date: "July 20, 2026",
    title: "ThinkTank and Rabbithole work properly on your phone",
    tag: "fix",
    summary:
      "Two big mobile fixes: decks can no longer get stuck on “Building…” forever, and selecting text in a rabbithole on your phone now brings up the dig tools.",
    items: [
      "A deck build that silently dies now shows as “Stalled” with a one-tap retry — and opening the deck restarts it automatically. Builds also get twice as long to finish before timing out.",
      "On phones, selecting text in a rabbithole now opens a bottom bar with the Explain / ELI5 / Example / Go Deeper lenses — adjusting the selection with the drag handles works too.",
      "Topic suggestions are now a tidy row of six instead of a wall of chips.",
    ],
  },
  {
    id: "2026-07-19-c",
    date: "July 19, 2026",
    title: "Snappier everywhere",
    tag: "improvement",
    summary:
      "The app ships less code up front and shows instant feedback while screens load. The Study hub in particular opens noticeably faster, and opening a deck, the rabbithole, search, settings, or the map now paints immediately instead of pausing on a blank screen.",
  },
  {
    id: "2026-07-19-b",
    date: "July 19, 2026",
    title: "ThinkTank levels up: daily decks, quizzes, and more",
    tag: "feature",
    summary:
      "ThinkTank decks can now drip out a few cards a day so a topic becomes a habit instead of a one-sitting read — and finishing a deck opens a whole toolkit for locking the ideas in.",
    items: [
      "New “Daily” pace when building a deck: 5 fresh cards unlock each day, and your Today page nudges you when they're ready.",
      "Finish a deck and you can quiz yourself on it, turn the whole deck into flashcards in one tap, or rebuild the topic at full depth — plus you now earn XP for finishing.",
      "“Go deeper” on a card now drops you straight into a rabbithole on that idea (saving the card for you along the way).",
      "On your phone, tap the left or right edge of a card to flip between cards.",
      "The deck list now updates itself while a deck is building, shows each deck's depth, and failed decks can be retried right from the list.",
      "Topic suggestions now include things you've just read in Feeds.",
    ],
  },
  {
    id: "2026-07-19",
    date: "July 19, 2026",
    title: "Feeds and Directory are much faster with big libraries",
    tag: "improvement",
    summary:
      "The two heaviest screens got dedicated database tuning. Opening Feeds views (All, Hot, Starred) and Directory lists (default, a folder, Unsorted) now uses purpose-built indexes instead of scanning your whole collection — the bigger your library, the bigger the speedup.",
    items: [
      "Every Feeds view and Directory list now reads straight from an index built for it.",
      "Desktop gets the same tuning automatically on next launch.",
      "Also speeds up desktop-cloud sync for directory items.",
    ],
  },
  {
    id: "2026-07-18-i",
    date: "July 18, 2026",
    title: "Curriculum and research now build reliably in the background",
    tag: "improvement",
    summary:
      "Building a curriculum or researching a knowledge gap now runs as a tracked background job, the same way ThinkTank decks do. The app watches the job and takes you to the finished note when it lands — you can even close the dialog and the note still arrives in your Directory.",
    items: [
      "Long curriculum and research jobs can't show false errors anymore, no matter how long they take.",
      "Closing the dialog no longer risks losing the result — it finishes in the background.",
      "If a job genuinely fails, you get the real reason.",
    ],
  },
  {
    id: "2026-07-18-h",
    date: "July 18, 2026",
    title: "Snappier pages, and long AI jobs never cry wolf",
    tag: "improvement",
    summary:
      "Pages fetch their data more efficiently — duplicate lookups are gone and independent ones run at the same time — so switching sections feels quicker, especially with several people using the app. And every long-running AI job (curriculum, gap research, saving a slow web page, flashcards) now says \"still working\" instead of showing a false error when it takes a while.",
    items: [
      "The app shell, Today, and Settings load with fewer, parallel database reads.",
      "Curriculum building, gap research, and page saving no longer show an error just because they took long — the result still arrives in your Directory.",
    ],
  },
  {
    id: "2026-07-18-g",
    date: "July 18, 2026",
    title: "ThinkTank decks build reliably — and check their facts",
    tag: "improvement",
    summary:
      "Building a deck no longer shows an error while the deck quietly finishes in the background — you now land on a live progress screen that flips into the reader the moment the cards are ready. And the AI now verifies facts with a quick web search while writing, so cards cite real sources you can open.",
    items: [
      "No more false errors on long generations; the app waits and updates itself.",
      "Cards now show their sources — links from the web and from your own library.",
      "If a build genuinely fails, you get a clear retry button instead of a dead deck.",
      "Making flashcards no longer alarms you if it takes a moment — they arrive in Study either way.",
    ],
  },
  {
    id: "2026-07-18-f",
    date: "July 18, 2026",
    title: "ThinkTank: learn any topic in bite-sized idea cards",
    tag: "feature",
    summary:
      "A new tab for learning. Type any topic — or tap a suggestion drawn from your interests — and the AI builds a swipeable deck of short idea cards, ordered from the basics to the advanced stuff and connected to what's already in your library.",
    items: [
      "Each deck is 8–12 cards, one big idea each, readable in under a minute apiece.",
      "Cards cite related notes and articles you've already saved.",
      "Save any card to your library, turn it into flashcards for review, or go deeper in Rabbithole.",
      "Finish a deck and build a full curriculum note in one tap.",
      "Your reading position is remembered, so decks work in short sittings.",
      "Find it in the sidebar, the More menu on mobile, or jump with g then k.",
    ],
  },
  {
    id: "2026-07-18-e",
    date: "July 18, 2026",
    title: "The app now gets to know you",
    tag: "feature",
    summary:
      "The welcome tour now asks your name, what you want to learn, and your preferred look — and the app uses it: the daily brief greets you by name, your interests power upcoming topic suggestions, and your chosen palette applies right away. Everything is editable later in Settings.",
    items: [
      "New-user intro asks for your name, learning interests, and favorite color palette.",
      "Today's brief and the sidebar greet you by your chosen name.",
      "A new Profile section in Settings lets you change your name and interests anytime.",
      "The tour now remembers you finished it across all your devices.",
    ],
  },
  {
    id: "2026-07-18-d",
    date: "July 18, 2026",
    title: "Your settings are now yours alone on shared computers",
    tag: "improvement",
    summary:
      "Appearance settings — color palette, font, text size, reduce motion — and your AI model choice now belong to your account instead of the browser. Two people sharing one computer each keep their own look, and signing back in restores yours instantly.",
    items: [
      "Each account gets its own palette, font, text size, motion, and model preferences.",
      "Existing settings carry over automatically to the first account that signs in.",
      "Signing out keeps your preferences safe for the next time you sign in.",
    ],
  },
  {
    id: "2026-07-18-c",
    date: "July 18, 2026",
    title: "Clear loading feedback everywhere + smoother mobile navigation",
    tag: "improvement",
    summary:
      "Every create and generate action now shows a spinner while it works, so you always know something is happening. On the phone, switching between the bottom tabs slides in the direction you're heading, and a slim progress bar appears at the top whenever a page takes a moment to load.",
    items: [
      "Saving a capture, adding a feed, saving a page, uploading files, and AI generation all show consistent progress indicators.",
      "Longer AI jobs (like building a curriculum) show a clear overlay with what's happening.",
      "Mobile bottom-tab switches now slide left or right to match where you're going; other page changes keep the gentle fade.",
      "A loading bar at the top of the screen and a spinning tab icon show when a page is still on its way.",
      "All of it respects your reduce-motion preference.",
    ],
  },
  {
    id: "2026-07-18-b",
    date: "July 18, 2026",
    title: "A new front page + black-and-white default theme",
    tag: "feature",
    summary:
      "The landing page is now a full editorial front page — masthead, staggered hero headline, four pillars that invert on hover, product mockups, a comparison table, and a big closing call to action, all with scroll-triggered animations. The default theme is now pure black and white.",
    items: [
      "New landing page with a newspaper-style masthead, animated hero, and product screenshots of every part of the app.",
      "Default color theme is now black and white; the warm brass accent is gone.",
      "Hover any pillar to invert it, watch section rules grow in as you scroll, and the hero words rise in sequence.",
      "The whole page reflows cleanly on a phone — no horizontal scroll, grids stack, the comparison table scrolls.",
    ],
  },
  {
    id: "2026-07-18-a",
    date: "July 18, 2026",
    title: "Reading text finally fits the phone screen + smoother page changes",
    tag: "fix",
    summary:
      "The last piece of the mobile text-overflow puzzle: the scroll container under every reader could still grow wider than the phone, so articles, documents, notes, and rabbithole text kept spilling off the right edge. That container is now hard-capped to the screen width. Mobile page transitions also get a small fade/rise so drilling into a folder, article, or hole feels like a deliberate move instead of an abrupt swap.",
    items: [
      "Articles, documents, notes, and rabbithole text now stay fully within the phone screen — no more horizontal clipping.",
      "Opening an item on mobile plays a short fade-in so the transition feels intentional.",
      "Respects the system reduce-motion setting — the animation is skipped for users who prefer it off.",
    ],
  },
  {
    id: "2026-07-18",
    date: "July 18, 2026",
    title: "Consistent mobile layout on any screen size",
    tag: "fix",
    summary:
      "Narrowing your desktop browser now shows the exact same mobile layout as your phone. The shell, side-by-side readers, and loading screens all switch to mobile at a single width, so there's no more in-between view that matched neither.",
  },
  {
    id: "2026-07-13",
    date: "July 13, 2026",
    title: "A proper welcome — guide, landing page & What's New",
    tag: "feature",
    summary:
      "New here? There's now a full guide covering every feature, an animated welcome page, and this very panel so you always see what's changed since your last visit.",
    items: [
      "A complete, plain-English guide to every part of the app — open it anytime from the command palette or Settings.",
      "This “What's New” panel appears when there are updates you haven't seen yet.",
    ],
  },
  {
    id: "2026-07-12b",
    date: "July 12, 2026",
    title: "Pure-black dark theme",
    tag: "improvement",
    summary:
      "Dark mode is now true black instead of dark grey across every colour theme — easier on the eyes and on OLED screens. Cards and menus still stand out cleanly.",
  },
  {
    id: "2026-07-12a",
    date: "July 12, 2026",
    title: "Rabbithole now works on phones",
    tag: "fix",
    summary:
      "You can now highlight text and dig into it on a touchscreen — the “dig” prompt appears on tap-select, and a Holes button lets you jump back out on mobile.",
  },
  {
    id: "2026-07-11b",
    date: "July 11, 2026",
    title: "A smoother mobile experience",
    tag: "improvement",
    summary:
      "Tapping a text box no longer zooms the page on iPhone, dialogs fit and scroll on small screens, and the Tags table is readable on mobile.",
  },
  {
    id: "2026-07-11a",
    date: "July 11, 2026",
    title: "Faster Feeds & Directory",
    tag: "improvement",
    summary:
      "Opening Feeds and the Directory is noticeably quicker — pages load with fewer round-trips, and switching articles feels instant.",
  },
];

/** The newest entry's id — the watermark a user acknowledges by dismissing What's New. */
export const LATEST_CHANGELOG_ID: string | null = CHANGELOG[0]?.id ?? null;

/** Entries the user hasn't acknowledged yet (newer than their saved watermark). */
export function unseenChangelog(lastSeenId: string | null | undefined): ChangelogEntry[] {
  if (!lastSeenId) return CHANGELOG;
  return CHANGELOG.filter((e) => e.id > lastSeenId);
}
