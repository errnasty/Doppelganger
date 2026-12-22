import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { readZip } from "../zip";
import { appleSport, moment } from "./collect";
import { readHealthExport } from "./export-xml";
import { fromPhone } from "./from-phone";

const Q = "HKQuantityTypeIdentifier";
const record = (type: string, start: string, value: string | number, more = "") =>
  ` <Record type="${type}" sourceName="Sam&apos;s Watch" ${more} creationDate="${start}" startDate="${start}" endDate="${start}" value="${value}"/>`;
const slept = (stage: string, from: string, to: string, source = "Watch") =>
  ` <Record type="HKCategoryTypeIdentifierSleepAnalysis" sourceName="${source}" startDate="${from} +0800" endDate="${to} +0800" value="HKCategoryValueSleepAnalysis${stage}"/>`;

const EXPORT = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE HealthData [
<!ELEMENT HealthData (ExportDate,Me,(Record|Workout)*)>
<!ATTLIST Record type CDATA #REQUIRED>
]>
<HealthData locale="en_SG">
 <ExportDate value="2026-03-05 09:00:00 +0800"/>
${record(`${Q}RestingHeartRate`, "2026-03-01 07:00:00 +0800", 52, 'unit="count/min"')}
${record(`${Q}RestingHeartRate`, "2026-03-01 21:00:00 +0800", 50, 'unit="count/min"')}
${record(`${Q}HeartRateVariabilitySDNN`, "2026-03-01 02:00:00 +0800", 40, 'unit="ms"')}
${record(`${Q}HeartRateVariabilitySDNN`, "2026-03-01 04:00:00 +0800", 60, 'unit="ms"')}
${record(`${Q}HeartRate`, "2026-03-01 04:00:00 +0800", 61, 'unit="count/min"')}
 <Record type="${Q}BodyMass" sourceName="Scale" unit="lb" startDate="2026-03-01 07:10:00 +0800" endDate="2026-03-01 07:10:00 +0800" value="154.3">
  <MetadataEntry key="HKWasUserEntered" value="1"/>
 </Record>
${record(`${Q}BodyFatPercentage`, "2026-03-01 07:10:00 +0800", 0.182, 'unit="%"')}
 <Record type="${Q}StepCount" sourceName="Phone" unit="count" startDate="2026-03-01 08:00:00 +0800" endDate="2026-03-01 08:10:00 +0800" value="900"/>
 <Record type="${Q}StepCount" sourceName="Watch" unit="count" startDate="2026-03-01 08:00:00 +0800" endDate="2026-03-01 08:10:00 +0800" value="1000"/>
 <Record type="${Q}StepCount" sourceName="Watch" unit="count" startDate="2026-03-01 09:00:00 +0800" endDate="2026-03-01 09:10:00 +0800" value="500"/>
${slept("InBed", "2026-02-28 22:30:00", "2026-03-01 07:00:00", "Phone")}
${slept("AsleepUnspecified", "2026-02-28 22:45:00", "2026-03-01 06:45:00", "Phone")}
${slept("AsleepCore", "2026-02-28 23:00:00", "2026-03-01 03:00:00")}
${slept("AsleepDeep", "2026-03-01 03:00:00", "2026-03-01 04:00:00")}
${slept("Awake", "2026-03-01 04:00:00", "2026-03-01 04:15:00")}
${slept("AsleepREM", "2026-03-01 04:15:00", "2026-03-01 06:00:00")}
${slept("AsleepCore", "2026-03-01 14:00:00", "2026-03-01 14:40:00")}
 <Workout workoutActivityType="HKWorkoutActivityTypeRunning" duration="30.5" durationUnit="min" sourceName="Watch" startDate="2026-03-02 18:00:00 +0800" endDate="2026-03-02 18:31:00 +0800">
  <WorkoutStatistics type="${Q}HeartRate" average="151.4" minimum="90" maximum="177" unit="count/min"/>
  <WorkoutStatistics type="${Q}DistanceWalkingRunning" sum="5.2" unit="km"/>
  <WorkoutStatistics type="${Q}ActiveEnergyBurned" sum="1500" unit="kJ"/>
  <WorkoutRoute><FileReference path="/workout-routes/route_2026-03-02.gpx"/></WorkoutRoute>
 </Workout>
 <Workout workoutActivityType="HKWorkoutActivityTypeTraditionalStrengthTraining" duration="45" durationUnit="min" startDate="2026-03-03 18:00:00 +0800" endDate="2026-03-03 18:45:00 +0800"/>
