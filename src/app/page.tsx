import type { Metadata } from "next";
import { headers } from "next/headers";
import Image, { type StaticImageData } from "next/image";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Brain, Dumbbell, House, type LucideIcon, Wallet } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { hiddenTabs } from "@/lib/flags";
import { parsePreferences, parseRecord } from "@/lib/preferences/schema";
import { getUserSettings } from "@/lib/settings/store";
import { vouchedUser } from "@/lib/supabase/vouch";
import { cn } from "@/lib/utils";
import { StreamsArt, StreamsMark } from "@/components/landing/streams-art";
import { SymbolArt } from "@/components/symbols/symbol-art";
import type { EmptyArt } from "@/components/symbols/pictures";
import { BrandMark } from "@/components/shell/brand-mark";
import { BrandName } from "@/components/shell/brand-name";
import { startScreen } from "@/components/shell/menu";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import bodyDark from "@/components/landing/screens/body-dark.webp";
import bodyLight from "@/components/landing/screens/body-light.webp";
import homeDark from "@/components/landing/screens/home-dark.webp";
import homeLight from "@/components/landing/screens/home-light.webp";
import moneyDark from "@/components/landing/screens/money-dark.webp";
import moneyLight from "@/components/landing/screens/money-light.webp";
import "@/components/landing/landing.css";

export const metadata: Metadata = {
  title: "Doppelgänger: your real life, levelled up",
  description:
    "A character sheet for your real life: your body, your mind and your money, and the skills you're working on, in one private place.",
  openGraph: {
    title: "Doppelgänger",
    description:
      "A character sheet for your real life: your body, your mind and your money, and the skills you're working on, in one private place.",
    type: "website",
  },
};

const TABS: { art: EmptyArt; icon: LucideIcon; name: string; title: string; text: string }[] = [
  {
    art: "home",
    icon: House,
    name: "Home",
    title: "Your double.",
    text: "Strength, Stamina and Knowledge as three numbers, plus the skills you're working on.",
  },
  {
    art: "body",
    icon: Dumbbell,
    name: "Body",
    title: "Trained, not guessed.",
    text: "Your watch says how you ran and lifted. Body says how ready you are.",
  },
  {
    art: "mind",
    icon: Brain,
    name: "Mind",
    title: "Read. Then remember.",
    text: "Feeds, a daily brief and your own library, with flashcards that make it stick.",
  },
  {
    art: "money",
    icon: Wallet,
    name: "Money",
    title: "Where it went.",
    text: "Budgets, net worth and investments. No AI ever sees a single payment.",
  },
];

/** The app itself, showing its own sample data. */
const SCREENS: { name: string; text: string; alt: string; light: StaticImageData; dark: StaticImageData }[] = [
  {
    name: "Home.",
    text: "Who you are today, and one thing to do next.",
    alt: "Home on a phone: three stats drawn as a triangle, a suggestion and today's list",
    light: homeLight,
    dark: homeDark,
  },
  {
    name: "Body.",
    text: "What you've trained, and whether to train again.",
    alt: "Body on a phone: strength, stamina and the parts trained in the last two weeks",
    light: bodyLight,
    dark: bodyDark,
  },
  {
    name: "Money.",
    text: "What's left this month, by budget.",
    alt: "Money on a phone: what was spent this month against each budget",
    light: moneyLight,
    dark: moneyDark,
  },
];

const WIDE = "mx-auto w-full max-w-6xl px-5 sm:px-8";
const BUTTON = "cut-sm inline-flex min-h-12 items-center justify-center border border-foreground px-4 font-semibold transition-opacity hover:opacity-80 sm:px-6";
const FILLED = cn(BUTTON, "bg-foreground text-background");
const PLAIN = cn(BUTTON, "bg-background");
const HEADING = "editorial-display text-balance text-3xl sm:text-5xl";
const QUIET_LINK = "tap-area text-muted-foreground hover:text-foreground";

/** The screen someone who's signed in chose to open the app on. */
async function appHref(): Promise<string | null> {
  if (!vouchedUser(await headers())) return null;
  const { user } = await requireUser();
  const settings = await getUserSettings(user.id).catch(() => null);
  return startScreen(parsePreferences(parseRecord(settings?.preferences)?.preferences), hiddenTabs());
}

