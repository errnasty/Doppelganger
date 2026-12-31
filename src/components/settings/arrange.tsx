"use client";

import { createReorderable, List, ListItem } from "@astryxdesign/core";
import { Selector } from "@astryxdesign/core/Selector";
import { Slider } from "@astryxdesign/core/Slider";
import { Switch } from "@astryxdesign/core/Switch";
import { Checkbox } from "@/components/ui/checkbox";
import { HOME_SHORTCUTS, homeChoices, homeShortcuts } from "@/components/shell/home-shortcuts";
import { MENU_SCREENS, START_SCREENS } from "@/components/shell/menu";
import { TABS, type TabId } from "@/components/shell/nav";
import { isOnHome, putOnHome } from "@/lib/preferences/home";
import { HOME_CHOICES } from "@/lib/preferences/options";
import { usePreferences } from "@/lib/preferences/react";
import { MOST_SHORTCUTS, RANGES, type Preferences } from "@/lib/preferences/schema";
import { setPreferences } from "@/lib/preferences/store";
import { SETTINGS, type SettingId } from "./catalog";
import { moved } from "./moved";
import { Setting } from "./row";

type Layout = Preferences["layout"];
const set = (patch: Partial<Layout>) => setPreferences("layout", patch);
const toggled = <T,>(list: readonly T[], id: T, on: boolean) => (on ? [...list, id] : list.filter((x) => x !== id));

/** Things to put in order and, given `hidden`, to switch on or off. The handle drags, or moves with the arrow keys once pressed. */
function Arrangement<T extends string>({
  label,
  items,
  hidden,
  fixed,
  onOrder,
  onHidden,
}: {
  label: string;
  items: { id: T; label: string; about?: string }[];
  hidden?: readonly T[];
  /** One that can move but not be switched off. */
  fixed?: T;
  onOrder: (order: T[]) => void;
  onHidden?: (id: T, hidden: boolean) => void;
}) {
  const reorderable = createReorderable({
    onReorder: ({ key, to }) => onOrder(moved(items.map((i) => i.id), key as T, to)),
  });
  return (
    <List aria-label={label} hasDividers reorderable={reorderable}>
      {items.map((item) => (
        <ListItem
          key={item.id}
          itemKey={item.id}
          label={item.label}
          description={item.id === fixed ? "Always shown" : item.about}
          endContent={
            item.id === fixed || !hidden ? undefined : (
              <span className="flex pr-2">
                <Switch
                  label={`Show ${item.label}`}
                  isLabelHidden
                  value={!hidden.includes(item.id)}
                  onChange={(on) => onHidden?.(item.id, !on)}
                />
              </span>
            )
          }
        />
      ))}
    </List>
  );
}

/** A yes-or-no setting of the layout, in a row of its own. */
function Flag({ id, field }: { id: SettingId; field: "tabLabels" | "sidebarCollapsed" | "compactLists" | "worldIndex" }) {
  const layout = usePreferences("layout");
  return (
    <Setting id={id}>
      <Switch label={SETTINGS[id].title} isLabelHidden value={layout[field]} onChange={(on) => set({ [field]: on })} />
    </Setting>
  );
}

export const TabLabelsSetting = () => <Flag id="tab-labels" field="tabLabels" />;
export const SidebarSetting = () => <Flag id="sidebar" field="sidebarCollapsed" />;
export const WorldIndexSetting = () => <Flag id="world-index" field="worldIndex" />;
export const CompactSetting = () => <Flag id="list-compact" field="compactLists" />;

export function StartSetting({ unavailable }: { unavailable: readonly TabId[] }) {
  const { start } = usePreferences("layout");
  const options = START_SCREENS.filter((s) => !unavailable.includes(s.tab));
  return (
    <Setting id="start">
      <Selector
        label={SETTINGS.start.title}
        isLabelHidden
        width={220}
        options={options.map((s) => ({ value: s.href, label: s.label }))}
        value={options.some((s) => s.href === start) ? start : "/home"}
        onChange={(start) => set({ start })}
      />
    </Setting>
  );
}

export function TabsSetting({ unavailable }: { unavailable: readonly TabId[] }) {
  const { tabOrder, hiddenTabs } = usePreferences("layout");
  const items = tabOrder.filter((id) => !unavailable.includes(id)).map((id) => ({ id, label: TABS.find((t) => t.id === id)!.label }));
  return (
    <Setting id="tabs" wide>
      <Arrangement
        label={SETTINGS.tabs.title}
        items={items}
        hidden={hiddenTabs}
        fixed="home"
        onOrder={(order) => set({ tabOrder: order })}
        onHidden={(id, gone) => set({ hiddenTabs: toggled(hiddenTabs, id, gone) })}
      />
    </Setting>
  );
}

