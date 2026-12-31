import { z } from "zod";
import { day } from "@/lib/vitals/session";

export * from "@/lib/vitals/session";

export const outlineSchema = z.object({ week: day, focus: z.string().max(120) });
export type OutlineWeek = z.infer<typeof outlineSchema>;

const some = (n: z.ZodNumber) => n.int().nullable();
export const goalsSchema = z.object({
  ipptTarget: some(z.number().min(51).max(100)),
  ipptDate: day.nullable(),
  ipptAge: some(z.number().min(16, "IPPT is for ages 16 to 60.").max(60, "IPPT is for ages 16 to 60.")),
  pushUps: some(z.number().min(0).max(200)),
  sitUps: some(z.number().min(0).max(200)),
  runS: some(z.number().min(300, "Write the 2.4 km time as 11:30.").max(3600, "Write the 2.4 km time as 11:30.")),
  notes: z.string().trim().max(8000, "That's too long to keep. Leave out what no longer matters."),
  days: z.array(z.number().int().min(0).max(6)).min(1, "Pick at least one day.").max(7),
  longestMinutes: z.number().int().min(10).max(240),
  equipment: z.string().trim().max(300),
});
export type Goals = z.infer<typeof goalsSchema>;
export const NO_GOALS: Goals = {
  ipptTarget: null,
  ipptDate: null,
  ipptAge: null,
  pushUps: null,
  sitUps: null,
  runS: null,
  notes: "",
  days: [0, 1, 2, 3, 4, 5, 6],
  longestMinutes: 60,
  equipment: "",
};
