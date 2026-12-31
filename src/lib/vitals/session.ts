import { z } from "zod";
import { isDay } from "@/lib/days";
import { PARTS } from "./types";

/** A session of the training plan. Here because Ask offers them too. */
export const day = z.string().refine(isDay, "That isn't a day.");
const garminName = z.string().max(96).regex(/^[A-Z0-9_]+$/);

export const KINDS = ["gym", "home", "run"] as const;

export const exerciseSchema = z.object({
  category: garminName,
  exercise: garminName,
  label: z.string().min(1).max(80),
  part: z.enum(PARTS).nullable(),
  sets: z.number().int().min(1).max(12),
  /** Counted, or held for so long. One of the two. */
  reps: z.number().int().min(1).max(200).nullable(),
  seconds: z.number().int().min(5).max(3600).nullable(),
  /** Null for body weight, and for a lift they've never written a weight down for. */
  weight_kg: z.number().positive().max(500).nullable(),
  rest_s: z.number().int().min(10).max(600),
});
export type Exercise = z.infer<typeof exerciseSchema>;

export const sessionSchema = z.object({
  kind: z.enum(KINDS),
  title: z.string().trim().min(1).max(60),
  minutes: z.number().int().min(5).max(300),
  /** None for a run. */
  exercises: z.array(exerciseSchema).max(15),
});
export type Session = z.infer<typeof sessionSchema>;

/** What a day becomes. Null leaves it without a session of the plan's own. */
export const changeSchema = z.object({ day, session: sessionSchema.nullable() });
export type Change = z.infer<typeof changeSchema>;
export const changesSchema = z.array(changeSchema).min(1).max(14);
