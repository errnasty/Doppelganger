"use client";

import { useState } from "react";
import NextLink from "next/link";
import { ArrowRight, Check, ChevronDown, Dumbbell, EllipsisVertical, Play, Rss, Share, Smartphone, SquarePlus, Wallet, X, type LucideIcon } from "lucide-react";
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
import type { Extra } from "@/modules/start/steps";
import { useSample } from "./use-sample";

const ICONS: Record<Extra["id"], LucideIcon> = { workout: Dumbbell, site: Rss, account: Wallet, install: Smartphone };

/** The next thing to do, with one picture and one button. The rest is a plain list, folded away. */
export function GuideCard({ guide: { sample, cards, extras }, picture }: { guide: Guide; picture?: React.ReactNode }) {
  const { error, pending, save } = useSave();
  const own = useSample();
  const [all, setAll] = useState(false);
  const [installing, setInstalling] = useState(false);
  const done = cards.filter((c) => c.done).length;
  const next = cards.find((c) => !c.done);
  const failed = error ?? own.error;
  const install = extras.find((e) => e.id === "install");

  return (
    <section aria-label="Getting started" className="flex flex-col rounded-xl border border-border bg-card p-3">
      {failed && <Banner status="error" title={failed} />}
      <div className="flex items-center gap-3">
        {picture && <span className="block w-24 shrink-0 [@media(max-width:22rem)]:hidden">{picture}</span>}
        <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
          <Heading level={2}>{next?.label ?? "All done"}</Heading>
          <div className="flex flex-wrap items-center gap-x-1 gap-y-2">
            {next ? (
              <Button label="Show me" variant="primary" size="sm" icon={<Play className="h-3 w-3 fill-current" />} onClick={() => startTour(next.id)} />
            ) : (
              sample && <Button label="Use my own data" variant="primary" size="sm" isLoading={own.busy} onClick={own.close} />
            )}
            <Button
              label={`${done} of ${cards.length}`}
              aria-label={`${done} of ${cards.length} done. ${all ? "Hide" : "Show"} them all`}
              aria-expanded={all}
              variant="ghost"
              size="sm"
              endContent={<ChevronDown className={cn("h-3.5 w-3.5 transition-transform duration-200", all && "rotate-180")} />}
              onClick={() => setAll(!all)}
            />
          </div>
        </div>
        <IconButton
          label={next ? "Hide the getting-started guide" : "Close the getting-started guide"}
          variant="ghost"
          className="-mr-1 -mt-1 self-start"
          icon={<X className="h-4 w-4" />}
          isDisabled={pending}
          onClick={() => save(hideGuide)}
        />
      </div>
      <Collapse open={all}>
        <ul className="grid gap-x-6 pt-3 sm:grid-cols-2">
          {cards.map((c) => (
            <Line key={c.id} label={c.label} done={c.done} icon={Play} onClick={() => startTour(c.id)} />
          ))}
          {extras.map((e) =>
            e.href ? (
              <Line key={e.id} label={e.label} done={e.done} icon={ICONS[e.id]} href={e.href} />
            ) : (
              <Line key={e.id} label={e.label} done={e.done} icon={ICONS[e.id]} open={installing} onClick={() => setInstalling(!installing)} />
            ),
          )}
        </ul>
        {install && !install.done && (
          <Collapse open={installing}>
            <div className="mt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-2 rounded-lg bg-muted p-4 text-sm font-medium">
              <Tap icon={install.on === "iphone" ? Share : EllipsisVertical} says={install.on === "iphone" ? "Share" : "Menu"} />
              <ArrowRight aria-label="then" className="h-4 w-4 text-muted-foreground" />
              <Tap icon={install.on === "iphone" ? SquarePlus : Smartphone} says={install.on === "iphone" ? "Add to Home Screen" : "Install app"} />
              <Button label="I’ve done this" size="sm" isLoading={pending} onClick={() => save(() => tickStep("install"))} />
            </div>
          </Collapse>
        )}
      </Collapse>
    </section>
  );
}

type LineProps = { label: string; done: boolean; icon: LucideIcon; href?: string; open?: boolean; onClick?: () => void };

function Line({ label, done, icon, href, open, onClick }: LineProps) {
  const Icon = done ? Check : icon;
  const look = "flex min-h-11 w-full items-center gap-3 rounded-lg px-1 text-left text-sm font-medium hover:bg-accent";
  const inside = (
    <>
      <Icon aria-hidden className={cn("h-4 w-4 shrink-0", done ? "text-success" : "text-muted-foreground")} />
      <span className={cn(done && "text-muted-foreground")}>
        {label}
        {done && <span className="sr-only">, done</span>}
      </span>
    </>
  );
  return (
    <li>
      {href ? (
        <NextLink href={href} className={look}>
          {inside}
        </NextLink>
      ) : (
        <button type="button" aria-expanded={open} onClick={onClick} className={look}>
          {inside}
        </button>
      )}
    </li>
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
