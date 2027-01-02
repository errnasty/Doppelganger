import { reportMissing } from "@/lib/problems/report";
import { Suspense } from "react";
import { headers } from "next/headers";
import { ServedAddress } from "@/components/shell/address";
import { requireUser } from "@/lib/auth";
import { NONCE_HEADER } from "@/lib/csp";
import { isOwner } from "@/lib/allowed-emails";
import { hiddenTabs } from "@/lib/flags";
import { getUserSettings } from "@/lib/settings/store";
import { getDisplayName } from "@/lib/profile/store";
import { getTimezone } from "@/lib/profile/timezone";
import { TimezoneProvider } from "@/components/shell/timezone";
import { TabColour } from "@/components/shell/tab-colour";
import { TimezoneSync } from "@/components/shell/timezone-sync";
import { Sidebar } from "@/components/shell/sidebar";
import { AstryxProvider } from "@/components/shell/astryx-provider";
import { TabBar, TopBar } from "@/components/shell/mobile-chrome";
import { CommandPalette } from "@/components/shell/command-palette";
import { QuickCapture } from "@/modules/mind/components/shell/quick-capture";
import { LazyShellExtras } from "@/components/shell/lazy-extras";
import { unseenChangelog } from "@/data/changelog";
import { NoteVisit } from "@/components/shell/note-visit";
import { KeepWarm } from "@/components/shell/keep-warm";
import { GlobalShortcuts } from "@/components/shell/keyboard-shortcuts";
import { PageTransition } from "@/components/shell/page-transition";
import { ProblemListener } from "@/components/shell/problem-listener";
import { PullToRefresh } from "@/components/shell/pull-to-refresh";
import { SamePerson } from "@/components/shell/same-person";
import { RouteProgress } from "@/components/shell/route-progress";
import { GenerationStatus } from "@/modules/mind/components/shell/generation-status";
import { BackgroundSort } from "@/modules/mind/components/shell/background-sort";
import { bootAccount } from "@/lib/preferences/boot";
import { AccountPreferences } from "@/lib/preferences/react";
import { parseRecord, type PreferencesRecord } from "@/lib/preferences/schema";
import { AppDialogProvider } from "@/components/ui/app-dialogs";
import { StartProvider } from "@/components/start/provider";
import { NOT_STARTED, parseStart } from "@/lib/start/state";
import { Milestones, SampleBar, Tour } from "@/modules/start";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // requireUser() is cached, so this shares the single auth round-trip with the pages below.
  const { user, sampleOf } = await requireUser();
  const nonce = (await headers()).get(NONCE_HEADER) ?? undefined;

  // The "What's New" watermark + onboarding state (one settings read) and the
  // masthead display name — independent, so fetched in parallel.
  // Both fail soft: a read hiccup must never block the app shell. Defaulting
  // onboardingDone true on error keeps a hiccup from re-showing the tour.
  let lastSeenChangelog: string | null = null;
  let onboardingDone = true;
  let start = NOT_STARTED;
  let displayName: string | null = null;
  let preferences: PreferencesRecord | null = null;
  const [settingsResult, nameResult, timezoneResult] = await Promise.allSettled([
    getUserSettings(user.id),
    getDisplayName(user.id),
    getTimezone(user.id),
  ]);
  reportMissing("The app's frame", { settings: settingsResult, "your name": nameResult, "your timezone": timezoneResult }, user.id);
  if (settingsResult.status === "fulfilled") {
    lastSeenChangelog = settingsResult.value.lastSeenChangelog ?? null;
    onboardingDone = settingsResult.value.onboardingDone ?? false;
    start = parseStart(settingsResult.value.start);
    preferences = parseRecord(settingsResult.value.preferences);
  }
  if (nameResult.status === "fulfilled") displayName = nameResult.value;

  const accountName = displayName ?? user.email ?? "Your account";
  const hidden = hiddenTabs();

  return (
    <AccountPreferences userId={user.id} record={preferences}>
      {/* Browsers hide the number from scripts, so React would find it missing. */}
      <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: bootAccount(user.id, preferences) }} />
      <TabColour nonce={nonce} />
      <AppDialogProvider>
        <AstryxProvider>
          <ServedAddress>
            <StartProvider on={start.on} hints={start.hints}>
              <a
                href="#content"
                className="fixed left-3 top-3 z-[60] -translate-y-20 rounded-md bg-background px-3 py-2 text-sm font-medium focus:translate-y-0"
              >
                Skip to content
              </a>
              <div className="flex h-dvh w-full overflow-hidden bg-background text-foreground">
                <Suspense>
                  <Sidebar accountName={accountName} hidden={hidden} />
                </Suspense>
                {/* Phones stack the top bar, the page and the tab bar; wide screens
                    show only the page beside the sidebar. */}
                <div className="flex min-w-0 flex-1 flex-col">
                  <TopBar accountName={accountName} />
                  {sampleOf && <SampleBar />}
                  <main id="content" tabIndex={-1} className="app-content relative min-h-0 min-w-0 flex-1 overflow-hidden outline-none">
                    <PullToRefresh />
                    <TimezoneProvider value={timezoneResult.status === "fulfilled" ? timezoneResult.value : "Asia/Singapore"}>
                      <PageTransition>{children}</PageTransition>
                    </TimezoneProvider>
                  </main>
                  <Suspense>
                    <TabBar hidden={hidden} />
                  </Suspense>
                </div>
              </div>
            </StartProvider>
          </ServedAddress>
        </AstryxProvider>
        {timezoneResult.status === "fulfilled" && <TimezoneSync saved={timezoneResult.value} />}
        <ProblemListener />
        {start.on && <Milestones sample={sampleOf !== null} done={start.done} />}
        <Suspense>
          <Tour sample={sampleOf !== null} done={start.done} />
        </Suspense>
        <SamePerson />
        <RouteProgress />
        <KeepWarm hidden={hidden} drawnAt={Date.now()} />
        {sampleOf === null && <NoteVisit />}
        <GenerationStatus />
        <BackgroundSort />
        <CommandPalette hidden={hidden} owner={isOwner(user.email)} />
        <QuickCapture />
        <LazyShellExtras
          hasUnseenChangelog={unseenChangelog(lastSeenChangelog).length > 0}
          lastSeenChangelog={lastSeenChangelog}
          onboardingDone={onboardingDone}
        />
        <GlobalShortcuts hidden={hidden} />
      </AppDialogProvider>
    </AccountPreferences>
  );
}
