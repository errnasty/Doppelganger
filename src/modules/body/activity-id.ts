import { z } from "zod";

/** Garmin's number for an activity, or "file-…" for an uploaded one. It becomes part of an address, so nothing else may. */
export const activityId = z.string().regex(/^[\w-]{1,64}$/);
