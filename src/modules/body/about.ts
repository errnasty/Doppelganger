import "server-only";
import { z } from "zod";
import type { AboutSection } from "@/lib/about/areas";
import { vitals, vitalsConfigured } from "@/lib/vitals/client";

const schema = z.object({ sections: z.array(z.object({ title: z.string(), lines: z.array(z.string()) })) });

/** Training, sleep and weight as sentences. Vitals works the figures out. */
export async function aboutBody(): Promise<AboutSection[]> {
  if (!vitalsConfigured()) return [{ title: "Body", lines: ["Body isn't connected to this app."] }];
  return (await vitals("/about", { schema })).sections;
}
