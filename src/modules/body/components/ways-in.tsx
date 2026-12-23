"use client";

import { useState } from "react";
import { ChevronRight, Dumbbell, HeartPulse, Upload, Watch, type LucideIcon } from "lucide-react";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import NextLink from "next/link";
import { GarminConnect } from "./garmin-connect";

type Way = { icon: LucideIcon; title: string; text: string; href?: string };
const WAYS: Way[] = [
  { icon: Watch, title: "A Garmin watch", text: "Everything arrives by itself, sleep included." },
  { icon: HeartPulse, title: "An iPhone or Apple Watch", text: "Bring in what Apple Health has.", href: "/body/apple-health" },
  { icon: Upload, title: "Strava or another app", text: "Upload its files, years of them at once.", href: "/body/activities/upload" },
  { icon: Dumbbell, title: "None of these", text: "Type in a gym session by hand.", href: "/body/gym/new" },
];

const ROW = "flex min-h-16 w-full items-center gap-4 px-4 py-3 text-left -outline-offset-2 hover:bg-accent";

/** Body's first question. Garmin's sign-in only opens for people who have one. */
export function WaysIn() {
  const [garmin, setGarmin] = useState(false);
  if (garmin) {
    return (
      <div className="motion-safe:animate-appear">
        <GarminConnect awaitingCode={false} again={false} onBack={() => setGarmin(false)} />
      </div>
    );
  }
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <Heading level={2} className="text-balance">What do you record workouts with?</Heading>
        <Text color="secondary" className="text-pretty">Strength and Stamina are worked out from what you do. Pick one to begin; you can add others later.</Text>
      </div>
      <Card padding={0}>
        <ul className="divide-y divide-border">
          {WAYS.map((w) => (
            <li key={w.title}>
              {w.href ? (
                <NextLink href={w.href} className={ROW}>
                  <Row way={w} />
                </NextLink>
              ) : (
                <button type="button" className={ROW} onClick={() => setGarmin(true)}>
                  <Row way={w} />
                </button>
              )}
            </li>
          ))}
        </ul>
      </Card>
    </section>
  );
}

function Row({ way: { icon: Icon, title, text } }: { way: Way }) {
  return (
    <>
      <Icon aria-hidden className="h-5 w-5 shrink-0 text-muted-foreground" />
      <span className="flex min-w-0 flex-1 flex-col">
        <Text weight="semibold">{title}</Text>
        <Text type="supporting" color="secondary">
          {text}
        </Text>
      </span>
      <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground" />
    </>
  );
}