export function ScreensSetting({ unavailable }: { unavailable: readonly TabId[] }) {
  const { hiddenScreens } = usePreferences("layout");
  return (
    <Setting id="screens" wide>
      <div className="grid gap-x-8 gap-y-5 sm:grid-cols-3">
        {TABS.filter((t) => t.sections && !unavailable.includes(t.id)).map((tab) => {
          const screens = MENU_SCREENS.filter((s) => s.tab === tab.id);
          const left = screens.filter((s) => !hiddenScreens.includes(s.href));
          return (
            <fieldset key={tab.id}>
              <legend className="mb-1 text-xs text-muted-foreground">{tab.label}</legend>
              {screens.map((s) => (
                <label key={s.href} className="flex min-h-9 items-center gap-2.5 text-sm">
                  <Checkbox
                    checked={left.includes(s)}
                    // A tab needs somewhere to go.
                    disabled={left.length === 1 && left[0] === s}
                    onCheckedChange={(on) => set({ hiddenScreens: toggled(hiddenScreens, s.href, on !== true) })}
                  />
                  {s.label}
                </label>
              ))}
            </fieldset>
          );
        })}
      </div>
    </Setting>
  );
}

export function SidebarWidthSetting() {
  const { sidebarWidth, sidebarCollapsed } = usePreferences("layout");
  return (
    <Setting id="sidebar-width">
      <Slider
        label={SETTINGS["sidebar-width"].title}
        isLabelHidden
        width={220}
        isDisabled={sidebarCollapsed}
        valueDisplay="text"
        formatValue={(n) => `${n} px`}
        {...RANGES.sidebarWidth}
        value={sidebarWidth}
        onChange={(sidebarWidth: number) => set({ sidebarWidth })}
      />
    </Setting>
  );
}

const DETAILS = [
  { field: "listExcerpts", label: "First lines" },
  { field: "listImages", label: "Picture" },
  { field: "listTags", label: "Tags" },
] as const;

export function ListDetailsSetting() {
  const layout = usePreferences("layout");
  return (
    <Setting id="list-details">
      <div className="flex flex-wrap gap-x-5">
        {DETAILS.map((d) => (
          <label key={d.field} className="flex min-h-9 items-center gap-2 text-sm">
            <Checkbox checked={layout[d.field]} disabled={layout.compactLists} onCheckedChange={(on) => set({ [d.field]: on === true })} />
            {d.label}
          </label>
        ))}
      </div>
    </Setting>
  );
}

type Only = { unavailable: readonly TabId[] };

export function HomeSetting({ unavailable }: Only) {
  const home = usePreferences("home");
  return (
    <Setting id="home-sections" wide>
      <Arrangement
        label={SETTINGS["home-sections"].title}
        items={homeChoices(home.order, unavailable).map((id) => ({ id, ...HOME_CHOICES[id] }))}
        hidden={home.order.filter((id) => !isOnHome(home, id))}
        onOrder={(order) => setPreferences("home", { order })}
        onHidden={(id, gone) => setPreferences("home", putOnHome(home, id, !gone))}
      />
    </Setting>
  );
}

export function HomeShortcutsSetting({ unavailable }: Only) {
  const home = usePreferences("home");
  const chosen = homeShortcuts(home.shortcuts, unavailable);
  const full = home.shortcuts.length >= MOST_SHORTCUTS;
  function choose(id: string, on: boolean) {
    const shortcuts = toggled(home.shortcuts, id, on);
    // Picking the first ones is what puts them on Home; there's no second switch to find.
    setPreferences("home", { shortcuts, ...(on && !isOnHome(home, "shortcuts") && putOnHome(home, "shortcuts", true)) });
  }
  return (
    <Setting id="home-shortcuts" wide>
      <div className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3">
        {TABS.filter((t) => !unavailable.includes(t.id)).map((tab) => (
          <fieldset key={tab.id}>
            <legend className="mb-1 text-xs text-muted-foreground">{tab.label}</legend>
            {HOME_SHORTCUTS.filter((s) => s.tab === tab.id).map((s) => {
              const on = home.shortcuts.includes(s.id);
              return (
                <label key={s.id} className="flex min-h-9 items-center gap-2.5 text-sm">
                  <Checkbox checked={on} disabled={full && !on} onCheckedChange={(now) => choose(s.id, now === true)} />
                  {s.label}
                </label>
              );
            })}
          </fieldset>
        ))}
      </div>
      {chosen.length > 1 && (
        <div>
          <p className="mb-1 text-xs text-muted-foreground">Their order</p>
          <Arrangement label="Order of the shortcuts" items={chosen} onOrder={(shortcuts) => setPreferences("home", { shortcuts })} />
        </div>
      )}
    </Setting>
  );
}
