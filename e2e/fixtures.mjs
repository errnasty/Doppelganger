/** Shared by the mock backend, the seed and the specs. */
export const MOCK_PORT = 54399;
export const USER = { id: "e2e00000-0000-4000-8000-000000000001", email: "e2e@example.com" };
/** Money's tests have their own account, so Home's level-up can't cover their screen. */
export const MONEY_USER = { id: "e2e00000-0000-4000-8000-000000000002", email: "e2e-money@example.com" };
/** Changes how the app looks and works, so has an account no other test is in. */
export const LOOK_USER = { id: "e2e00000-0000-4000-8000-000000000004", email: "e2e-look@example.com" };
/** Goes back and forth between the tabs, with a Body server that sleeps when told to. */
export const TABS_USER = { id: "e2e00000-0000-4000-8000-000000000005", email: "e2e-tabs@example.com" };
/** Someone with a library of their own (books.spec.ts). */
export const READER = { id: "e2e00000-0000-4000-8000-00000000000a", email: "reader@example.com" };
/** Has no Garmin watch: activities come from files. */
export const UPLOAD_USER = { id: "e2e00000-0000-4000-8000-000000000003", email: "e2e-uploads@example.com" };
/** People who have only just signed up: no profile, no settings, nothing connected. */
export const NEWCOMERS = Array.from({ length: 14 }, (_, n) => ({ id: `e2e00000-0000-4000-8000-0000000009${String(n).padStart(2, "0")}`, email: `new${n}@example.com` }));
/** Has an account, but isn't on the app's list. */
export const STRANGER = { id: "e2e00000-0000-4000-8000-000000000006", email: "stranger@example.com" };
export const PASSWORD = "e2e-password";

export const ARTICLE = {
  id: "e2e00000-0000-4000-8000-0000000000a1",
  title: "How tides are predicted",
};
export const NOTE = {
  id: "e2e00000-0000-4000-8000-0000000000b1",
  title: "Notes on tides",
};
export const TAG = { id: "e2e00000-0000-4000-8000-0000000000d1", name: "Tides" };
export const CARD = {
  id: "e2e00000-0000-4000-8000-0000000000c1",
  question: "What causes spring tides?",
  answer: "The sun and moon pulling in line.",
};
/** Due like CARD, but no test reviews it, so something is always due. */
export const SPARE_CARD = { question: "What is a neap tide?", answer: "The smallest tide." };
/** What the pictures of the tour show (scripts/tour-shots.mjs). */
export const ABOUT_WEEK = { asked: "How was my week?", answer: "A strong one. **Three runs** and **two gym sessions**, and Spanish on four days." };
export const ANSWER = "Spring tides happen when the sun and moon **line up** [1].";

const inDays = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
/** What the stand-in AI makes of any request for the training plan. More weight than it may, so the app has something to hold back. */
export const planReply = () => ({
  answer: "Push joins legs tomorrow, since you haven't pushed this week.",
  limit_minutes: 75,
  days: [
    {
      day: inDays(1),
      kind: "gym",
      title: "Push and legs",
      exercises: [
        { name: "Bench press", sets: 3, reps: 5, weight_kg: 90 },
        { name: "Back squat", sets: 3, reps: 6 },
        { name: "Push-up", sets: 2, seconds: 45 },
      ],
    },
    { day: inDays(2), kind: "run", title: "Easy run", minutes: 120 },
  ],
});

/** Questions the stand-in AI answers by reaching for a tool first, and which. */
export const USES_TOOL = {
  "Add a task to stretch tonight": { name: "offer_task", input: { text: "Stretch for ten minutes" }, then: "It's ready to tap." },
  "Remember that I train in the morning": { name: "offer_remember", input: { fact: "Trains in the morning." }, then: "I can keep that." },
  "Set my race date to 14 February": { name: "offer_race", input: { date: new Date(Date.now() + 47 * 86_400_000).toISOString().slice(0, 10), distance: "half", goal_time: "1:50:00" }, then: "Tap to set it." },
  "Push and legs tomorrow please": { name: "offer_training", input: { request: "Push and legs tomorrow, in 1h 15m" }, then: "Push joins legs tomorrow." },
  "Use dark mode": { name: "offer_setting", input: { setting: "light_or_dark", value: "Dark" }, then: "Tap to change it." },
  "How has my sleep gone?": { name: "show_chart", input: { chart: "sleep" }, then: "A little less than in autumn." },
  "Am I sleeping less than in autumn?": { name: "show_chart", input: { chart: "sleep" }, then: "Yes, by half an hour." },
};

export const INBOUND_EMAIL_SECRET = "e2e-inbound-secret";
export const FORWARD_TOKEN = "e2etoken";
export const SERVICE_KEY = "a-service-key-of-at-least-32-characters";

/** What the app answers with unless its owner picks another. */
export const DEFAULT_MODEL = "deepseek/deepseek-v4.1-flash-1214";
