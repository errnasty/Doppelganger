import { cn } from "@/lib/utils";
import { STATS, hasOutline, type StatRow } from "./stats";
import { SymbolArt } from "@/components/symbols/symbol-art";
import { CX, CY, HEIGHT, MIDDLE, RADIUS, SHADE, VIEW, WIDTH, angle, at, colourOf, corners, round } from "./radar-geometry";
import { Pour } from "./pour";
import { RadarShape } from "./radar-shape";
import "./radar.css";

/** The axes run a little past 100, to an arrow. */
const TIP = 113;
const SCALE = [20, 40, 60, 80, 100];

/** An axis from the middle out, ending in an arrowhead. */
function axis(i: number) {
  const [x, y] = at(i, TIP);
  const barb = (turn: number) =>
    `M${round(x - 8 * Math.cos(angle(i) + turn))} ${round(y - 8 * Math.sin(angle(i) + turn))}L${x} ${y}`;
  return { line: `M${CX} ${CY}L${x} ${y}`, head: barb(0.55) + barb(-0.55) };
}

const said = (rows: StatRow[], pick: "value" | "before") =>
  rows
    .filter((r) => r[pick] !== null)
    .map((r) => `${STATS.find((s) => s.id === r.id)!.label} ${r[pick]}`)
    .join(", ");

/**
 * The double: three stats on one scale, and a dashed outline of an earlier day.
 * Each stat colours its part of the shape. One without a number has no dot and
 * leaves the shape at the middle. The
 * outline only joins what was known then, so it never claims a zero.
 */
export function Radar({ rows, then }: { rows: StatRow[]; then: string }) {
  const was = rows.flatMap((r, i) => (r.before === null ? [] : [at(i, r.before)]));
  const label = [
    "Your double, on a scale of 0 to 100.",
    said(rows, "value") ? `Now: ${said(rows, "value")}.` : "No numbers yet.",
    ...(was.length ? [`On ${then}: ${said(rows, "before")}.`] : []),
  ].join(" ");
  return (
    <figure className="m-0 flex flex-col items-center gap-3">
      {/* Drawings on top of each other. The shape has its own so that the
          browser can keep it growing smoothly while the app is still starting. */}
      <div role="img" aria-label={label} className="radar grid w-full max-w-[27rem] [&>*]:[grid-area:1/1]">
        <svg viewBox={VIEW} className="h-auto w-full">
          {SCALE.map((v, i) => (
            <circle
              key={v}
              className="opening-ring"
              style={{ animationDelay: `${i * 45}ms` }}
              cx={CX}
              cy={CY}
              r={(RADIUS * v) / 100}
              fill="none"
              stroke="var(--color-border)"
            />
          ))}
          {rows.map((r, i) => {
            const { line, head } = axis(i);
            const [, y] = at(i, TIP);
            const place = [
              { x: CX, y: y - 9, textAnchor: "middle" as const },
              { x: WIDTH, y: y + 23, textAnchor: "end" as const },
              { x: 0, y: y + 23, textAnchor: "start" as const },
            ][i];
            return (
              <g key={r.id} fill="none" stroke="hsl(var(--muted-foreground) / 0.75)" strokeWidth={1.5} strokeLinecap="round">
                <path className="opening-axis" d={line} pathLength={1} />
                <path className="opening-fade" style={{ animationDelay: "420ms" }} d={head} />
                <text
                  {...place}
                  className="radar-name opening-fade"
                  style={{ animationDelay: "420ms" }}
                  fill="var(--color-text-primary)"
                  stroke="none"
                  fontWeight={600}
                >
                  {STATS.find((s) => s.id === r.id)!.label}
                </text>
              </g>
            );
          })}
        </svg>
        <Pour />
        {rows.every((r) => r.value !== null) && (
          <SymbolArt
            art={{ kind: "radar", corners: corners(rows), middle: MIDDLE }}
            once="double"
            className="radar-symbols h-full min-h-0"
            style={{ transformOrigin: `50% ${(CY / HEIGHT) * 100}%` }}
          />
        )}
        <svg viewBox={VIEW} className="radar-shape opening-shape h-auto w-full" style={{ transformOrigin: `50% ${(CY / HEIGHT) * 100}%` }}>
          <RadarShape rows={rows} />
        </svg>
        <svg
          viewBox={VIEW}
          className="opening-fade h-auto w-full"
          style={{ animationDelay: "300ms" }}
          fill="var(--color-text-primary)"
        >
          {/* Over the symbols, which would hide it. */}
          <g className="opening-fade" style={{ animationDelay: "560ms" }} stroke="hsl(var(--muted-foreground))" strokeWidth={1.75}>
            {was.length > 1 && (
              <polygon points={was.map((p) => p.join(",")).join(" ")} fill="none" strokeDasharray="5 5" strokeLinejoin="round" />
            )}
            {was.length < 3 && was.map(([x, y]) => <circle key={`${x},${y}`} cx={x} cy={y} r={4} fill="var(--color-background-body)" />)}
          </g>
          {SCALE.map((v) => (
            <g key={v}>
              <path d={`M${CX - 3} ${at(0, v)[1]}h6`} stroke="hsl(var(--muted-foreground) / 0.75)" strokeWidth={1.5} />
              <text
                className={cn("radar-scale", (v === 40 || v === 80) && "radar-between")}
                x={CX + 9}
                y={at(0, v)[1]}
                dominantBaseline="central"
                stroke="var(--color-background-body)"
                strokeWidth={3}
                strokeLinejoin="round"
                paintOrder="stroke"
              >
                {v}
              </text>
            </g>
          ))}
        </svg>
      </div>
      {/* On a phone the numbers beside the chart explain the outline (stats.tsx). */}
      {hasOutline(rows) && (
        <figcaption aria-hidden className="hidden flex-wrap items-center justify-center gap-x-5 gap-y-1 text-sm text-muted-foreground lg:flex">
          <span className="flex items-center gap-2">
            <svg width="20" height="12">
              {rows.map((r, i) => (
                <rect key={r.id} x={1 + i * 6} y="1" width="6" height="10" fill={colourOf(r.id)} fillOpacity={SHADE} />
              ))}
              <rect x="1" y="1" width="18" height="10" rx="1.5" fill="none" stroke="var(--color-accent)" strokeWidth={2} />
            </svg>
            Now
          </span>
          <span className="flex items-center gap-2">
            <svg width="24" height="4">
              <line x1="1" x2="23" y1="2" y2="2" stroke="hsl(var(--muted-foreground))" strokeWidth={1.75} strokeDasharray="5 5" />
            </svg>
            {then}
          </span>
        </figcaption>
      )}
    </figure>
  );
}
