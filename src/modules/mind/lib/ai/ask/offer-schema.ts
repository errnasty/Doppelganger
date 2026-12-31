import { z } from "zod";
import { isDay } from "@/lib/days";
import { changesSchema } from "@/lib/vitals/session";
import { HOME_SECTIONS } from "@/lib/preferences/schema";
import { SETTING_NAMES } from "./setting-fields";

// Apart from offers.ts, whose words the browser needs: checking happens on the server.
const id = z.string().uuid();
const day = z.string().refine(isDay, "That isn't a day.");
const title = z.string().trim().min(1).max(300);
const item = { itemId: id, itemTitle: z.string() };
/** What the card says, put into words where the change was worked out. */
const says = { title, detail: z.string().max(2000).nullable() };
const money = z.number().finite().min(-1e9).max(1e9);
const set = z.object({
  category: z.string().max(64),
  exercise: z.string().max(96),
  reps: z.number().int().min(1).max(1000).nullable(),
  weight_kg: z.number().min(0).max(1000).nullable(),
  duration_s: z.number().min(1).max(86_400).nullable(),
});

export const MESSAGES = ["morning", "after_training", "week", "evening"] as const;
export const RACES = ["5k", "10k", "half", "marathon"] as const;

/**
 * Something Ask offers to do. Nothing has happened when one is shown: the
 * person's tap on its card is what saves it (api/ask/apply), and what's saved is
 * checked against this again.
 */
export const offerSchema = z.discriminatedUnion("action", [
  z.object({ id, action: z.literal("task"), text: title, due: day.nullable(), ...item }).partial({ itemId: true, itemTitle: true }),
  z.object({ id, action: z.literal("note"), title, content: z.string().max(50_000) }),
  z.object({ id, action: z.literal("append"), text: z.string().trim().min(1).max(50_000), ...item }),
  z.object({ id, action: z.literal("card"), question: z.string().trim().min(3).max(300), answer: z.string().trim().min(1).max(2000) }),
  z.object({ id, action: z.literal("plan"), goal: title, deadline: day.nullable(), hours: z.number().int().min(1).max(40).nullable() }),
  z.object({ id, action: z.literal("practice"), skillId: id, skill: z.string(), day, minutes: z.number().int().min(1).max(480) }),
  z.object({ id, action: z.literal("remember"), fact: z.string().trim().min(3).max(400) }),
  z.object({ id, action: z.literal("forget"), factId: id, fact: z.string() }),
  z.object({ id, action: z.literal("move"), folderId: id.nullable(), folder: z.string(), ...item }),
  z.object({ id, action: z.literal("folder"), name: z.string().trim().min(1).max(60) }),
  z.object({ id, action: z.literal("tag"), ...item }),
  z.object({ id, action: z.literal("delete"), ...item }),
  z.object({ id, action: z.literal("race"), ...says, goal: z.object({ distance: z.enum(RACES), seconds: z.number().int().min(600).max(43_200), date: day.nullable() }).nullable() }),
  z.object({ id, action: z.literal("weight"), ...says, kg: z.number().min(25).max(300) }),
  z.object({ id, action: z.literal("workout"), ...says, day, name: z.string().max(120).nullable(), minutes: z.number().int().min(1).max(1440).nullable(), sets: z.array(set).min(1).max(200) }),
  z.object({ id, action: z.literal("training"), ...says, changes: changesSchema, garmin: z.boolean().default(false) }),
  z.object({ id, action: z.literal("skill"), ...says, name: z.string().trim().min(1).max(40), activities: z.array(z.string().max(40)).max(20) }),
  z.object({ id, action: z.literal("checkin"), ...says, day }),
  z.object({ id, action: z.literal("message"), ...says, message: z.enum(MESSAGES), on: z.boolean(), minutes: z.number().int().min(0).max(1439).nullable() }),
  z.object({ id, action: z.literal("payment"), ...says, accountId: id, day, amount: money, place: z.string().trim().min(1).max(120), categoryId: id.nullable() }),
  z.object({ id, action: z.literal("budget"), ...says, categoryId: id, month: z.string().regex(/^\d{4}-\d{2}$/).nullable(), limit: money.min(0) }),
  z.object({ id, action: z.literal("saving"), ...says, name: z.string().trim().min(1).max(80), target: money.positive(), due: day.nullable(), saved: money.min(0) }),
  z.object({ id, action: z.literal("finish"), ...says, taskId: id }),
  z.object({ id, action: z.literal("cards"), ...item, replaces: z.number().int().min(0) }),
  z.object({ id, action: z.literal("page"), url: z.string().url().max(2000) }),
  z.object({ id, action: z.literal("follow"), ...says, url: z.string().url().max(2000) }),
  z.object({ id, action: z.literal("setting"), ...says, setting: z.enum(SETTING_NAMES), value: z.union([z.string().max(40), z.number(), z.boolean()]) }),
  z.object({ id, action: z.literal("section"), ...says, section: z.enum(HOME_SECTIONS), shown: z.boolean() }),
]);
export type Offer = z.infer<typeof offerSchema>;