export default async function LandingPage({ searchParams }: { searchParams: Promise<{ front?: string }> }) {
  // Opening the app lands here: go straight on, unless they asked for this page (FRONT_PAGE).
  const app = await appHref();
  if (app && (await searchParams).front === undefined) redirect(app);

  return (
    <main className="min-h-dvh bg-background text-foreground [font-family:var(--app-font-ui)]">
      {/* Fills the screen, but not so much of a tall one that nothing shows below it. */}
      <section className="relative flex min-h-[min(100svh,54rem)] flex-col overflow-hidden border-b">
        <StreamsArt />
        <header className="relative border-b bg-background">
          <div className={cn(WIDE, "flex min-h-14 items-center gap-3 sm:min-h-16 sm:gap-6")}>
            <span className="mr-auto flex items-center gap-2">
              <BrandMark className="h-6 w-auto" />
              <BrandName className="h-6" />
            </span>
            <Link href="/guide" className="hidden font-medium hover:underline sm:inline">
              Guide
            </Link>
            <Link href={app ?? "/login"} className="tap-area whitespace-nowrap font-medium hover:underline">
              {app ? "Open the app" : "Sign in"}
            </Link>
            <ThemeToggle />
          </div>
        </header>
        <div className={cn(WIDE, "pointer-events-none relative flex flex-1 flex-col pb-8 md:grid md:grid-cols-2 md:gap-8 md:pb-12")}>
          <StreamsMark className="my-6 min-h-40 flex-1 basis-0 md:order-last md:my-16" />
          <div className="max-w-xl md:self-end [&_a]:pointer-events-auto">
            <h1 data-clear className="editorial-display text-balance text-[clamp(2.5rem,6vw,4.75rem)] font-bold">
              Your real life, as a character you level up.
            </h1>
            <p data-clear className="mt-4 max-w-md text-pretty text-lg sm:mt-5">
              Your runs, your reading and your spending flow into one private place, and become someone you can watch grow.
            </p>
            <div data-clear className="mt-6 flex flex-wrap gap-2.5 sm:mt-7">
              <Link href={app ?? "/signup"} className={FILLED}>
                {app ? "Go to your double" : "Create your double"}
              </Link>
              <a href="#how-it-works" className={PLAIN}>
                How it works
              </a>
            </div>
            <p data-clear className="mt-3.5 text-sm text-muted-foreground">
              By invitation. Free, and your data stays yours.
            </p>
          </div>
        </div>
      </section>

      <section id="how-it-works" className={cn(WIDE, "py-16 sm:py-24")}>
        <h2 className={cn(HEADING, "max-w-2xl")}>Four tabs, and one to ask about them all.</h2>
        <div className="cut mt-10 grid divide-y overflow-hidden border sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-y-0">
          {TABS.map(({ art, icon: Icon, name, title, text }) => (
            <article key={name} data-tab={art} className="grid grid-cols-[6rem_1fr] items-center gap-x-4 p-5 sm:block sm:p-6">
              <SymbolArt art={{ kind: "empty", art }} className="h-24 sm:mb-4 sm:h-36">
                <Icon aria-hidden className="mx-auto h-8 w-8 text-brand sm:mx-0 sm:mb-4" />
              </SymbolArt>
              <div>
                <p className={cn("text-sm font-semibold", art !== "home" && "text-brand")}>{name}</p>
                <h3 className="editorial-display mt-1 text-xl">{title}</h3>
                <p className="mt-2 text-pretty text-sm text-muted-foreground">{text}</p>
              </div>
            </article>
          ))}
        </div>
        <div data-tab="ask" className="cut mt-4 flex flex-col gap-2 border p-5 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:p-6">
          <p className="editorial-display text-xl">“Why was I so tired on Thursday?”</p>
          <p className="text-sm font-semibold text-brand">Ask answers from what the other four know.</p>
        </div>
      </section>

      <section className="border-y bg-muted/40 py-16 sm:py-24">
        <div className={WIDE}>
          <h2 className={HEADING}>One glance in the morning.</h2>
          <p className="mt-3 text-lg text-muted-foreground">The app itself, with sample data.</p>
        </div>
        {/* On a phone these scroll sideways, past the edges of the page. */}
        <div tabIndex={0} role="group" aria-label="Screens from the app" className="mx-auto mt-10 flex w-full max-w-6xl snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-2 sm:justify-between sm:gap-8 sm:px-8">
          {SCREENS.map(({ name, text, alt, light, dark }) => (
            <figure key={name} className="w-[72%] max-w-72 shrink-0 snap-center sm:w-auto sm:shrink">
              <Image src={light} alt={alt} unoptimized className="h-auto w-full rounded-3xl border dark:hidden" />
              <Image src={dark} alt={alt} unoptimized className="hidden h-auto w-full rounded-3xl border dark:block" />
              <figcaption className="mt-3.5 text-sm text-muted-foreground">
                <span className="font-semibold text-foreground">{name}</span> {text}
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      <section className={cn(WIDE, "py-16 text-center sm:py-24")}>
        <h2 className="editorial-display text-balance text-4xl sm:text-6xl">Build your double.</h2>
        <div className="mt-8 flex flex-wrap justify-center gap-2.5">
          <Link href={app ?? "/signup"} className={FILLED}>
            {app ? "Go to your double" : "Create your double"}
          </Link>
          {!app && (
            <Link href="/login" className={PLAIN}>
              Sign in
            </Link>
          )}
        </div>
      </section>

      <footer className="border-t">
        <div className={cn(WIDE, "flex flex-wrap items-center gap-x-6 gap-y-3 py-8 text-sm")}>
          <span className="mr-auto flex items-center gap-2">
            <BrandMark className="h-5 w-auto" />
            <BrandName />
          </span>
          <Link href="/guide" className={QUIET_LINK}>
            Guide
          </Link>
          {app ? (
            <Link href={app} className={QUIET_LINK}>
              Open the app
            </Link>
          ) : (
            <>
              <Link href="/login" className={QUIET_LINK}>
                Sign in
              </Link>
              <Link href="/signup" className={QUIET_LINK}>
                Create an account
              </Link>
            </>
          )}
        </div>
      </footer>
    </main>
  );
}