</HealthData>`;

/** The same bytes in pieces of this size, so tags and letters are cut anywhere. */
const inPieces = (text: string, size: number) => {
  const bytes = new TextEncoder().encode(text);
  let at = 0;
  return new ReadableStream<Uint8Array>({
    pull: (c) => (at >= bytes.length ? c.close() : c.enqueue(bytes.slice(at, (at += size)))),
  });
};

const NIGHT = {
  date: "2026-03-01",
  started_at: "2026-02-28T23:00:00+08:00",
  ended_at: "2026-03-01T06:00:00+08:00",
  asleep_s: 6.75 * 3600,
  deep_s: 3600,
  rem_s: 1.75 * 3600,
  light_s: 4 * 3600,
  awake_s: 900,
};

describe("an Apple Health export", () => {
  it.each([7, 100, 1_000_000])("reads the same in pieces of %i bytes", async (size) => {
    const { days, nights, workouts } = await readHealthExport(inPieces(EXPORT, size));
    expect(days).toEqual([
      { date: "2026-03-01", resting_hr: 50, hrv_ms: 50, weight_kg: 69.99, body_fat_pct: 18.2, steps: 1500 },
    ]);
    // The watch knows the stages, so its night is used and the nap is left out.
    expect(nights).toEqual([NIGHT]);
    expect(workouts).toEqual([
      {
        start: Date.parse("2026-03-02T10:00:00Z") / 1000,
        seconds: 1830,
        type: "running",
        metres: 5200,
        calories: 1500 / 4.184,
        avg_hr: 151,
        max_hr: 177,
        route: "/workout-routes/route_2026-03-02.gpx",
      },
      { start: Date.parse("2026-03-03T10:00:00Z") / 1000, seconds: 2700, type: "strength_training" },
    ]);
  });

  it("comes out of a zip as a stream", async () => {
    const zip = new JSZip().file("apple_health_export/export.xml", EXPORT);
    const [entry] = (await readZip(new Blob([await zip.generateAsync({ type: "arraybuffer", compression: "DEFLATE" })]))).filter((e) => e.name.endsWith(".xml"));
    expect((await readHealthExport(await entry!.stream())).workouts).toHaveLength(2);
  });
});

describe("times", () => {
  it.each([
    ["2026-01-01 07:00:00 +0800", "2026-01-01T07:00:00+08:00"],
    ["2026-01-01 7:05:09 PM -0530", "2026-01-01T19:05:09-05:30"],
    ["2026-01-01 12:00:00 AM +0000", "2026-01-01T00:00:00+00:00"],
    ["2026-01-01T07:00:00Z", "2026-01-01T07:00:00Z"],
  ])("reads %s", (text, iso) => expect(moment(text)?.iso).toBe(iso));
  it.each(["2026-01-01 07:00:00", "yesterday", "", 5, null])("won't guess at %s", (text) => expect(moment(text)).toBeNull());
});

describe("sports", () => {
  it.each([
    ["HKWorkoutActivityTypeTraditionalStrengthTraining", "strength_training"],
    ["Functional Strength Training", "strength_training"],
    ["Outdoor Run", "running"],
    ["Indoor Run", "treadmill_running"],
    ["Indoor Cycling", "indoor_cycling"],
    ["Pool Swim", "lap_swimming"],
    ["Hiking", "hiking"],
    ["HKWorkoutActivityTypeTennis", "Tennis"],
    ["", undefined],
  ])("%s is %s", (apple, ours) => expect(appleSport(apple)).toBe(ours));
});

describe("a delivery from the phone", () => {
  const metric = (name: string, units: string, ...data: unknown[]) => ({ name, units, data });
  it("reads what Health Auto Export sends", () => {
    const got = fromPhone(
      {
        data: {
          metrics: [
            metric("resting_heart_rate", "count/min", { date: "2026-03-01 00:00:00 +0800", qty: 51, source: "Watch" }),
            metric("step_count", "count", { date: "2026-03-01 08:00:00 +0800", qty: 900.4 }, { date: "2026-03-01 09:00:00 +0800", qty: 100 }),
            metric("weight_body_mass", "lb", { date: "2026-03-01 07:00:00 +0800", qty: 154.3 }),
            metric("heart_rate", "count/min", { date: "2026-03-01 07:00:00 +0800", Avg: 70 }),
            metric("sleep_analysis", "hr", {
              date: "2026-03-01 00:00:00 +0800",
              sleepStart: "2026-02-28 23:00:00 +0800",
              sleepEnd: "2026-03-01 06:00:00 +0800",
              asleep: 0, core: 4, deep: 1, rem: 1.75, awake: 0.25, totalSleep: 6.75,
            }),
          ],
          workouts: [
            { name: "Outdoor Run", start: "2026-03-02 18:00:00 +0800", end: "2026-03-02 18:30:00 +0800", distance: { qty: 5.2, units: "km" }, activeEnergyBurned: { qty: 1500, units: "kJ" }, avgHeartRate: { qty: 151.4, units: "bpm" }, heartRateData: [{}] },
            { name: "Broken" },
          ],
        },
      },
      "2026-03-05",
    );
    expect(got).toEqual({
      days: [{ date: "2026-03-01", resting_hr: 51, steps: 1000, weight_kg: 69.99 }],
      nights: [NIGHT],
      workouts: [{ started_at: "2026-03-02T18:00:00+08:00", seconds: 1800, type: "running", metres: 5200, calories: 1500 / 4.184, avg_hr: 151 }],
    });
  });

  it("puts sleep sent stage by stage back together", () => {
    const stage = (value: string, from: string, to: string) => ({ value, startDate: `${from} +0800`, endDate: `${to} +0800`, source: "Watch" });
    const data = [
      stage("Core", "2026-02-28 23:00:00", "2026-03-01 03:00:00"),
      stage("Deep", "2026-03-01 03:00:00", "2026-03-01 04:00:00"),
      stage("Awake", "2026-03-01 04:00:00", "2026-03-01 04:15:00"),
      stage("Asleep REM", "2026-03-01 04:15:00", "2026-03-01 06:00:00"),
    ];
    expect(fromPhone({ data: { metrics: [metric("sleep_analysis", "hr", ...data)] } }, "2026-03-05")?.nights).toEqual([NIGHT]);
  });

  it("reads one flat day from a Shortcut, today's unless it says otherwise", () => {
    expect(fromPhone({ steps: "8000", weight_kg: 70.5, hrv: "", resting_heart_rate: 500 }, "2026-03-05")?.days).toEqual([
      { date: "2026-03-05", steps: 8000, weight_kg: 70.5 },
    ]);
    expect(fromPhone({ date: "2026-03-01T10:00:00+08:00", hrv: 55 }, "2026-03-05")?.days).toEqual([{ date: "2026-03-01", hrv_ms: 55 }]);
  });

  it.each([null, "text", [], {}, { steps: "many" }, { data: 5 }])("doesn't make anything of %j", (body) => {
    expect(fromPhone(body, "2026-03-05")).toBeNull();
  });

  it("an empty delivery is fine: nothing was new", () => {
    expect(fromPhone({ data: { metrics: [] } }, "2026-03-05")).toEqual({ days: [], nights: [], workouts: [] });
  });
});
