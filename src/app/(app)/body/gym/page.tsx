import { Suspense } from "react";
import { Beside } from "@/components/beside";
import { requireUser } from "@/lib/auth";
import { withoutOpen } from "@/lib/ui/without-open";
import { attempt, BodyProblem, GymScreen, loadNextSession, loadWorkouts } from "@/modules/body";
import { Session } from "../session";

export const metadata = { title: "Gym log" };

const PATH = "/body/gym";

export default async function GymPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireUser();
  const q = await searchParams;
  const before = typeof q.before === "string" && /^\d{4}-\d{2}-\d{2}$/.test(q.before) ? q.before : undefined;
  const open = typeof q.open === "string" && /^(\d{1,20}|[0-9a-f-]{36})$/i.test(q.open) ? q.open : undefined;
  const [{ data, error }, next] = await Promise.all([attempt(() => loadWorkouts(before)), before ? null : loadNextSession()]);
  if (!data) return <BodyProblem message={error} />;
  return (
    <Beside
      base={PATH}
      open={open}
      what="workout"
      detail={
        data.workouts.length || open ? (
          <Suspense key={open}>{open && <Session of={{ workout: open }} close={withoutOpen(PATH, q)} />}</Suspense>
        ) : null
      }
    >
      <GymScreen {...data} next={next} />
    </Beside>
  );
}
