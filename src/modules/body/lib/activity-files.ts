import { parseCsv } from "@/lib/csv";
import { MAX_UPLOAD_BYTES } from "@/lib/upload-limits";
import type { AppleDay, AppleNight } from "./apple/collect";
import { readHealthExport, type ExportedWorkout } from "./apple/export-xml";
import { NotAZip, readZip, type ZipEntry } from "./zip";

/** One activity to send: a file, or only its figures when there never was one. */
export type Outing = {
  label: string;
  /** What the export calls it and which sport it says it is. */
  name?: string;
  type?: string;
  /** What the file itself may not say. Apple keeps these apart from the route. */
  avg_hr?: number;
  max_hr?: number;
  calories?: number;
  /** Seconds since 1970, when that's known before the file is opened. */
  start?: number;
} & ({ open: () => Promise<Blob> } | { open: null; start: number; seconds: number; metres: number });

export type Health = { days: AppleDay[]; nights: AppleNight[] };
export type Picked = {
  outings: Outing[];
  /** From an Apple Health export. */
  health: Health | null;
  /** Files that aren't recordings, so nobody wonders where they went. */
  ignored: string[];
  problems: string[];
};

const RECORDING = /\.(fit|gpx|tcx)(\.gz)?$/i;
/** Two that start this close together are the same outing. The server agrees. */
const SAME_START = 120;

/** Finds the activities in what someone chose: single files, or a whole export. */
export async function pick(files: File[], onRead?: (share: number) => void): Promise<Picked> {
  const found: Picked = { outings: [], health: null, ignored: [], problems: [] };
  const takeHealth = async (xml: ReadableStream<Uint8Array>, size: number, routes: ZipEntry[], name: string) => {
    const { days, nights, workouts } = await readHealthExport(xml, (bytes) => onRead?.(Math.min(1, bytes / size)));
    if (days.length + nights.length + workouts.length === 0) return void found.problems.push(`${name} has nothing in it that Body uses.`);
    found.health = { days: [...(found.health?.days ?? []), ...days], nights: [...(found.health?.nights ?? []), ...nights] };
    found.outings.push(...workouts.map((w) => fromHealth(w, routes)));
  };
  for (const file of files) {
    if (RECORDING.test(file.name)) {
      if (file.size > MAX_UPLOAD_BYTES) found.problems.push(`${file.name} is too big to be a single activity.`);
      else found.outings.push({ label: file.name, open: async () => file });
    } else if (/\.zip$/i.test(file.name)) {
      try {
        const entries = await readZip(file);
        const health = healthFile(entries);
        const inside = health ? [] : await fromZip(entries);
        if (health) await takeHealth(await health.stream(), health.size, entries, file.name);
        else if (inside.length) found.outings.push(...inside);
        else found.problems.push(`${file.name} has no activities in it.`);
      } catch (err) {
        if (!(err instanceof NotAZip)) throw err;
        found.problems.push(`${file.name}: ${err.message}`);
      }
    } else if (/\.xml$/i.test(file.name) && (await file.slice(0, 200_000).text()).includes("<HealthData")) {
      await takeHealth(file.stream(), file.size, [], file.name);
    } else found.ignored.push(file.name);
  }
  return found;
}

/** The measurements in an Apple Health export. Its name follows the phone's language; the folder's doesn't. */
function healthFile(entries: ZipEntry[]): ZipEntry | undefined {
  return entries
    .filter((e) => /\.xml$/i.test(e.name) && !/_cda\.xml$/i.test(e.name) && /(^|\/)(apple_health_export\/[^/]+|export)\.xml$/i.test(e.name))
    .sort((a, b) => b.size - a.size)[0];
}

function fromHealth({ route, start, seconds, metres, ...about }: ExportedWorkout, entries: ZipEntry[]): Outing {
  const file = route && entries.find((e) => e.name.endsWith(route) && e.size <= MAX_UPLOAD_BYTES);
  const say = { label: about.type?.replaceAll("_", " ") ?? "A workout", ...about, start };
  return file ? { ...say, open: file.open } : { ...say, open: null, seconds, metres: metres ?? 0 };
}

