import Image from "next/image";
import { cn } from "@/lib/utils";
import type { LessonId } from "@/modules/start/lessons";
import { SHOTS, type Mark, type Picture } from "@/modules/start/shots";
import "./shot.css";

type Props = {
  lesson: LessonId;
  n?: number;
  /** For a card: closer to what the picture is about, and ringed without numbers. */
  small?: boolean;
  className?: string;
};

const holds = (a: Mark, b: Mark) => a !== b && b.x >= a.x && b.y >= a.y && b.x + b.w <= a.x + a.w && b.y + b.h <= a.y + a.h;

/**
 * Beside what it marks or at its empty end, since the words are what matter. A
 * row of small ones is numbered on top, and one around another in its middle.
 */
function pinAt(mark: Mark, all: Mark[]) {
  if (mark.w <= 30) return all.length > 3 ? "top" : "beside";
  if (all.some((other) => holds(mark, other))) return "middle";
  return mark.h < 25 ? "end" : "corner";
}

/** One ring for them all, where the picture is too small to tell them apart. */
function around(marks: Mark[]): Mark {
  const [x, y] = [Math.min(...marks.map((m) => m.x)), Math.min(...marks.map((m) => m.y))];
  return { n: 1, x, y, w: Math.max(...marks.map((m) => m.x + m.w)) - x, h: Math.max(...marks.map((m) => m.y + m.h)) - y };
}

/** How much of a computer's screen a small picture shows, in the screen's own pixels. */
const SMALL_ACROSS = 290;

/** Where to look, and how closely: as a style for the whole picture, which sticks out of its frame. */
function closer({ across, marks }: Picture): React.CSSProperties | undefined {
  const part = SMALL_ACROSS / across;
  if (part > 0.75) return undefined;
  const [{ x, y, w, h }] = marks;
  const from = (at: number, size: number) => {
    // Something wider than what's shown starts at its own beginning.
    const middle = size / 100 > part ? at / 100 + part / 2 - 0.03 : (at + size / 2) / 100;
    return Math.max(0, Math.min(1 - part, middle - part / 2));
  };
  return { width: `${100 / part}%`, translate: `${-100 * from(x, w)}% ${-100 * from(y, h)}%` };
}

/**
 * A picture of the real screen with what to press ringed and numbered. The
 * phone's shows on a phone and the computer's on a computer, light or dark.
 * Only the one that shows is fetched. The words beside it say what it is.
 */
export function Shot({ lesson, n = 0, small = false, className }: Props) {
  const shot = SHOTS[lesson][n];
  if (!shot) return null;
  return (
    <span aria-hidden className={cn("shot", className)}>
      {(["phone", "wide"] as const).map((device) => {
        const { light, dark, marks } = shot[device];
        return (
          <span key={device} className={device === "phone" ? "lg:hidden" : "max-lg:hidden"} style={small ? closer(shot[device]) : undefined}>
            <Image src={light} alt="" unoptimized className="dark:hidden" />
            <Image src={dark} alt="" unoptimized className="hidden dark:block" />
            {(small ? [around(marks)] : marks).map((mark) => (
              <span
                key={mark.n}
                className="shot-ring"
                data-pin={pinAt(mark, marks)}
                style={{ left: `${mark.x}%`, top: `${mark.y}%`, width: `${mark.w}%`, height: `${mark.h}%` }}
              >
                {!small && <b>{mark.n}</b>}
              </span>
            ))}
          </span>
        );
      })}
    </span>
  );
}
