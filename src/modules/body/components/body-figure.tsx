import { MUSCLES, type Muscle, type Part } from "@/lib/vitals/types";
import { cn } from "@/lib/utils";

type Shapes = Partial<Record<Muscle, string[]>> & { rest: string[] };

/** The right half of a body; the left is the same, mirrored. `rest` is knees, hands and feet. */
const HALF: Record<"front" | "back", Shapes> = {
  front: {
    shoulders: [
      "M81 45.5Q96 43.5 101 56Q103 65 98 70.5Q92.5 64 90.5 56Q88 49 81 45.5Z",
    ],
    chest: [
      "M61.2 50Q70 46 79.5 47.5Q87.5 50.5 88.5 59Q88 70 78 73.5Q67 76 61.2 70.5Z",
    ],
    biceps: [
      "M91.8 68Q100 71 102.6 79Q105.5 91 102.6 100Q97 103 94 98Q90 84 91.8 68Z",
    ],
    forearms: [
      "M95 103Q101 105.5 104 103.5Q109.5 117 109.6 134Q106.5 138.5 103 135.5Q96 121 95 103Z",
    ],
    abs: [
      "M61.2 77Q66 78 70 77.2Q71.4 81 71.2 86L61.2 86.6Z",
      "M61.2 89L71.2 88.4Q71.4 93 71 98L61.2 98.4Z",
      "M61.2 100.8L70.8 100.4Q70.6 109 67.6 116Q64.5 121 61.2 122Z",
    ],
    obliques: [
      "M73 77Q81 76 85.6 72.4Q85.6 84 83.4 93Q83 101 85 108Q78 115 71 118Q74 106 73.6 96Z",
    ],
    quads: [
      "M86 110.5Q92.5 128 89.8 151Q88 167 83.5 175Q78 175.5 76 166Q73 146 74.4 122Q80 117.5 86 110.5Z",
    ],
    adductors: [
      "M62.3 125.5Q68 123.5 72 122.5Q71.4 146 74 168Q72 175.5 68.6 174Q63 154 62.3 125.5Z",
    ],
    calves: [
      "M70.8 189Q77 186 83.6 189Q88.6 201 85.4 217Q83.5 229 81 238Q77.5 240 75 237.5Q73 226 71 213Q68.6 200 70.8 189Z",
    ],
    traps: [
      "M61 33.5Q64.5 33 67 31Q67 38 71 41.5L78 44.5Q69 45 61 47.5Z",
    ],
    rest: [
      "M74 178Q79 176 84 178.5Q85.5 183 83.6 186.5Q77 184 71.2 186.4Q70.5 181 74 178Z",
      "M75 241Q79 243 81.6 241Q84 246 88 250.5Q88 254 83 254L75.6 253Q73.6 247 75 241Z",
      "M104 138.5Q107.5 140.5 110 137.8Q113.5 143 113 150Q110 156.5 106.6 152.5Q103.6 146 104 138.5Z",
    ],
  },
  back: {
    shoulders: [
      "M82 46.5Q96 44 101 56Q103 65 98 70.5Q94 63 88 58Q83 53 82 46.5Z",
    ],
    traps: [
      "M61.2 34Q65 33.5 67.5 31Q68 38.5 72 41.5L79.6 45.6Q80 51 74 57Q66 66 61.2 80Z",
    ],
    lats: [
      "M81.4 54Q88.5 58.5 90.6 65Q89 80 83 92Q78 101 72.6 106Q66.5 96 63.4 83Q69 65 81.4 54Z",
    ],
    lower_back: [
      "M61.2 87Q65 99 70.6 108Q66 111 61.2 112.4Z",
    ],
    triceps: [
      "M91.8 68Q100 71 102.6 79Q105.5 91 102.6 100Q97 103 94 98Q90 84 91.8 68Z",
    ],
    forearms: [
      "M95 103Q101 105.5 104 103.5Q109.5 117 109.6 134Q106.5 138.5 103 135.5Q96 121 95 103Z",
    ],
    glutes: [
      "M61.2 117Q70 112.5 83 104.5Q90 114 89.6 127Q88 137 78 139.5Q66 141 61.2 135Z",
    ],
    hamstrings: [
      "M63 142.5Q76 145 89.6 135.5Q91 152 86.6 168Q84.6 175 80 176Q72.5 176 69.4 170Q63.6 156 63 142.5Z",
    ],
    calves: [
      "M69.6 187Q77 189.5 85 186.5Q90 199 86 213Q82 219 77.6 218Q71 217 69 207Q67.6 196 69.6 187Z",
    ],
    rest: [
      "M69.8 178Q77 180.5 84.4 178.5Q85.6 181 84.8 184Q77 186.5 70 184.4Z",
      "M71.6 219.5Q77 222 83.6 219.5Q82.6 230 81 240Q78 242 75.4 240Q73.6 229 71.6 219.5Z",
      "M75.4 242.6Q78 244 81 242.6Q84.6 247 85.6 251Q82 254.5 76 253.6Q73.4 248 75.4 242.6Z",
      "M104 138.5Q107.5 140.5 110 137.8Q113.5 143 113 150Q110 156.5 106.6 152.5Q103.6 146 104 138.5Z",
    ],
  },
};

