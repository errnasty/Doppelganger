import "server-only";
import { aboutBlock, type AboutSection, type Area } from "@/lib/about/areas";
import { dayLabel } from "@/lib/days";
import { report } from "@/lib/problems/report";
import { todayFor } from "@/lib/profile/timezone";
import { aboutBody } from "@/modules/body";
import { aboutPoints, aboutSkills } from "@/modules/home";
import { aboutStudy } from "@/modules/mind";
import { aboutMoney } from "@/modules/money";
import { withTimeout } from "./validate";

const READ: Record<Area, (userId: string) => Promise<AboutSection[]>> = {
  body: async (userId) => (await Promise.all([aboutPoints(userId, ["strength", "stamina"]), aboutBody()])).flat(),
  skills: aboutSkills,
  study: async (userId) => (await Promise.all([aboutPoints(userId, ["knowledge"]), aboutStudy(userId)])).flat(),
  money: aboutMoney,
};
/** Vitals may be waking up; an answer shouldn't wait longer than this for it. */
const PATIENCE_MS = 12_000;

/** What the app knows about the signed-in person in these areas, for the model. `missed` couldn't be read. */
export async function aboutYou(userId: string, areas: Area[]): Promise<{ text: string; used: Area[]; missed: Area[] }> {
  const read = await Promise.all(
    areas.map(async (area) => {
      try {
        return { area, sections: await withTimeout(READ[area](userId), PATIENCE_MS, area) };
      } catch (err) {
        report(`Ask: reading ${area}`, err, { userId });
        return { area, sections: null };
      }
    }),
  );
  const today = await todayFor(userId);
  return {
    text: aboutBlock(`${dayLabel(today)} ${today.slice(0, 4)}`, read),
    used: read.filter((r) => r.sections !== null).map((r) => r.area),
    missed: read.filter((r) => r.sections === null).map((r) => r.area),
  };
}