async function fromZip(entries: ZipEntry[]): Promise<Outing[]> {
  const list = entries.find((e) => /(^|\/)activities\.csv$/i.test(e.name));
  const rows = list ? stravaRows(await (await list.open()).text()) : [];
  const said = new Map(rows.filter((r) => r.file).map((r) => [baseName(r.file!), r]));
  const recordings = entries
    .filter((e) => RECORDING.test(e.name) && !/(^|\/)(__MACOSX|routes)\//.test(e.name) && e.size <= MAX_UPLOAD_BYTES)
    .map((e): Outing => {
      const row = said.get(baseName(e.name));
      return { label: row?.name || baseName(e.name), name: row?.name, type: row?.type, start: row?.start, open: e.open };
    });
  const typed = rows.flatMap((r): Outing[] =>
    !r.file && r.start && r.seconds
      ? [{ label: r.name || "An activity without a file", name: r.name, type: r.type, start: r.start, seconds: r.seconds, metres: r.metres ?? 0, open: null }]
      : [],
  );
  return [...recordings, ...typed];
}

const baseName = (path: string) => path.split("/").at(-1)!;

/** Leaves out what is held already, by when each began. */
export function onlyNew(outings: Outing[], held: number[]): Outing[] {
  const starts = [...held].sort((a, b) => a - b);
  const near = (at: number) => {
    let [low, high] = [0, starts.length];
    while (low < high) {
      const mid = (low + high) >> 1;
      if (starts[mid]! < at - SAME_START) low = mid + 1;
      else high = mid;
    }
    return low < starts.length && starts[low]! <= at + SAME_START;
  };
  return outings.filter((o) => o.start === undefined || !near(o.start));
}

// ── Strava's list of activities ─────────────────────────────────────────────

type Row = { name?: string; type?: string; file?: string; start?: number; seconds?: number; metres?: number };

/**
 * The list in a Strava export. Its headings follow the account's language, so a
 * name, a sport and a file are found by where they are and what they look like.
 */
export function stravaRows(csv: string): Row[] {
  const [heads = [], ...rows] = parseCsv(csv);
  const fileAt = rows.map((r) => r.findIndex((cell) => /^activities\/.+\.(fit|gpx|tcx)(\.gz)?$/i.test(cell))).find((i) => i >= 0) ?? -1;
  // Some headings come twice: first rounded for reading, then exact in metres.
  const [seconds, metres] = [heads.lastIndexOf("Elapsed Time"), heads.lastIndexOf("Distance")];
  return rows
    .filter((r) => r.length > 3)
    .map((r) => ({
      start: stravaTime(r[1]),
      name: r[2]?.trim() || undefined,
      type: r[3]?.trim() || undefined,
      file: (fileAt >= 0 && r[fileAt]) || undefined,
      seconds: Number(r[seconds]) || undefined,
      metres: Number(r[metres]) || undefined,
    }));
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Nov 2, 2026, 10:00:00 PM" or "2 Nov 2026, 22:00:00", which Strava gives in UTC. */
export function stravaTime(text = ""): number | undefined {
  const m = /^(?:([A-Z][a-z]{2}) (\d{1,2})|(\d{1,2}) ([A-Z][a-z]{2})),? (\d{4}),? (\d{1,2}):(\d\d):(\d\d)(?:\s([AP])M)?$/.exec(text.trim());
  const month = MONTHS.indexOf(m?.[1] ?? m?.[4] ?? "");
  if (!m || month < 0) return undefined;
  const hour = m[9] ? (Number(m[6]) % 12) + (m[9] === "P" ? 12 : 0) : Number(m[6]);
  return Date.UTC(Number(m[5]), month, Number(m[2] ?? m[3]), hour, Number(m[7]), Number(m[8])) / 1000;
}