const NAMES: Record<Part, string> = { chest: "Chest", shoulders: "Shoulders", arms: "Arms", core: "Core", back: "Back", legs: "Legs" };
export const partName = (part: Part) => NAMES[part];
const colourOf = (part: Part) => `hsl(var(--part-${part}))`;

const PART_OF: Record<Muscle, Part> = {
  chest: "chest",
  shoulders: "shoulders",
  biceps: "arms",
  triceps: "arms",
  forearms: "arms",
  abs: "core",
  obliques: "core",
  traps: "back",
  lats: "back",
  lower_back: "back",
  glutes: "legs",
  quads: "legs",
  hamstrings: "legs",
  adductors: "legs",
  calves: "legs",
};
const OTHER_NAMES: Partial<Record<Muscle, string>> = { traps: "upper back", adductors: "inner thighs", obliques: "side abs" };
/** In lower case, for the middle of a sentence. */
export const muscleName = (muscle: Muscle) => OTHER_NAMES[muscle] ?? muscle.replace("_", " ");

/** The parts some sets train, each once, in the order they were done. */
export const partsOf = (sets: { part: Part | null }[]): Part[] => [...new Set(sets.flatMap((s) => s.part ?? []))];

/** A body from the front and from behind. A drawing only: what it shows is always written beside it. */
function Figure({ colours, className }: { colours: Partial<Record<Muscle, string>>; className?: string }) {
  return (
    <span aria-hidden className={cn("flex shrink-0 gap-2", className)}>
      {(["front", "back"] as const).map((side) => (
        <svg key={side} viewBox="6 0 108 258" className="block h-full w-auto fill-foreground/[0.12] dark:fill-foreground/[0.18]">
          <ellipse cx="60" cy="16.5" rx="10.5" ry="13.5" />
          {[undefined, "matrix(-1 0 0 1 120 0)"].map((mirror) => (
            <g key={mirror ?? "right"} transform={mirror}>
              {Object.entries(HALF[side]).map(([muscle, paths]) => {
                const fill = colours[muscle as Muscle];
                return paths.map((d) => <path key={d} d={d} style={fill ? { fill } : undefined} />);
              })}
            </g>
          ))}
        </svg>
      ))}
    </span>
  );
}

const painted = (colour: (muscle: Muscle) => string | null) =>
  Object.fromEntries(MUSCLES.flatMap((m) => (colour(m) ? [[m, colour(m)]] : []))) as Partial<Record<Muscle, string>>;

/** Some parts of the body, each in its own colour. */
export function BodyFigure({ parts, className }: { parts: readonly Part[]; className?: string }) {
  return <Figure className={className} colours={painted((m) => (parts.includes(PART_OF[m]) ? colourOf(PART_OF[m]) : null))} />;
}

const MAIN = "hsl(var(--muscle-main))";
const ALSO = "hsl(var(--muscle-also))";

/** What a session worked: strong for the muscles it was for, pale for those that helped. */
export function MuscleFigure({ main, also, className }: { main: readonly Muscle[]; also: readonly Muscle[]; className?: string }) {
  return <Figure className={className} colours={painted((m) => (main.includes(m) ? MAIN : also.includes(m) ? ALSO : null))} />;
}

const DOT = "inline-block h-2.5 w-2.5 shrink-0 rounded-full";

export function MuscleDot({ helped = false }: { helped?: boolean }) {
  return <span aria-hidden className={DOT} style={{ background: helped ? ALSO : MAIN }} />;
}

/** A part's colour beside a word. Hollow for one that wasn't trained, or isn't known. */
export function PartDot({ part }: { part: Part | null }) {
  return (
    <span
      aria-hidden
      className={cn(DOT, !part && "border-2 border-foreground/20")}
      style={part ? { background: colourOf(part) } : undefined}
    />
  );
}
