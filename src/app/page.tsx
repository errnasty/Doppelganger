import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Brain,
  Dumbbell,
  House,
  Wallet,
} from "lucide-react";
import { requireUser } from "@/lib/auth";
import { hiddenTabs } from "@/lib/flags";
import { parsePreferences, parseRecord } from "@/lib/preferences/schema";
import { getUserSettings } from "@/lib/settings/store";
import { vouchedUser } from "@/lib/supabase/vouch";
import { Reveal } from "@/components/landing/reveal";
import { LandingReveal } from "@/components/landing/landing-reveal";
import { SymbolArt } from "@/components/symbols/symbol-art";
import { BrandMark } from "@/components/shell/brand-mark";
import { BrandName } from "@/components/shell/brand-name";
import { startScreen } from "@/components/shell/menu";
import { ThemeToggle } from "@/components/shell/theme-toggle";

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

const PILLARS = [
  {
    label: "Home",
    icon: House,
    title: "Your double.",
    blurb: "Strength, Stamina and Knowledge as three numbers, plus the skills you're working on. Every hour moves one up.",
  },
  {
    label: "Body",
    icon: Dumbbell,
    title: "Trained, not guessed.",
    blurb: "Your watch, or files from Strava, tell it how you ran and lifted. It tells you how ready you are and whether you're getting stronger.",
  },
  {
    label: "Mind",
    icon: Brain,
    title: "Read. Then remember.",
    blurb: "Feeds, a daily brief and your own library, with flashcards that make it stick and answers footnoted to what you've read.",
  },
  {
    label: "Money",
    icon: Wallet,
    title: "Where it went.",
    blurb: "Net worth, budgets and investments. Forwarded bank alerts file themselves, and no AI ever sees a single payment.",
  },
];

const COMPARE = [
  { feature: "RSS reader built in", notion: "—", readwise: "Partial", obsidian: "Plugin", sb: "✓ First-class" },
  { feature: "Spaced repetition", notion: "—", readwise: "Highlights only", obsidian: "Plugin", sb: "✓ Built in" },
  { feature: "Chat over your library, with citations", notion: "AI, not grounded", readwise: "—", obsidian: "Plugin, self-config", sb: "✓ With footnotes" },
  { feature: "Runs on your machine / your Postgres", notion: "—", readwise: "—", obsidian: "✓ Local files", sb: "✓ Self-hostable" },
  { feature: "Price", notion: "$10/mo", readwise: "$8/mo", obsidian: "Free / $8", sb: "Free · bring your own keys" },
];

