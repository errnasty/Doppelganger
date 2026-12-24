import { Suspense } from "react";
import { z } from "zod";
import { Beside } from "@/components/beside";
import { requireUser } from "@/lib/auth";
import { withoutOpen } from "@/lib/ui/without-open";
import { ActivitiesScreen, attempt, BodyProblem, loadActivities } from "@/modules/body";
import { Session } from "../session";

export const metadata = { title: "Activities" };

const PATH = "/body/activities";

const query = z.object({
  type: z.string().regex(/^[a-z0-9_]{1,64}$/).optional().catch(undefined),
  before: z.string().datetime({ offset: true }).optional().catch(undefined),
  open: z.string().regex(/^\d{1,20}$/).optional().catch(undefined),
});

export default async function ActivitiesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireUser();
  const q = await searchParams;
  const { open, ...wanted } = query.parse(q);
  const { data, error } = await attempt(() => loadActivities(wanted));
  if (!data) return <BodyProblem message={error} />;
  return (
    <Beside
      base={PATH}
      open={open}
      what="activity"
      detail={
        data.activities.length || open ? (
          <Suspense key={open}>{open && <Session of={{ activity: open }} close={withoutOpen(PATH, q)} />}</Suspense>
        ) : null
      }
    >
      <ActivitiesScreen {...data} type={wanted.type} />
    </Beside>
  );
}
