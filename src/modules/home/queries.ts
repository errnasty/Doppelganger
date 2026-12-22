import "server-only";
import { addDays } from "@/lib/days";
import { report } from "@/lib/problems/report";
import { getDisplayName } from "@/lib/profile/store";
import { getTimezone, todayFor } from "@/lib/profile/timezone";
import { vitals, vitalsConfigured } from "@/lib/vitals/client";
import { garminStatusSchema, statsSchema } from "@/lib/vitals/types";
import { getKnowledge, getMindWeek, listTags } from "@/modules/mind";
import { bodySettings, countHours, statValues } from "@/modules/home/lib/sync";
import * as store from "@/modules/home/store";

/** Body's side of Home. Null when Vitals can't be reached; Home still opens. */
async function loadBody(userId: string) {
  if (!vitalsConfigured()) return null;
  try {
    const settings = await bodySettings(userId);
    const [garmin, stats] = await Promise.all([
      vitals("/garmin/status", { schema: garminStatusSchema }),
      vitals("/stats", { schema: statsSchema }),
    ]);
    return { garmin, stats, settings };
  } catch (err) {
    report("Home: reading Strength and Stamina", err, { userId });
    return null;
  }
}

/** Counting may fail without taking the screen down; the last numbers are shown. */
const count = (userId: string) => 
  countHours(userId).catch((err) => void report("Home: counting hours", err, { userId }));

export async function loadHome(userId: string) {
  const today = await todayFor(userId);
  const [name, body, knowledge, before, settings] = await Promise.all([
    getDisplayName(userId),
    loadBody(userId),
    getKnowledge(userId),
    store.snapshotAt(userId, addDays(today, -7)),
    store.getSettings(userId),
    count(userId),
  ]);
  const [skills, levelUps, confirmed] = await Promise.all([
    store.listSkills(userId),
    store.unseenLevels(userId),
    store.isConfirmed(userId, today),
  ]);
  return { today, name, body, bodyOff: !vitalsConfigured(), knowledge, before, settings, skills, levelUps, confirmed };
}

export async function loadCheckin(userId: string, day: string | null) {
  const today = await todayFor(userId);
  const valid = day && day <= today && day >= addDays(today, -store.EDITABLE_DAYS) ? day : today;
  await count(userId);
  const [{ rows, confirmed }, settings] = await Promise.all([store.getDay(userId, valid), store.getSettings(userId)]);
  return { today, day: valid, rows, confirmed, reminder: settings.reminderMinutes };
}

const WEEKS = 12;
const weekday = (day: string) => (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;

export async function loadSkill(userId: string, id: string) {
  const [skills, tags, today] = await Promise.all([store.listSkills(userId), listTags(userId), todayFor(userId)]);
  const skill = skills.find((s) => s.id === id);
  if (!skill) return null;
  const first = addDays(today, -weekday(today) - (WEEKS - 1) * 7);
  const [days, levels] = await Promise.all([store.skillDays(userId, id, first), store.skillLevels(userId, id)]);
  const weeks = Array.from({ length: WEEKS }, (_, i) => {
    const start = addDays(first, i * 7);
    const end = addDays(start, 6);
    return { start, minutes: days.filter((d) => d.day >= start && d.day <= end).reduce((a, d) => a + d.minutes, 0) };
  });
  return { skill, tags, weeks, levels };
}

export const loadSkillForm = async (userId: string) => ({ tags: await listTags(userId), garmin: vitalsConfigured() });

/** The seven days ending on the last Sunday (today, on a Sunday). */
export const weekEnd = (today: string) => addDays(today, -((weekday(today) + 1) % 7));

export async function loadWeek(userId: string) {
  const [today, timezone] = await Promise.all([todayFor(userId), getTimezone(userId)]);
  const end = weekEnd(today);
  const start = addDays(end, -6);
  await count(userId);
  const [skills, now, before, levels, mind, stats, statsBefore] = await Promise.all([
    store.listSkills(userId),
    store.minutesBetween(userId, start, end),
    store.minutesBetween(userId, addDays(start, -7), addDays(end, -7)),
    store.levelsBetween(userId, start, end),
    getMindWeek(userId, end, timezone),
    store.snapshotAt(userId, end),
    store.snapshotAt(userId, addDays(end, -7)),
  ]);
  return {
    start,
    end,
    skills: skills
      .map((s) => ({ id: s.id, name: s.name, minutes: now.get(s.id) ?? 0, before: before.get(s.id) ?? 0 }))
      .sort((a, b) => b.minutes - a.minutes),
    levels,
    mind,
    stats: stats ?? statValues(null, null),
    statsBefore,
  };
}
