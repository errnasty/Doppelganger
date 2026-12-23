import { z } from "zod";
import { isActivity } from "./activities";

export const skillInput = z.object({
  name: z.string().trim().min(1, "Give the skill a name.").max(40, "Keep the name under 40 characters."),
  sources: z.object({
    activities: z.array(z.string().refine(isActivity, "That activity isn't known.")).max(20),
    tagIds: z.array(z.string().uuid()).max(50),
  }),
});
export type SkillInput = z.input<typeof skillInput>;
