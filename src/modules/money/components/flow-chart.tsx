"use client";

import { useState } from "react";
import NextLink from "next/link";
import { cn } from "@/lib/utils";
import { bandPath, type FlowLayout, type Placed } from "@/modules/money/lib/flow";

/** What a node says and where it leads. The colour is a CSS value. */
export type FlowLabel = { name: string; amount: string; colour: string; href?: string };

/** Where the middle bar is, across. What went out has more to say than what came in. */
const MIDDLE = 38;
const BAR = 0.5;

/**
 * Money in, through the middle, to what it became. The labels are two plain lists
 * of links, so it reads as text too; pointing at one, or moving to it by
 * keyboard, picks out its band.
 */
export function FlowChart({ layout, labels }: { layout: FlowLayout; labels: Record<string, FlowLabel> }) {
  const [active, setActive] = useState<string | null>(null);
  const { height, middle } = layout;
  const side = (nodes: Placed[], name: string, isIn: boolean) => (
    <ul aria-label={name}>
      {nodes.map((n) => {
        const { name: text, amount, colour, href } = labels[n.key];
        const inside = isIn ? (
          <>
            <span className="truncate font-medium">{text}</span>
            <span className="tabular-nums">{amount}</span>
          </>
        ) : (
          <>
            <span className="truncate font-medium">{text}</span>
            <span className="shrink-0 tabular-nums">{amount}</span>
          </>
        );
        const look = cn(
          "absolute flex text-sm leading-tight transition-opacity",
          isIn ? "left-0 flex-col justify-center pl-4" : "right-0 items-center justify-end gap-2 pl-4 pr-4",
          active !== null && active !== n.key && "opacity-50",
        );
        const place = { top: `${n.slot}rem`, height: `${n.slotHeight}rem`, maxWidth: isIn ? `${MIDDLE}%` : `calc(${100 - MIDDLE}% - ${BAR}rem)` };
        const point = { onPointerEnter: () => setActive(n.key), onPointerLeave: () => setActive(null) };
        return (
          <li key={n.key}>
            <span
              aria-hidden
              className="absolute rounded-sm"
              style={{ top: `${n.top}rem`, height: `${n.height}rem`, width: `${BAR}rem`, background: colour, [isIn ? "left" : "right"]: 0 }}
            />
            {href ? (
              <NextLink
                href={href}
                className={cn(look, "underline-offset-4 hover:underline")}
                style={place}
                onFocus={() => setActive(n.key)}
                onBlur={() => setActive(null)}
                {...point}
              >
                {inside}
              </NextLink>
            ) : (
              <span className={look} style={place} {...point}>
                {inside}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
  return (
    <div className="relative [font-family:var(--app-font-ui)]" style={{ height: `${height}rem` }}>
      <svg
        aria-hidden
        viewBox={`0 0 100 ${height}`}
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full origin-left motion-safe:animate-grow-x"
      >
        {[...layout.ins, ...layout.outs].map((n, i) => (
          <path
            key={n.key}
            d={
              i < layout.ins.length
                ? bandPath(0, n.top, n.height, MIDDLE, n.meets, n.band)
                : bandPath(MIDDLE, n.meets, n.band, 100, n.top, n.height)
            }
            className="transition-[fill-opacity]"
            style={{ fill: labels[n.key].colour, fillOpacity: active === n.key ? 0.4 : active ? 0.08 : 0.18 }}
            onPointerEnter={() => setActive(n.key)}
            onPointerLeave={() => setActive(null)}
          />
        ))}
      </svg>
      <span
        aria-hidden
        className="absolute rounded-sm"
        style={{ left: `calc(${MIDDLE}% - ${BAR / 2}rem)`, width: `${BAR}rem`, top: `${middle.top}rem`, height: `${middle.height}rem`, background: "var(--color-data-categorical-green)" }}
      />
      {side(layout.ins, "Money in", true)}
      {side(layout.outs, "Where it went", false)}
    </div>
  );
}
