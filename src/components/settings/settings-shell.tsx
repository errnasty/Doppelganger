"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { RotateCcw, Search } from "lucide-react";
import { TextInput } from "@astryxdesign/core/TextInput";
import { BackLink } from "@/components/back-link";
import type { TabId } from "@/components/shell/nav";
import { useKeepInView } from "@/components/shell/use-keep-in-view";
import { Hint } from "@/components/start/hint";
import { Button } from "@/components/ui/button";
import { useAllPreferences } from "@/lib/preferences/react";
import { DEFAULTS, SECTION_IDS, type SectionId } from "@/lib/preferences/schema";
import { cn } from "@/lib/utils";
import * as look from "./appearance";
import * as layout from "./arrange";
import { DataSetting, FileSetting, resetWithUndo, ResetSetting } from "./backup";
import { findSettings, SECTIONS, SETTING_IDS, SETTINGS, type SettingId, type SettingsSection } from "./catalog";
import { KeysSetting } from "./keys";
import { LookPreview, ReadingPreview } from "./preview";

/** The parts that come from the server, or belong to a module. */
type ServerPart = "people" | "admin" | "shared" | "model" | "memory" | "reread" | "study" | "usage" | "cost" | "reminder" | "profile" | "password" | "sign-out" | "delete" | "feedback" | "guide" | "connections" | "problems";
type OwnPart = Exclude<SettingId, ServerPart>;

const OWN: Record<OwnPart, React.ComponentType<{ unavailable: readonly TabId[] }>> = {
  looks: look.Looks,
  mode: look.ModeSetting,
  palette: look.PaletteSetting,
  accent: look.AccentSetting,
  "tab-colours": look.TabColoursSetting,
  contrast: look.ContrastSetting,
  density: look.DensitySetting,
  corners: look.CornersSetting,
  surface: look.SurfaceSetting,
  "text-size": look.TextSizeSetting,
  "ui-font": look.UiFontSetting,
  "heading-font": look.HeadingFontSetting,
  motion: look.MotionSetting,
  "symbol-art": look.SymbolArtSetting,
  "reading-font": look.ReadingFontSetting,
  "reading-size": look.ReadingSizeSetting,
  "reading-leading": look.LeadingSetting,
  paper: look.PaperSetting,
  "group-stories": look.GroupStoriesSetting,
  "mark-read": look.MarkReadSetting,
  start: layout.StartSetting,
  tabs: layout.TabsSetting,
  "tab-labels": layout.TabLabelsSetting,
  screens: layout.ScreensSetting,
  sidebar: layout.SidebarSetting,
  "sidebar-width": layout.SidebarWidthSetting,
  "world-index": layout.WorldIndexSetting,
  "list-compact": layout.CompactSetting,
  "list-details": layout.ListDetailsSetting,
  "home-sections": layout.HomeSetting,
  "home-shortcuts": layout.HomeShortcutsSetting,
  keys: KeysSetting,
  data: DataSetting,
  file: FileSetting,
  reset: ResetSetting,
};

const PREVIEWS: Partial<Record<SettingsSection, React.ComponentType>> = { appearance: LookPreview, reading: ReadingPreview };
const isPreference = (id: SettingsSection): id is SectionId => SECTION_IDS.includes(id as SectionId);

