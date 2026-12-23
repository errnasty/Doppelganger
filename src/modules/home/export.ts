import "server-only";
import { rowsOf, type ExportParts } from "@/lib/export/rows";
import { homeSettings, levelEvents, masterySkills, skillCheckins, skillSources, statSnapshots } from "./db/schema";

/** Home's part of someone's own copy of their data. */
export const exportHome = (userId: string): ExportParts => ({
  settings: rowsOf(homeSettings, userId),
  skills: rowsOf(masterySkills, userId),
  skillSources: rowsOf(skillSources, userId),
  checkins: rowsOf(skillCheckins, userId),
  levels: rowsOf(levelEvents, userId),
  stats: rowsOf(statSnapshots, userId),
});
