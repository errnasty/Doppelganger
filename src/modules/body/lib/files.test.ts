import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { parseCsv } from "@/lib/csv";
import { onlyNew, pick, stravaRows, stravaTime } from "./activity-files";
import { NotAZip, readZip } from "./zip";

const HEAD =
  "Activity ID,Activity Date,Activity Name,Activity Type,Activity Description,Elapsed Time,Distance,Max Heart Rate,Filename,Elapsed Time,Moving Time,Distance";
const CSV = [
  HEAD,
  '1,"Nov 2, 2026, 10:00:00 PM",Morning Run,Run,,1800,6.00,,activities/11.fit.gz,1800,1790,6002.5',
  '2,"Nov 3, 2026, 9:05:00 AM","Gym, legs",Weight Training,"Said ""never again""\nand meant it",3600,0,,,3600,3600,0',
  '3,"Nov 4, 2026, 12:00:00 AM",Lunch Ride,Ride,,5400,30.1,,activities/12.gpx,5400,5300,30100',
].join("\n");
const START = Date.UTC(2026, 10, 2, 22) / 1000;

async function zipped(files: Record<string, string>, compression: "DEFLATE" | "STORE" = "DEFLATE") {
  const zip = new JSZip();
  for (const [name, content] of Object.entries(files)) zip.file(name, content);
  return new File([await zip.generateAsync({ type: "arraybuffer", compression })], "export.zip");
}
const EXPORT = { "activities.csv": CSV, "activities/11.fit.gz": "FIT".repeat(500), "activities/12.gpx": "<gpx/>", "media/a.jpg": "photo", "routes/5.gpx": "<gpx/>" };

describe("a zip", () => {
  it.each(["DEFLATE", "STORE"] as const)("gives back each file as it went in (%s)", async (how) => {
    const entries = await readZip(await zipped(EXPORT, how));
    expect(entries.map((e) => e.name).filter((n) => n.includes("."))).toEqual(Object.keys(EXPORT));
    expect(await (await entries.find((e) => e.name.endsWith("fit.gz"))!.open()).text()).toBe("FIT".repeat(500));
  });

  it("that is cut short, empty or something else is refused", async () => {
    const whole = await zipped(EXPORT);
    for (const bad of [new Blob([]), new Blob(["not a zip at all, but long enough"]), whole.slice(0, whole.size - 40)]) {
      await expect(readZip(bad)).rejects.toThrow(NotAZip);
    }
  });
});

describe("a Strava export", () => {
  it("names each activity, and adds what was typed in by hand", async () => {
    const { outings, problems } = await pick([await zipped(EXPORT)]);
    expect(problems).toEqual([]);
    expect(outings.map(({ label, type, start }) => ({ label, type, start }))).toEqual([
      { label: "Morning Run", type: "Run", start: START },
      { label: "Lunch Ride", type: "Ride", start: START + 26 * 3600 },
      { label: "Gym, legs", type: "Weight Training", start: START + 11 * 3600 + 300 },
    ]);
    expect(outings[2]).toMatchObject({ open: null, seconds: 3600, metres: 0 });
  });

  it("in another language still says which file is which", () => {
    const [run] = stravaRows(
      'Aktivitäts-ID,Datum,Name,Typ,Beschreibung,Zeit,Distanz,HF,Dateiname\n1,"02.11.2026, 22:00:00",Morgenlauf,Lauf,,1800,"6,00",,activities/11.fit.gz',
    );
    expect(run).toEqual({ name: "Morgenlauf", type: "Lauf", file: "activities/11.fit.gz", start: undefined, seconds: undefined, metres: undefined });
  });

  it("reads both ways Strava writes a date, in UTC", () => {
    expect(stravaTime("Nov 2, 2026, 10:00:00 PM")).toBe(START);
    expect(stravaTime("Nov 2, 2026, 10:00:00\u202fPM")).toBe(START);
    expect(stravaTime("2 Nov 2026, 22:00:00")).toBe(START);
    expect(stravaTime("Nov 3, 2026, 12:30:00 AM")).toBe(START + 9000);
    expect(stravaTime("02.11.2026, 22:00:00")).toBeUndefined();
  });

  it("keeps commas, quotes and line breaks inside a cell", () => {
    expect(parseCsv('\uFEFFa,"b, ""c""\nd",\r\ne,,f\n')).toEqual([["a", 'b, "c"\nd', ""], ["e", "", "f"]]);
  });
});

describe("choosing files", () => {
  it("takes recordings and says what it left out", async () => {
    const files = ["run.FIT", "ride.gpx", "old.tcx.gz", "photo.jpg"].map((n) => new File(["x"], n));
    const { outings, ignored } = await pick(files);
    expect(outings.map((o) => o.label)).toEqual(["run.FIT", "ride.gpx", "old.tcx.gz"]);
    expect(ignored).toEqual(["photo.jpg"]);
  });

  it("explains a zip it can't use", async () => {
    const { outings, problems } = await pick([await zipped({ "notes.txt": "hi" }), new File(["junk"], "bad.zip")]);
    expect(outings).toEqual([]);
    expect(problems).toEqual(["export.zip has no activities in it.", "bad.zip: This .zip can't be opened. Download it again and try once more."]);
  });

  it("leaves out what is held already, give or take two minutes", async () => {
    const { outings } = await pick([await zipped(EXPORT), new File(["x"], "run.fit")]);
    const left = onlyNew(outings, [START + 90, START - 86_400, START + 11 * 3600 + 600]);
    expect(left.map((o) => o.label)).toEqual(["Lunch Ride", "Gym, legs", "run.fit"]);
  });
});
