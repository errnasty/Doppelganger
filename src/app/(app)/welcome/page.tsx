import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { ensureProfile } from "@/lib/profile/ensure";
import { getDisplayName } from "@/lib/profile/store";
import { hiddenTabs } from "@/lib/flags";
import { getSettings, Radar } from "@/modules/home";
import { Welcome } from "@/modules/start";

export const metadata = { title: "Welcome" };

const EXAMPLE = [
  { id: "strength" as const, value: 58, before: 41, note: "" },
  { id: "stamina" as const, value: 66, before: 52, note: "" },
  { id: "knowledge" as const, value: 37, before: 20, note: "" },
];

export default async function WelcomePage({ searchParams }: { searchParams: Promise<{ own?: string; again?: string }> }) {
  const { user, sampleOf } = await requireUser();
  if (!sampleOf) await ensureProfile(user.id, user.email, { again: true });
  const [{ own, again }, settings, name] = await Promise.all([searchParams, getSettings(user.id), getDisplayName(user.id)]);
  // The sample is already set up, and has its own way out.
  if (sampleOf || (settings.setUpAt && !again)) redirect("/home");
  return (
    <Welcome
      name={name}
      body={!hiddenTabs().includes("body")}
      own={Boolean(own)}
      again={Boolean(settings.setUpAt)}
      example={<Radar rows={EXAMPLE} then="90 days before" />}
    />
  );
}
