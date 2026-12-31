import { isOwner } from "@/lib/allowed-emails";
import { requireUser } from "@/lib/auth";
import { ModelSetting } from "@/components/settings/model-setting";
import { SettingsShell } from "@/components/settings/settings-shell";
import { ProfileSettings } from "@/components/settings/profile-settings";
import { getDisplayName } from "@/lib/profile/store";
import { MemorySetting, RereadSetting } from "@/modules/mind/components/settings/memory-setting";
import { getMemory } from "@/modules/mind/lib/ai/memory";
import { StudyGenerationSettings } from "@/modules/mind/components/settings/study-generation-settings";
import { DangerZone } from "@/components/settings/danger-zone";
import { ConnectionsLink } from "@/components/settings/connections";
import { AdminSetting, SharedSetting } from "@/components/settings/admin-setting";
import { PeopleSetting } from "@/components/settings/people-setting";
import { hasOwner, listPeople, managesPeople, type Person } from "@/lib/people/list";
import { FeedbackSetting } from "@/components/settings/feedback-setting";
import { ProblemsCard } from "@/components/settings/problems-card";
import { SignOut } from "@/components/settings/sign-out";
import { MessageSettings, getSettings as getHomeSettings, pushPublicKey, type MessageChoices } from "@/modules/home";
import { StartAgain } from "@/modules/start";
import { AiCost } from "@/components/settings/ai-cost";
import { openrouterKey } from "@/lib/ai/provider";
import { AiUsageCard } from "@/components/settings/ai-usage-card";
import { ChangePassword } from "@/components/settings/change-password";
import { dailyTokenBudget } from "@/lib/ai/budget";
import { hiddenTabs } from "@/lib/flags";
import { report } from "@/lib/problems/report";
import { getUserSettings } from "@/lib/settings/store";
import type { UserSettingsData } from "@/lib/db/schema";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const { user, sampleOf } = await requireUser();
  // Parallel + fail soft: a read failure (transient DB issue, pending
  // migration) must not take down Settings — render defaults instead. Usually
  // both are free cache hits from the app layout's reads this request.
  let settings: UserSettingsData = {};
  let displayName: string | null = null;
  let messages: MessageChoices = { reminderMinutes: null, morningMinutes: null, trainingResult: false, weekMessage: false };
  const [settingsResult, nameResult, homeResult] = await Promise.allSettled([
    getUserSettings(user.id),
    getDisplayName(user.id),
    getHomeSettings(user.id),
  ]);
  if (settingsResult.status === "fulfilled") settings = settingsResult.value;
  else report("Settings: preferences", settingsResult.reason, { userId: user.id });
  if (nameResult.status === "fulfilled") displayName = nameResult.value;
  else report("Settings: name", nameResult.reason, { userId: user.id });
  if (homeResult.status === "fulfilled") {
    const { reminderMinutes, morningMinutes, trainingResult, weekMessage } = homeResult.value;
    messages = { reminderMinutes, morningMinutes, trainingResult, weekMessage };
  }
  else report("Settings: reminder", homeResult.reason, { userId: user.id });
  let people: Person[] | null = null;
  if (managesPeople(user.email)) {
    people = await listPeople().catch((err) => {
      report("Settings: people", err, { userId: user.id });
      return null;
    });
  }
  const facts = await getMemory(user.id);
  const pushKey = pushPublicKey();
  return (
    <SettingsShell
      email={user.email ?? ""}
      unavailable={hiddenTabs()}
      parts={{
        profile: <ProfileSettings initialName={displayName} initialInterests={settings.interests ?? []} />,
        people: people && <PeopleSetting people={people} needsCode={Boolean(process.env.SIGNUP_INVITE_CODE)} />,
        admin: managesPeople(user.email) ? <AdminSetting /> : null,
        shared: hasOwner() && !isOwner(user.email) ? <SharedSetting counted={settings.countTabs !== false} /> : null,
        model: isOwner(user.email) ? <ModelSetting saved={settings.aiModel ?? null} /> : null,
        cost: isOwner(user.email) && openrouterKey() ? <AiCost userId={user.id} /> : null,
        memory: <MemorySetting facts={facts} />,
        reread: <RereadSetting />,
        study: (
          <StudyGenerationSettings
            initial={{
              flashcardDifficulty: settings.flashcardDifficulty,
              flashcardCount: settings.flashcardCount,
              quizDifficulty: settings.quizDifficulty,
              quizCount: settings.quizCount,
            }}
          />
        ),
        usage: dailyTokenBudget() ? <AiUsageCard userId={user.id} /> : null,
        reminder: pushKey ? <MessageSettings saved={messages} pushKey={pushKey} /> : null,
        password: <ChangePassword />,
        "sign-out": <SignOut />,
        delete: <DangerZone />,
        feedback: <FeedbackSetting />,
        guide: <div className="py-4"><StartAgain sample={sampleOf !== null} /></div>,
        connections: <ConnectionsLink />,
        problems: <div className="py-4"><ProblemsCard /></div>,
      }}
    />
  );
}
