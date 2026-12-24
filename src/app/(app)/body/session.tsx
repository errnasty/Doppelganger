import { notFound } from "next/navigation";
import { Gone } from "@/components/gone";
import { attempt, BodyProblem, loadSession, SessionScreen } from "@/modules/body";

/** One activity or gym session, on its own page or beside its list (`close` says where closing it leads). */
export async function Session({ of, close }: { of: { activity: string } | { workout: string }; close?: string }) {
  const { data, error } = await attempt(() => loadSession(of));
  if (!data) return <BodyProblem message={error} close={close} />;
  const { activity, workout } = data;
  if ("activity" in of && activity) return <SessionScreen activity={activity} workout={workout} close={close} />;
  if ("workout" in of && workout) return <SessionScreen activity={activity as null} workout={workout} close={close} />;
  if (close !== undefined) return <Gone close={close} />;
  notFound();
}
