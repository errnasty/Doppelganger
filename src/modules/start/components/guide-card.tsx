"use client";

import { useEffect, useRef, useState } from "react";
import NextLink from "next/link";
import { ArrowRight, Check, Dumbbell, EllipsisVertical, Play, Rss, Share, Smartphone, SquarePlus, Wallet, X, type LucideIcon } from "lucide-react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Collapse } from "@/components/collapse";
import { useSave } from "@/components/use-save";
import { tickStep } from "@/lib/start/actions";
import { startTour } from "@/lib/start/tour";
import { cn } from "@/lib/utils";
import { hideGuide } from "@/modules/start/actions";
import type { Guide } from "@/modules/start/queries";
import type { Card, Extra } from "@/modules/start/steps";
import { useSample } from "./use-sample";

const ICONS: Record<Extra["id"], LucideIcon> = { workout: Dumbbell, site: Rss, account: Wallet, install: Smartphone };

/** Pictures of the first things to do. A tap on one points the way on the screen itself; doing it ticks it off. */
export function GuideCard({ guide: { sample, cards, extras }, pictures }: { guide: Guide; pictures: Record<string, React.ReactNode> }) {
  const { error, pending, save } = useSave();
  const own = useSample();
  const [installing, setInstalling] = useState(false);
  const strip = useRef<HTMLUListElement>(null);
  const done = cards.filter((c) => c.done).length;
  const next = cards.find((c) => !c.done)?.id;
  const failed = error ?? own.error;
  const install = extras.find((e) => e.id === "install");

  // The next one is in sight, however many came before it.
  useEffect(() => {
    const card = strip.current?.querySelector<HTMLElement>("[data-next]");
    if (card) strip.current!.scrollLeft = card.offsetLeft - strip.current!.offsetLeft;
  }, [next]);

  return (
    <section aria-label="Getting started" className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <Heading level={2} className="shrink-0 whitespace-nowrap">
          {next ? (sample ? "Try these" : "Start here") : "All done"}
        </Heading>
        <span className="flex min-w-0 flex-1 items-center gap-1" role="img" aria-label={`${done} of ${cards.length} done`}>
          {(next ? cards : []).map((c) => (
            <i key={c.id} className={cn("h-1.5 w-4 rounded-full transition-colors duration-300", c.done ? "bg-brand" : "bg-border")} />
          ))}
        </span>
        {!next && sample && <Button label="Use my own data" variant="primary" size="sm" isLoading={own.busy} onClick={own.close} />}
        <IconButton
          label={next ? "Hide the getting-started guide" : "Close the getting-started guide"}
          variant="ghost"
          className="-mr-2"
          icon={<X className="h-4 w-4" />}
          isDisabled={pending}
          onClick={() => save(hideGuide)}
        />
      </div>
      {failed && <Banner status="error" title={failed} />}
      <ul
        ref={strip}
        className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 pt-1 [scrollbar-width:none] lg:mx-0 lg:grid lg:grid-cols-6 lg:overflow-visible lg:px-0"
      >
        {cards.map((c) => (
          <li key={c.id} data-next={c.id === next || undefined} className="w-40 shrink-0 snap-start lg:w-auto">
            <Lesson card={c} next={c.id === next} picture={pictures[c.id]} />
          </li>
        ))}
      </ul>
      {extras.length > 0 && (
        <ul className="grid auto-cols-fr grid-flow-col gap-2">
          {extras.map((e) => (
            <li key={e.id} className="flex">
              <ExtraTile extra={e} open={installing} onInstall={() => setInstalling(!installing)} />
            </li>
          ))}
        </ul>
      )}
      {install && !install.done && (
        <Collapse open={installing}>
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 rounded-lg bg-muted p-4 text-sm font-medium">
            <Tap icon={install.on === "iphone" ? Share : EllipsisVertical} says={install.on === "iphone" ? "Share" : "Menu"} />
            <ArrowRight aria-label="then" className="h-4 w-4 text-muted-foreground" />
            <Tap icon={install.on === "iphone" ? SquarePlus : Smartphone} says={install.on === "iphone" ? "Add to Home Screen" : "Install app"} />
            <Button label="I’ve done this" size="sm" isLoading={pending} onClick={() => save(() => tickStep("install"))} />
          </div>
        </Collapse>
      )}
    </section>
  );
}

function Lesson({ card, next, picture }: { card: Card; next: boolean; picture: React.ReactNode }) {
  return (
    <button type="button" onClick={() => startTour(card.id)} className="group flex w-full flex-col gap-2 rounded-xl text-left text-sm font-medium">
      <span className={cn("block w-full rounded-xl transition-opacity", next && "ring-2 ring-brand ring-offset-2 ring-offset-background", card.done && "opacity-45")}>
        {picture}
      </span>
      <span className="flex w-full items-center gap-2">
        <span
          aria-hidden
          className={cn(
            "grid h-5 w-5 shrink-0 place-items-center rounded-full transition-transform duration-150 ease-settle motion-safe:group-active:scale-90",
            card.done ? "bg-success text-background" : next ? "bg-brand text-brand-foreground" : "bg-muted text-foreground",
          )}
        >
          {card.done ? <Check className="h-3 w-3" strokeWidth={3} /> : <Play className="ml-px h-2.5 w-2.5 fill-current" />}
        </span>
        <span className="min-w-0 leading-tight">
          {card.label}
          {card.done && <span className="sr-only">, done</span>}
        </span>
      </span>
    </button>
  );
}

function ExtraTile({ extra, open, onInstall }: { extra: Extra; open: boolean; onInstall: () => void }) {
  const Icon = extra.done ? Check : ICONS[extra.id];
  const inside = (
    <>
      <Icon aria-hidden className={cn("h-5 w-5 shrink-0", extra.done ? "text-success" : "text-muted-foreground")} />
      <span className="text-balance leading-tight">
        {extra.label}
        {extra.done && <span className="sr-only">, done</span>}
      </span>
    </>
  );
  const look =
    "flex min-h-16 w-full flex-col items-center justify-center gap-1.5 rounded-lg border border-border px-1 py-2 text-center text-xs font-medium hover:bg-accent sm:min-h-11 sm:flex-row sm:text-sm";
  if (extra.href)
    return (
      <NextLink href={extra.href} className={look}>
        {inside}
      </NextLink>
    );
  return (
    <button type="button" aria-expanded={extra.done ? undefined : open} disabled={extra.done} onClick={onInstall} className={look}>
      {inside}
    </button>
  );
}

/** A button of the browser's own, as it looks there. */
function Tap({ icon: Icon, says }: { icon: LucideIcon; says: string }) {
  return (
    <span className="flex items-center gap-2">
      <span className="grid h-9 w-9 place-items-center rounded-lg border border-border bg-background">
        <Icon aria-hidden className="h-5 w-5" />
      </span>
      {says}
    </span>
  );
}
