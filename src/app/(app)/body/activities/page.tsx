import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { ActivitiesScreen, attempt, BodyProblem, loadActivities } from "@/modules/body";

export const metadata = { title: "Activities" };

const query = z.object({
  type: z.string().regex(/^[a-z0-9_]{1,64}$/).optional().catch(undefined),
  before: z.string().datetime({ offset: true }).optional().catch(undefined),
});

export default async function ActivitiesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireUser();
  const wanted = query.parse(await searchParams);
  const { data, error } = await attempt(() => loadActivities(wanted));
  return data ? <ActivitiesScreen {...data} type={wanted.type} /> : <BodyProblem message={error} />;
}
