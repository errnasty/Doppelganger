import "server-only";
import { db } from "@/lib/db";
import { addDays } from "@/lib/days";
import { sampleMinutes } from "@/lib/sample/body";
import { levelEvents, masterySkills, skillCheckins, skillSources, statSnapshots } from "@/modules/home/db/schema";
import { levelAt } from "@/modules/home/lib/levels";
import { saveSettings } from "./store";

const SNAPSHOT_DAYS = 100;

/** Three skills with their hours and levels, and what Knowledge has been. */
export async function seedSample(userId: string, today: string, spanish: { tagId: string; minutes: Map<string, number> }) {
  const skills = [
    { name: "Running", activity: "running", tagId: null, days: sampleMinutes(today, "running") },
    { name: "Strength training", activity: "strength", tagId: null, days: sampleMinutes(today, "strength_training") },
    { name: "Spanish", activity: null, tagId: spanish.tagId, days: spanish.minutes },
  ];
  await saveSettings(userId, { setUpAt: new Date(), showAmounts: true, birthYear: Number(today.slice(0, 4)) - 29, sex: "male" });
  await db.transaction(async (tx) => {
    for (const [i, { name, activity, tagId, days }] of skills.entries()) {
      const [{ id: skillId }] = await tx
        .insert(masterySkills)
        .values({ userId, name, createdAt: new Date(Date.now() - (skills.length - i) * 1000) })
        .returning({ id: masterySkills.id });
      await tx.insert(skillSources).values({ userId, skillId, activity, tagId });
      let total = 0;
      let level = 0;
      const levels: (typeof levelEvents.$inferInsert)[] = [];
      const hours = [...days].sort(([a], [b]) => a.localeCompare(b)).map(([day, minutes]) => {
        total += minutes;
        // Already celebrated: arriving shouldn't start with a pop-up.
        while (levelAt(total) > level) levels.push({ userId, skillId, level: ++level, day, seen: true });
        return { userId, skillId, day, detectedMinutes: minutes, minutes, confirmed: day < today };
      });
      await tx.insert(skillCheckins).values(hours);
      if (levels.length) await tx.insert(levelEvents).values(levels);
    }
    await tx.insert(statSnapshots).values(
      Array.from({ length: SNAPSHOT_DAYS }, (_, i) => {
        const day = addDays(today, -1 - i);
        // Strength and Stamina are worked out for any day, so only Knowledge has to be remembered.
        return { userId, day, knowledge: Math.round(65 - i * 0.07), scale: 2 };
      }),
    );
  });
}
