import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ChevronDown, Play } from "lucide-react";
import { GUIDE_SECTIONS, SHORTCUTS } from "@/data/guide";
import { cn } from "@/lib/utils";
import { GUIDE_LESSONS, LESSONS, Shot, type LessonId } from "@/modules/start";

export const metadata: Metadata = {
  title: "Guide",
  description: "Doppelgänger in pictures: look around, log practice, write a note, ask, search and pick your look.",
};

/** Opens the app where the lesson begins, with the tour pointing the way. */
const playing = (id: LessonId) => `${LESSONS[id].start}${LESSONS[id].start.includes("?") ? "&" : "?"}tour=${id}`;

export default function GuidePage() {
  return (
    <div className="min-h-dvh bg-background text-foreground [font-family:var(--app-font-ui)]">
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="editorial-display text-3xl sm:text-4xl">In pictures</h1>
          <Link href="/home" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium hover:underline">
            Open the app <ArrowRight aria-hidden className="h-4 w-4" />
          </Link>
        </header>

        <div className="mt-8 flex flex-col gap-12">
          {GUIDE_LESSONS.map((id) => {
            const { label, steps, shots } = LESSONS[id];
            return (
              <section key={id} aria-labelledby={id} className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-3">
                  <h2 id={id} className="editorial-display text-2xl">
                    {label}
                  </h2>
                  <Link
                    href={playing(id)}
                    prefetch={false}
                    aria-label={`Show me: ${label}`}
                    className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-brand px-4 text-sm font-semibold text-brand-foreground"
                  >
                    <Play aria-hidden className="h-3.5 w-3.5 fill-current" />
                    Show me
                  </Link>
                </div>
                <ol className={cn("grid gap-x-3 gap-y-5", shots.length === 1 ? "max-w-xl" : shots.length > 3 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-2 sm:grid-cols-3")}>
                  {shots.map((marks, n) => (
                    <li key={n} className={cn("text-sm font-medium", shots.length === 1 ? "grid grid-cols-2 items-center gap-4" : "flex flex-col gap-2")}>
                      <Shot lesson={id} n={n} />
                      <span className="flex flex-col gap-2">
                        {marks.map((m) => (
                          <span key={m} className={cn("flex items-center gap-2", steps[m].only === "phone" && "lg:hidden", steps[m].only === "wide" && "max-lg:hidden")}>
                            <b className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-brand text-xs text-brand-foreground">{m + 1}</b>
                            {steps[m].tag}
                          </span>
                        ))}
                      </span>
                    </li>
                  ))}
                </ol>
              </section>
            );
          })}
        </div>

        <section aria-labelledby="keys" className="mt-14 hidden lg:block">
          <h2 id="keys" className="editorial-display text-2xl">
            Keys
          </h2>
          <ul className="mt-3 grid grid-cols-2 gap-x-8 gap-y-3">
            {SHORTCUTS.map((s) => (
              <li key={s.label} className="flex items-center justify-between gap-4 text-sm">
                {s.label}
                <span className="flex shrink-0 items-center gap-1.5">
                  {s.keys.map((k) => (
                    <kbd key={k} className="rounded border border-border bg-muted px-1.5 py-0.5 text-2xs font-medium">
                      {k}
                    </kbd>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <details className="group mt-14 border-t border-border pt-4">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
            <h2 className="editorial-display text-2xl">Everything, in words</h2>
            <ChevronDown aria-hidden className="h-5 w-5 text-muted-foreground transition-transform group-open:rotate-180" />
          </summary>
          <ul className="mt-3 divide-y divide-border">
            {GUIDE_SECTIONS.map(({ id, icon: Icon, title, what, how, href }) => (
              <li key={id} className="flex gap-3 py-4 text-sm">
                <Icon aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-brand" />
                <div className="min-w-0">
                  <h3 className="font-semibold">{href ? <Link href={href} className="hover:underline">{title}</Link> : title}</h3>
                  <p className="mt-0.5">{what}</p>
                  <p className="mt-0.5 text-muted-foreground">{how}</p>
                </div>
              </li>
            ))}
          </ul>
        </details>
      </div>
    </div>
  );
}
