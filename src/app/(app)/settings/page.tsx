import { requireUser } from "@/lib/auth";
import { SettingsForm } from "@/components/settings/settings-form";
import { ProfileSettings } from "@/components/settings/profile-settings";
import { getDisplayName } from "@/lib/profile/store";
import { StudyGenerationSettings } from "@/modules/mind/components/settings/study-generation-settings";
import { SettingsShortcuts } from "@/components/shell/keyboard-shortcuts";
import { ReplayTutorial } from "@/components/settings/replay-tutorial";
import { DangerZone } from "@/components/settings/danger-zone";
import { ProblemsCard } from "@/components/settings/problems-card";
import { SignOut } from "@/components/settings/sign-out";
import { ReminderSettings, getSettings as getHomeSettings, pushPublicKey } from "@/modules/home";
import { AiUsageCard } from "@/components/settings/ai-usage-card";
import { ChangePassword } from "@/components/settings/change-password";
import { report } from "@/lib/problems/report";
import { getUserSettings } from "@/lib/settings/store";
import type { UserSettingsData } from "@/lib/db/schema";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const { user } = await requireUser();
  // Parallel + fail soft: a read failure (transient DB issue, pending
  // migration) must not take down Settings — render defaults instead. Usually
  // both are free cache hits from the app layout's reads this request.
  let settings: UserSettingsData = {};
  let displayName: string | null = null;
  let reminderMinutes: number | null = null;
  const [settingsResult, nameResult, homeResult] = await Promise.allSettled([
    getUserSettings(user.id),
    getDisplayName(user.id),
    getHomeSettings(user.id),
  ]);
  if (settingsResult.status === "fulfilled") settings = settingsResult.value;
  else report("Settings: preferences", settingsResult.reason, { userId: user.id });
  if (nameResult.status === "fulfilled") displayName = nameResult.value;
  else report("Settings: name", nameResult.reason, { userId: user.id });
  if (homeResult.status === "fulfilled") reminderMinutes = homeResult.value.reminderMinutes;
  else report("Settings: reminder", homeResult.reason, { userId: user.id });
  const pushKey = pushPublicKey();
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-2xl px-6 py-10">
        <header className="editorial-rule mb-8 pb-4">
          <div className="editorial-eyebrow mb-2">Account · Preferences</div>
          <h1 className="editorial-display m-0" style={{ fontSize: "clamp(1.875rem, 3.6vw, 2.625rem)" }}>
            Settings
          </h1>
          <p className="mt-2 font-mono text-[11px] text-muted-foreground">{user.email}</p>
        </header>
        <ProfileSettings initialName={displayName} initialInterests={settings.interests ?? []} />
        <SettingsForm serverAiModel={settings.aiModel ?? null} />
        <StudyGenerationSettings
          initial={{
            flashcardDifficulty: settings.flashcardDifficulty,
            flashcardCount: settings.flashcardCount,
            quizDifficulty: settings.quizDifficulty,
            quizCount: settings.quizCount,
          }}
        />
        <div className="mt-8 space-y-3">
          {pushKey && <ReminderSettings minutes={reminderMinutes} pushKey={pushKey} />}
          <AiUsageCard userId={user.id} />
          <SettingsShortcuts />
          <ReplayTutorial />
          <ProblemsCard />
        </div>
        <div className="mt-8 space-y-3">
          <ChangePassword />
          <SignOut />
          <DangerZone />
        </div>
      </div>
    </div>
  );
}
