import type { Tick } from "@/lib/start/state";

/** What a step's button does: opens a screen, opens a window that is always there, or ticks the step. */
type Go = { href: string } | { event: string } | { tick: Tick };
export type Step = { id: string; title: string; text: string; action: string; go: Go; done: boolean };

/** What the guide has to know, read from someone's own data. */
export type Begun = {
  ticks: Tick[];
  skill: boolean;
  checkedIn: boolean;
  /** Null where this server has no Body. */
  workout: boolean | null;
  kept: boolean;
  asked: boolean;
  reviewed: boolean;
  site: boolean;
  account: boolean;
  look: boolean;
  phone: "iphone" | "android" | null;
};

const search = (b: Begun, text: string): Step => ({
  id: "search",
  title: "Find anything",
  text,
  action: "Open search",
  go: { event: "open-command-palette" },
  done: b.ticks.includes("search"),
});
const look = (b: Begun): Step => ({
  id: "look",
  title: "Make it look like yours",
  text: "Pick a look you like. Fonts, colours, sizes and the menu can all change, and it follows you to every device.",
  action: "Choose a look",
  go: { href: "/settings?section=appearance" },
  done: b.look,
});

/** The first things to do with your own data. Each ticks itself once it has happened. */
export function ownSteps(b: Begun): Step[] {
  const steps: (Step | null)[] = [
    {
      id: "skill",
      title: "Add a skill you practise",
      text: "Anything you put time into: running, Spanish, guitar. Your hours add up to levels.",
      action: "Add a skill",
      go: { href: "/home/skills/new" },
      done: b.skill,
    },
    {
      id: "check-in",
      title: "Check in for today",
      text: "Say how long you practised. It takes one tap most evenings, and it’s what your levels grow from.",
      action: "Check in",
      go: { href: "/home/check-in" },
      done: b.checkedIn,
    },
    {
      id: "note",
      title: "Write your first note",
      text: "A thought, a list, something you learned. It can become flashcards later.",
      action: "Write a note",
      go: { event: "open-quick-capture" },
      done: b.kept,
    },
    b.workout === null
      ? null
      : {
          id: "workout",
          title: "Bring in a workout",
          text: "Connect a watch, upload a file or type in a gym session. Strength and Stamina are worked out from these.",
          action: "See the ways",
          go: { href: "/body" },
          done: b.workout,
        },
    {
      id: "site",
      title: "Follow a site you like",
      text: "New articles arrive by themselves, and each morning you get a short brief of what matters.",
      action: "Find sites",
      go: { href: "/feeds?find=1" },
      done: b.site,
    },
    {
      id: "account",
      title: "Add a money account",
      text: "A name and today’s balance are enough. Then you can bring in a file from your bank.",
      action: "Add an account",
      go: { href: "/money/accounts/new" },
      done: b.account,
    },
    {
      id: "ask",
      title: "Ask a question",
      text: "“How was my week?” or anything about what you’ve added. It answers from your own data.",
      action: "Ask something",
      go: { href: "/ask" },
      done: b.asked,
    },
    search(b, "Jump to any screen, note or setting by typing a few letters of its name."),
    look(b),
    b.phone && {
      id: "install",
      title: "Put it on your home screen",
      text:
        b.phone === "iphone"
          ? "In Safari, tap Share (the square with an arrow, or look behind the three dots), then Add to Home Screen. The evening reminder needs this on an iPhone."
          : "Open your browser’s menu and choose Install app or Add to Home screen.",
      action: "I’ve done this",
      go: { tick: "install" },
      done: b.ticks.includes("install"),
    },
  ];
  return steps.filter((s) => s !== null);
}

/** Things worth trying while looking around with sample data. */
export function sampleSteps(b: Begun): Step[] {
  const steps: (Step | null)[] = [
    b.workout === null
      ? null
      : {
          id: "run",
          title: "Open a run",
          text: "See the route, the pace and how it compares with the ones before.",
          action: "See the runs",
          go: { href: "/body/activities" },
          done: b.ticks.includes("run"),
        },
    {
      id: "review",
      title: "Review a few flashcards",
      text: "Eight are due. How well you know them is what moves Knowledge.",
      action: "Review cards",
      go: { href: "/study?tab=review" },
      done: b.reviewed,
    },
    {
      id: "money",
      title: "See where the money goes",
      text: "Four months of made-up spending, budgets and investments. Three payments wait to be sorted.",
      action: "Open Money",
      go: { href: "/money" },
      done: b.ticks.includes("money"),
    },
    search(b, "Type “Spanish”, or the name of any screen or setting."),
    look(b),
  ];
  return steps.filter((s) => s !== null);
}