export default async function LandingPage() {
  // Opening the app lands here: go straight on to the screen they chose.
  if (vouchedUser(await headers())) {
    const { user } = await requireUser();
    const settings = await getUserSettings(user.id).catch(() => null);
    redirect(startScreen(parsePreferences(parseRecord(settings?.preferences)?.preferences), hiddenTabs()));
  }

  const today = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Singapore" });

  return (
    <main className="min-h-dvh bg-background text-foreground">
      {/* ── MASTHEAD BAR ────────────────────────────────────────────── */}
      <header className="mx-auto w-full max-w-6xl border-b-4 border-double border-foreground px-5 pb-4 pt-5 sm:px-8">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <BrandMark className="h-5 w-auto sm:h-6" />
            <BrandName className="sm:h-6" />
          </div>
          <nav className="flex items-center gap-3 text-sm sm:gap-5">
            <Link href="/guide" className="hidden text-muted-foreground hover:text-foreground sm:inline">
              Guide
            </Link>
            <Link href="/login" className="whitespace-nowrap text-muted-foreground hover:text-foreground">
              Sign in
            </Link>
            {/* On a phone the button just below says the same, and there is no room for both. */}
            <Link
              href="/signup"
              className="hidden font-semibold underline decoration-2 underline-offset-2 sm:inline"
            >
              Get started
            </Link>
            <ThemeToggle />
          </nav>
        </div>
      </header>

      {/* ── HERO ────────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden border-b border-foreground">
        <div className="landing-hero-glow" aria-hidden />
        <div className="relative mx-auto w-full max-w-5xl px-5 py-16 sm:px-8 sm:py-20">
          {/* date / issue line */}
          <LandingReveal className="mb-8 flex items-baseline gap-4" delay={0} as="self">
            <span className="editorial-eyebrow font-medium text-foreground">{today}</span>
            <span className="landing-rule h-px flex-1 bg-foreground" />
            <span className="editorial-eyebrow">The Whole-Person Issue</span>
          </LandingReveal>

          {/* staggered headline */}
          <LandingReveal>
            <h1
              className="lh-stagger editorial-display font-extrabold"
              style={{ fontSize: "clamp(2.6rem, 11vw, 8.5rem)", lineHeight: 0.92, letterSpacing: "-0.04em" }}
            >
              <span className="lh-line">Your real life,</span>
              <span className="lh-line">as a character</span>
              <span className="lh-line font-medium italic">you level up.</span>
            </h1>
          </LandingReveal>

          {/* pitch, beside the logo in symbols */}
          <div className="mt-6 grid gap-6 sm:mt-14 md:grid-cols-2 [&>*]:min-w-0">
            <SymbolArt art={{ kind: "logo" }} once="logo" className="h-44 md:order-last md:-mt-10 md:h-80" />
            <div className="max-w-xl">
              <Reveal>
                <p className="text-lg leading-relaxed">
                  Your body, your mind and your money in one private place. Train, read and practise as you already do, and
                  watch <em>your</em> double grow.
                </p>
              </Reveal>
              <Reveal delay={120}>
                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <Link
                    href="/signup"
                    className="landing-btn-primary inline-flex h-12 items-center gap-2 rounded-none px-6 text-sm font-semibold text-background"
                    style={{ background: "hsl(var(--foreground))" }}
                  >
                    Create your double <ArrowRight className="landing-arr h-4 w-4" />
                  </Link>
                  <Link
                    href="/guide"
                    className="landing-btn-secondary inline-flex h-12 items-center gap-2 rounded-none border border-foreground px-5 text-sm font-medium"
                  >
                    <BookOpen className="h-4 w-4" /> See how it works
                  </Link>
                </div>
              </Reveal>
              <div className="mt-5 text-sm text-muted-foreground">
                Free, and yours to host.
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── FOUR PILLARS ────────────────────────────────────────────── */}
      <section className="mx-auto w-full max-w-6xl border-b border-foreground px-5 py-16 sm:px-8 sm:py-20">
        <LandingReveal className="mb-10 flex flex-wrap items-baseline gap-3" delay={0} as="self">
          <div className="editorial-display text-2xl font-semibold sm:text-[2rem]">
            Four tabs, and one to ask about them all.
          </div>
          <span className="landing-rule h-px flex-1 bg-border" />
        </LandingReveal>

        <div className="grid grid-cols-1 border-y border-foreground sm:grid-cols-2 lg:grid-cols-4">
          {PILLARS.map((p, i) => {
            const Icon = p.icon;
            return (
              <Reveal as="div" key={p.label} delay={i * 90}>
                <div
                  className={
                    "landing-pillar h-full border-border p-6 sm:p-8" +
                    (i < PILLARS.length - 1 ? " border-b lg:border-b-0 lg:border-r" : "")
                  }
                >
                  <div className="mb-6 flex items-baseline gap-2">
                    <span className="landing-pillar-eyebrow text-sm font-semibold">{p.label}</span>
                    <Icon className="landing-pillar-eyebrow ml-auto h-4 w-4" />
                  </div>
                  <div className="landing-pillar-title editorial-display text-2xl font-semibold leading-tight">
                    {p.title}
                  </div>
                  <p className="landing-pillar-prose mt-3 text-sm leading-relaxed text-muted-foreground">
                    {p.blurb}
                  </p>
                </div>
              </Reveal>
            );
          })}
        </div>
        <p className="mt-6 max-w-xl text-base leading-relaxed">
          <strong className="font-semibold">Ask</strong> is the fifth tab. Put a question about yourself in plain words, and
          it answers from what the other four know.
        </p>
      </section>

      {/* ── PRODUCT SCREENSHOTS (mocks) ────────────────────────────── */}
      <section className="border-b border-foreground bg-muted/40">
        <div className="mx-auto w-full max-w-6xl px-5 py-16 sm:px-8 sm:py-20">
          <LandingReveal className="mb-10 flex flex-wrap items-baseline gap-3" delay={0} as="self">
            <div className="editorial-display text-2xl font-semibold sm:text-[2rem]">
              A closer look at Mind.
            </div>
            <span className="landing-rule h-px flex-1 bg-border" />
          </LandingReveal>

          <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
            {/* Today mini */}
            <Reveal as="div">
              <figure className="m-0">
                <div className="h-80 overflow-hidden border border-foreground bg-card">
                  <div className="flex items-baseline gap-3 border-b border-border px-5 py-3">
                    <span className="editorial-eyebrow font-medium text-foreground">Today</span>
                    <span className="editorial-eyebrow">Saturday · July 18</span>
                  </div>
                  <div className="p-5">
                    <div className="editorial-display text-2xl font-bold">Your morning brief.</div>
                    <div className="mt-1 text-xs italic text-muted-foreground">
                      4 sources · 37 unread · ≈ 12 min
                    </div>
                    <div className="mt-5 flex flex-col gap-4">
                      {[
                        { tag: "Macro", title: "Japan's yield curve is telling you something", body: "The 30y–10y spread is back to 2007 levels…" },
                        { tag: "Strategy", title: "The aggregation theory of LLM distribution", body: "Why model providers capture the value…" },
                        { tag: "Infrastructure", title: "Why megaprojects always run over" },
                      ].map((item) => (
                        <div key={item.title} className="border-l-2 border-foreground pl-3">
                          <div className="editorial-eyebrow mb-1 text-2xs">{item.tag}</div>
                          <div className="text-sm font-semibold leading-snug">{item.title}</div>
                          {item.body && (
                            <div className="mt-1 text-xs leading-snug text-muted-foreground">{item.body}</div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
                <figcaption className="mt-3 flex items-baseline gap-2">
                  <span className="editorial-eyebrow font-medium text-foreground">Today</span>
                  <span className="text-sm text-muted-foreground">A morning brief, drafted from your feeds.</span>
                </figcaption>
              </figure>
            </Reveal>

            {/* Feeds mini */}
            <Reveal as="div" delay={90}>
              <figure className="m-0">
                <div className="flex h-80 overflow-hidden border border-foreground bg-card">
                  <div className="w-1/3 shrink-0 border-r border-border bg-muted/40 p-4">
                    <div className="editorial-eyebrow mb-3 font-medium text-foreground">Feeds</div>
                    <div className="flex flex-col gap-1.5">
                      <div className="flex justify-between bg-foreground px-2 py-1 text-xs text-background">
                        <span>All</span><span className="font-mono text-2xs">37</span>
                      </div>
                      <div className="flex justify-between px-2 py-1 text-xs text-muted-foreground">
                        <span>Starred</span><span className="font-mono text-2xs">11</span>
                      </div>
                      <div className="flex justify-between px-2 py-1 text-xs text-muted-foreground">
                        <span>Read later</span><span className="font-mono text-2xs">18</span>
                      </div>
                      <div className="editorial-eyebrow mt-3 px-2 text-2xs">Folders</div>
                      <div className="px-2 py-1 text-xs text-muted-foreground">Macroeconomics · 8</div>
                      <div className="px-2 py-1 text-xs text-muted-foreground">AI &amp; Tooling · 14</div>
                    </div>
                  </div>
                  <div className="flex-1 overflow-hidden p-4">
                    <div className="mb-3 flex gap-1">
                      <span className="bg-foreground px-2 py-1 text-2xs text-background">Unread</span>
                      <span className="text-2xs text-muted-foreground">All</span>
                      <span className="text-2xs text-muted-foreground">Starred</span>
                    </div>
                    <div className="border-l-2 border-foreground bg-muted/40 px-3 py-2.5">
                      <div className="editorial-eyebrow mb-1 text-2xs">Stratechery · 2h · 9 min</div>
                      <div className="text-sm font-semibold leading-snug">
                        The aggregation theory of LLM distribution
                      </div>
                      <div className="mt-1 text-xs leading-snug text-muted-foreground">
                        A rare full-throated argument for why model providers capture value.
                      </div>
                    </div>
                    <div className="border-b border-border py-2.5">
                      <div className="editorial-eyebrow mb-1 text-2xs">FT Alphaville · 3h · 7 min</div>
                      <div className="text-sm font-semibold leading-snug">Japan&apos;s yield curve is telling you something</div>
                    </div>
                    <div className="py-2.5 opacity-55">
                      <div className="editorial-eyebrow mb-1 text-2xs">Benedict Evans · yesterday</div>
                      <div className="text-sm leading-snug">The compounding economics of compute</div>
                    </div>
                  </div>
                </div>
                <figcaption className="mt-3 flex items-baseline gap-2">
                  <span className="editorial-eyebrow font-medium text-foreground">Feeds</span>
                  <span className="text-sm text-muted-foreground">A three-pane reader that keeps up.</span>
                </figcaption>
              </figure>
            </Reveal>

            {/* Ask mini */}
            <Reveal as="div">
              <figure className="m-0">
                <div className="h-80 overflow-hidden border border-foreground bg-card">
                  <div className="flex items-baseline gap-3 border-b border-border px-5 py-3">
                    <span className="editorial-eyebrow font-medium text-foreground">Ask</span>
                    <span className="text-sm">AI safety this week</span>
                    <span className="editorial-eyebrow ml-auto">· 4 sources</span>
                  </div>
                  <div className="p-5">
                    <div className="mb-4 flex justify-end">
                      <div className="max-w-[78%] bg-muted px-3 py-2 text-xs leading-relaxed">
                        Summarize what I&apos;ve read about AI safety this week.
                      </div>
                    </div>
                    <div className="editorial-eyebrow mb-2 font-medium text-foreground text-2xs">◆ Answer · grounded in 4 sources</div>
                    <div className="text-xs leading-relaxed">
                      <p className="m-0 mb-2">
                        Across the four pieces you saved, the thread is a <em>shift away from capability benchmarks</em>{" "}
                        toward elicitation-grounded evaluation. <span className="font-mono text-2xs font-bold">[01]</span>{" "}
                        <span className="font-mono text-2xs font-bold">[02]</span>
                      </p>
                      <p className="m-0 mb-2">
                        METR proposes a <em>task-time horizon</em> metric.{" "}
                        <span className="font-mono text-2xs font-bold">[03]</span>
                      </p>
                    </div>
                    <div className="mt-4 border-t border-border pt-3">
                      <div className="editorial-eyebrow mb-1.5 text-2xs">Sources</div>
                      <div className="text-xs leading-relaxed text-muted-foreground">
                        <div><span className="font-mono text-2xs font-bold">[01]</span> METR&apos;s 2025 retrospective</div>
                        <div><span className="font-mono text-2xs font-bold">[02]</span> AISI: Why capability evals fail</div>
                      </div>
                    </div>
                  </div>
                </div>
                <figcaption className="mt-3 flex items-baseline gap-2">
                  <span className="editorial-eyebrow font-medium text-foreground">Ask</span>
                  <span className="text-sm text-muted-foreground">Answers with footnotes to your own library.</span>
                </figcaption>
              </figure>
            </Reveal>

            {/* Study mini */}
            <Reveal as="div" delay={90}>
              <figure className="m-0">
                <div className="h-80 overflow-hidden border border-foreground bg-card p-5">
                  <div className="flex items-baseline gap-3">
                    <span className="editorial-eyebrow font-medium text-foreground">Study</span>
                    <span className="editorial-eyebrow">Today&apos;s queue · 12 cards</span>
                    <span className="h-px flex-1 bg-border" />
                    <span className="editorial-eyebrow">4 / 12</span>
                  </div>
                  <div className="mt-5 flex min-h-[200px] flex-col border border-foreground bg-muted/40 p-6">
                    <div className="editorial-eyebrow mb-4 text-2xs">Prompt · from &ldquo;The Aggregation Theory&rdquo;</div>
                    <div className="editorial-display text-xl font-semibold leading-snug">
                      Which layer of the LLM stack does Thompson now argue captures the aggregation rents?
                    </div>
                    <div className="flex-1" />
                    <div className="mt-5 flex flex-wrap gap-2">
                      <span className="border border-foreground px-3 py-1.5 text-xs">Again</span>
                      <span className="border border-foreground px-3 py-1.5 text-xs">Hard</span>
                      <span className="bg-foreground px-3 py-1.5 text-xs text-background">Good</span>
                      <span className="border border-foreground px-3 py-1.5 text-xs">Easy</span>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center gap-3">
                    <div className="h-[3px] flex-1 bg-border">
                      <div className="h-full w-1/3 bg-foreground" />
                    </div>
                    <span className="editorial-eyebrow text-2xs">Next in 3d</span>
                  </div>
                </div>
                <figcaption className="mt-3 flex items-baseline gap-2">
                  <span className="editorial-eyebrow font-medium text-foreground">Study</span>
                  <span className="text-sm text-muted-foreground">Flashcards distilled from anything you saved.</span>
                </figcaption>
              </figure>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ── COMPARISON ─────────────────────────────────────────────── */}
      <section className="mx-auto w-full max-w-6xl border-b border-foreground px-5 py-16 sm:px-8 sm:py-20">
        <LandingReveal className="mb-9 flex flex-wrap items-baseline gap-3" delay={0} as="self">
          <div className="editorial-display text-2xl font-semibold sm:text-[2rem]">
            Why not just use … for reading?
          </div>
          <span className="landing-rule h-px flex-1 bg-border" />
        </LandingReveal>

        {/* Scrollable on small screens so the 5-col table doesn't overflow */}
        <div className="overflow-x-auto">
          <div className="min-w-[640px] border border-foreground">
            {/* header */}
            <div className="grid grid-cols-[200px_repeat(4,1fr)] border-b-2 border-foreground">
              <div className="editorial-eyebrow p-4 font-medium text-foreground">Feature</div>
              <div className="border-l border-border p-4 editorial-eyebrow">Notion</div>
              <div className="border-l border-border p-4 editorial-eyebrow">Readwise</div>
              <div className="border-l border-border p-4 editorial-eyebrow">Obsidian</div>
              <div className="border-l border-border bg-foreground p-4 text-xs font-medium text-background">
                Doppelgänger
              </div>
            </div>
            {/* rows */}
            {COMPARE.map((row, i) => (
              <div
                key={row.feature}
                className={"landing-cmp-row grid grid-cols-[200px_repeat(4,1fr)]" + (i < COMPARE.length - 1 ? " border-b border-border" : "")}
              >
                <div className="p-4 font-semibold">{row.feature}</div>
                <div className="border-l border-border p-4 text-sm text-muted-foreground">{row.notion}</div>
                <div className="border-l border-border p-4 text-sm text-muted-foreground">{row.readwise}</div>
                <div className="border-l border-border p-4 text-sm text-muted-foreground">{row.obsidian}</div>
                <div className="border-l border-border p-4 font-semibold">{row.sb}</div>
              </div>
            ))}
          </div>
        </div>
        <p className="mt-5 text-sm italic text-muted-foreground">
          Not a knock on any of them — they&apos;re wonderful tools. Doppelgänger is what happens when one person tries
          to fold &ldquo;read&rdquo;, &ldquo;keep&rdquo;, and &ldquo;recall&rdquo; into one place.
        </p>
      </section>

      {/* ── CLOSING CTA ────────────────────────────────────────────── */}
      <section className="border-b-4 border-double border-foreground text-center">
        <div className="mx-auto w-full max-w-3xl px-5 py-20 sm:px-8 sm:py-24">
          <Reveal as="div">
            <h2
              className="editorial-display font-extrabold"
              style={{ fontSize: "clamp(2.4rem, 9vw, 5.5rem)", lineHeight: 0.95, letterSpacing: "-0.035em" }}
            >
              Build your
              <br />
              double.
            </h2>
          </Reveal>
          <p className="mx-auto mt-6 max-w-md text-lg text-muted-foreground">
            Free. Yours. Under a minute to start. Bring your own API keys or use ours.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <Link
              href="/signup"
              className="landing-btn-primary inline-flex h-12 items-center gap-2 rounded-none px-6 text-sm font-semibold text-background"
              style={{ background: "hsl(var(--foreground))" }}
            >
              Create your double <ArrowRight className="landing-arr h-4 w-4" />
            </Link>
            <Link
              href="/login"
              className="text-base underline underline-offset-4"
            >
              I already have an account
            </Link>
          </div>
        </div>
      </section>

      {/* ── FOOTER ─────────────────────────────────────────────────── */}
      <footer className="mx-auto w-full max-w-6xl px-5 py-10 sm:px-8 sm:py-12">
        <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
          <div className="col-span-2 sm:col-span-1">
            <div className="flex items-center gap-2">
              <BrandMark className="h-5 w-auto" />
              <BrandName />
            </div>
            <p className="mt-3.5 text-sm leading-relaxed text-muted-foreground">
              A private home for the whole of you.
              <br />
              Built by one person. Open source. Yours.
            </p>
          </div>
          <div>
            <div className="editorial-eyebrow mb-2.5 font-medium text-foreground">Product</div>
            <div className="flex flex-col gap-1.5 text-sm">
              <Link href="/today" className="hover:text-foreground">Today</Link>
              <Link href="/feeds" className="hover:text-foreground">Feeds</Link>
              <Link href="/ask" className="hover:text-foreground">Ask</Link>
              <Link href="/study" className="hover:text-foreground">Study</Link>
              <Link href="/directory" className="hover:text-foreground">Directory</Link>
              <Link href="/guide" className="hover:text-foreground">Guide</Link>
            </div>
          </div>
          <div>
            <div className="editorial-eyebrow mb-2.5 font-medium text-foreground">Account</div>
            <div className="flex flex-col gap-1.5 text-sm">
              <Link href="/login" className="hover:text-foreground">Sign in</Link>
              <Link href="/signup" className="hover:text-foreground">Get started</Link>
            </div>
          </div>
        </div>
      </footer>
    </main>
  );
}