export function SettingsShell({
  email,
  parts,
  unavailable,
}: {
  email: string;
  parts: Record<ServerPart, React.ReactNode>;
  unavailable: readonly TabId[];
}) {
  const params = useSearchParams();
  const [query, setQuery] = useState("");
  const target = params.get("setting") as SettingId | null;
  const section = SECTIONS.find((s) => s.id === params.get("section"))?.id ?? "appearance";
  const page = useRef<HTMLDivElement>(null);

  const part = (id: SettingId): React.ReactNode => {
    if (id in parts) return parts[id as ServerPart];
    const Own = OWN[id as OwnPart];
    return <Own unavailable={unavailable} />;
  };
  // A part this server or account has nothing for takes no room.
  const all = SETTING_IDS.filter((id) => part(id));
  const sections = SECTIONS.filter((s) => all.some((id) => SETTINGS[id].section === s.id));

  function open(next: SettingsSection) {
    setQuery("");
    // Straight into the address: everything is on the page already.
    window.history.replaceState(null, "", `/settings?section=${next}`);
    page.current?.scrollTo({ top: 0 });
  }

  // From the search window, or an older link such as /settings#reminder.
  useEffect(() => {
    const old = window.location.hash.slice(1);
    if (!target && old in SETTINGS) {
      window.history.replaceState(null, "", `/settings?section=${SETTINGS[old as SettingId].section}&setting=${old}`);
      return;
    }
    if (!target) return;
    setQuery("");
    const row = document.getElementById(`setting-${target}`);
    // A long one starts at the top, where its name is.
    row?.scrollIntoView({ block: row.offsetHeight > window.innerHeight / 3 ? "start" : "center" });
    row?.focus({ preventScroll: true });
  }, [target]);

  const found = query.trim() ? findSettings(query).filter((id) => all.includes(id)) : null;
  const strip = useKeepInView<HTMLElement>(section);

  return (
    <div ref={page} className="h-full overflow-y-auto">
      <div className="mx-auto max-w-6xl px-5 py-6 lg:px-10 lg:py-10">
        <BackLink className="mb-3" />
        <header className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <h1 className="editorial-display text-3xl lg:text-4xl">Settings</h1>
            <p className="mt-1 truncate text-sm text-muted-foreground">{email}</p>
          </div>
          <div className="w-full sm:w-72">
            <TextInput
              type="search"
              label="Search settings"
              isLabelHidden
              placeholder="Search settings"
              startIcon={<Search aria-hidden className="h-4 w-4" />}
              hasClear
              size="lg"
              width="100%"
              value={query}
              onChange={setQuery}
            />
          </div>
        </header>

        <div className="lg:grid lg:grid-cols-[11rem_minmax(0,1fr)] lg:gap-10">
          <nav
            ref={strip}
            aria-label="Settings sections"
            className="sticky top-0 z-10 -mx-5 flex gap-1 overflow-x-auto bg-background px-5 py-2 [scrollbar-width:none] lg:top-6 lg:mx-0 lg:flex-col lg:self-start lg:px-0 lg:py-0"
          >
            {sections.map((s) => {
              const on = !found && s.id === section;
              return (
                <button
                  key={s.id}
                  type="button"
                  aria-current={on ? "true" : undefined}
                  onClick={() => open(s.id)}
                  className={cn(
                    "shrink-0 rounded-md px-3 py-1.5 text-left text-sm transition-colors [@media(pointer:coarse)]:min-h-10",
                    on ? "bg-accent font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {s.label}
                </button>
              );
            })}
          </nav>

          {found ? (
            <div className="mt-2 max-w-2xl lg:mt-0">
              <p role="status" className="text-sm text-muted-foreground">
                {found.length ? `${found.length} ${found.length === 1 ? "setting" : "settings"} found` : `Nothing here matches “${query.trim()}”. Try another word, such as “font” or “menu”.`}
              </p>
              {sections
                .filter((s) => found.some((id) => SETTINGS[id].section === s.id))
                .map((s) => (
                  <section key={s.id} aria-label={s.label} className="mt-6">
                    <h2 className="editorial-display text-xl">{s.label}</h2>
                    <Parts ids={found.filter((id) => SETTINGS[id].section === s.id)} part={part} />
                  </section>
                ))}
            </div>
          ) : (
            <Section key={section} id={section} ids={all.filter((id) => SETTINGS[id].section === section)} part={part} />
          )}
        </div>
      </div>
    </div>
  );
}

function Parts({ ids, part }: { ids: SettingId[]; part: (id: SettingId) => React.ReactNode }) {
  return (
    <div className="divide-y divide-border">
      {ids.map((id) => (
        <div key={id} id={`setting-${id}`} tabIndex={-1} className="scroll-mt-20 group/setting scroll-mt-20 outline-none">
          <div className="-mx-3 rounded-lg px-3 transition-colors group-focus/setting:bg-accent">{part(id)}</div>
        </div>
      ))}
    </div>
  );
}

function Section({ id, ids, part }: { id: SettingsSection; ids: SettingId[]; part: (id: SettingId) => React.ReactNode }) {
  const { label, about } = SECTIONS.find((s) => s.id === id)!;
  const preferences = useAllPreferences();
  const Preview = PREVIEWS[id];
  return (
    <section aria-label={label} className={cn("mt-4 motion-safe:animate-appear lg:mt-0", Preview && "xl:grid xl:grid-cols-[minmax(0,1fr)_15rem] xl:gap-8")}>
      <div className="min-w-0 max-w-2xl">
        <div className="flex items-start justify-between gap-4 pb-2">
          <div>
            <h2 className="editorial-display text-2xl">{label}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{about}</p>
          </div>
          {isPreference(id) && (
            <Button
              size="sm"
              variant="ghost"
              className="-mr-3 shrink-0"
              disabled={JSON.stringify(preferences[id]) === JSON.stringify(DEFAULTS[id])}
              onClick={() => resetWithUndo(id, `${label} is back to its defaults`)}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </Button>
          )}
        </div>
        {/* On a narrow screen the page itself shows a new look; how an article reads it can't. */}
        {id === "reading" && (
          <div className="my-2 xl:hidden">
            <ReadingPreview />
          </div>
        )}
        {id === "appearance" && <Hint id="looks" className="mt-2" />}
        <Parts ids={ids} part={part} />
      </div>
      {Preview && (
        <div className="max-xl:hidden xl:sticky xl:top-6 xl:self-start">
          <Preview />
        </div>
      )}
    </section>
  );
}
