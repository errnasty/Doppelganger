import { z } from "zod";
import { isDay } from "@/lib/days";

// Apart from offers.ts, whose words the browser needs: checking happens on the server.
const id = z.string().uuid();
const day = z.string().refine(isDay, "That isn't a day.");
const title = z.string().trim().min(1).max(300);
const item = { itemId: id, itemTitle: z.string() };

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
]);
export type Offer = z.infer<typeof offerSchema>;
