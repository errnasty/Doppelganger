"use client";

import { Check } from "lucide-react";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Selector } from "@astryxdesign/core/Selector";
import { Slider } from "@astryxdesign/core/Slider";
import { Switch } from "@astryxdesign/core/Switch";
import { Button } from "@/components/ui/button";
import { FONT_STACKS } from "@/lib/preferences/look";
import {
  ACCENTS,
  CORNER_CHOICES,
  DENSITY_CHOICES,
  HEADING_FONT_CHOICES,
  LOOKS,
  matchesLook,
  MODE_CHOICES,
  PALETTE_CHOICES,
  PAPER_CHOICES,
  READING_FONT_CHOICES,
  SURFACE_CHOICES,
  UI_FONT_CHOICES,
} from "@/lib/preferences/options";
import { usePreferences } from "@/lib/preferences/react";
import { RANGES, type PaletteId, type Preferences } from "@/lib/preferences/schema";
import { setPreferences } from "@/lib/preferences/store";
import { cn } from "@/lib/utils";
import { SETTINGS } from "./catalog";
import { Setting } from "./row";

type Appearance = Preferences["appearance"];
type Reading = Preferences["reading"];
const set = (patch: Partial<Appearance>) => setPreferences("appearance", patch);
const read = (patch: Partial<Reading>) => setPreferences("reading", patch);
const percent = (n: number) => `${n}%`;

function Choice<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { id: T; label: string }[];
  value: T;
  onChange: (id: T) => void;
}) {
  return (
    <SegmentedControl label={label} size="sm" value={value} onChange={(id) => onChange(id as T)}>
      {options.map((o) => (
        <SegmentedControlItem key={o.id} value={o.id} label={o.label} />
      ))}
    </SegmentedControl>
  );
}

function FontChoice<T extends string>({
  label,
  options,
  stacks,
  value,
  onChange,
}: {
  label: string;
  options: { id: T; label: string }[];
  stacks: Record<T, string>;
  value: T;
  onChange: (id: T) => void;
}) {
  const inItself = (o: { value: string; label?: string }) => <span style={{ fontFamily: stacks[o.value as T] }}>{o.label}</span>;
  return (
    <Selector
      label={label}
      isLabelHidden
      width={220}
      options={options.map((o) => ({ value: o.id, label: o.label }))}
      value={value}
      onChange={(id) => onChange(id as T)}
      renderOption={inItself}
      renderValue={inItself}
    />
  );
}

/** A palette drawn in its own colours, whatever the app is in. */
function Swatch({ id }: { id: PaletteId }) {
  return (
    <span
      data-palette={id}
      aria-hidden
      className="flex h-12 items-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-foreground"
    >
      <span className="editorial-display text-lg leading-none">Aa</span>
      <span className="ml-auto h-4 w-4 shrink-0 rounded-full bg-muted-foreground/40 sm:hidden" />
      <span className="h-4 w-4 shrink-0 rounded-full bg-brand sm:ml-auto" />
    </span>
  );
}

const tile = (on: boolean) =>
  cn("rounded-lg border p-2 text-left text-xs transition-colors", on ? "border-transparent font-semibold ring-2 ring-brand" : "border-border hover:bg-accent");

export function Looks() {
  const appearance = usePreferences("appearance");
  return (
    <Setting id="looks" wide>
      <div data-tour="looks" className="grid scroll-mt-20 grid-cols-2 gap-2 sm:grid-cols-5">
        {LOOKS.map(({ id, label, look }) => {
          const on = matchesLook(appearance, look);
          return (
            <button key={id} type="button" aria-pressed={on} onClick={() => set(look)} className={tile(on)}>
              <Swatch id={look.palette} />
              <span className="mt-1.5 block">{label}</span>
            </button>
          );
        })}
      </div>
    </Setting>
  );
}

export function ModeSetting() {
  const { mode } = usePreferences("appearance");
  return (
    <Setting id="mode">
      <Choice label={SETTINGS.mode.title} options={MODE_CHOICES} value={mode} onChange={(mode) => set({ mode })} />
    </Setting>
  );
}

export function PaletteSetting() {
  const { palette } = usePreferences("appearance");
  return (
    <Setting id="palette" wide>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {PALETTE_CHOICES.map((p) => (
          <button key={p.id} type="button" aria-pressed={palette === p.id} onClick={() => set({ palette: p.id })} className={tile(palette === p.id)}>
            <Swatch id={p.id} />
            <span className="mt-1.5 block">{p.label}</span>
          </button>
        ))}
      </div>
    </Setting>
  );
}

export function AccentSetting() {
  const { accent } = usePreferences("appearance");
  const own = accent !== null && !ACCENTS.some((a) => a.hex === accent);
  return (
    <Setting id="accent" wide>
      <div className="flex flex-wrap items-center gap-2.5">
        <Button type="button" size="sm" variant={accent === null ? "secondary" : "outline"} aria-pressed={accent === null} onClick={() => set({ accent: null })}>
          From the colours
        </Button>
        {ACCENTS.map((a) => (
          <button
            key={a.hex}
            type="button"
            aria-label={a.label}
            title={a.label}
            aria-pressed={accent === a.hex}
            onClick={() => set({ accent: a.hex })}
            style={{ backgroundColor: a.hex }}
            className={cn(
              "tap-area flex h-7 w-7 items-center justify-center rounded-full text-white",
              accent === a.hex && "ring-2 ring-foreground ring-offset-2 ring-offset-background",
            )}
          >
            {accent === a.hex && <Check aria-hidden className="h-4 w-4" />}
          </button>
        ))}
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <input
            type="color"
            value={accent ?? "#1d4ed8"}
            onChange={(e) => set({ accent: e.target.value })}
            className={cn("h-8 w-10 cursor-pointer rounded border border-border bg-background p-0.5", own && "ring-2 ring-foreground")}
          />
          Your own
        </label>
      </div>
    </Setting>
  );
}

export function TabColoursSetting() {
  const { tabColours } = usePreferences("appearance");
  return (
    <Setting id="tab-colours">
      <Switch label={SETTINGS["tab-colours"].title} isLabelHidden value={tabColours} onChange={(tabColours) => set({ tabColours })} />
    </Setting>
  );
}

export function ContrastSetting() {
  const { highContrast } = usePreferences("appearance");
  return (
    <Setting id="contrast">
      <Switch label={SETTINGS.contrast.title} isLabelHidden value={highContrast} onChange={(highContrast) => set({ highContrast })} />
    </Setting>
  );
}

export function DensitySetting() {
  const { density } = usePreferences("appearance");
  return (
    <Setting id="density">
      <Choice label={SETTINGS.density.title} options={DENSITY_CHOICES} value={density} onChange={(density) => set({ density })} />
    </Setting>
  );
}

export function CornersSetting() {
  const { corners } = usePreferences("appearance");
  return (
    <Setting id="corners">
      <Choice label={SETTINGS.corners.title} options={CORNER_CHOICES} value={corners} onChange={(corners) => set({ corners })} />
    </Setting>
  );
}

export function SurfaceSetting() {
  const { surface } = usePreferences("appearance");
  return (
    <Setting id="surface">
      <Choice label={SETTINGS.surface.title} options={SURFACE_CHOICES} value={surface} onChange={(surface) => set({ surface })} />
    </Setting>
  );
}

export function TextSizeSetting() {
  const { textSize } = usePreferences("appearance");
  return (
    <Setting id="text-size">
      <Slider
        label={SETTINGS["text-size"].title}
        isLabelHidden
        width={220}
        valueDisplay="text"
        formatValue={percent}
        {...RANGES.textSize}
        value={textSize}
        onChange={(textSize: number) => set({ textSize })}
      />
    </Setting>
  );
}

export function UiFontSetting() {
  const { uiFont } = usePreferences("appearance");
  return (
    <Setting id="ui-font">
      <FontChoice label={SETTINGS["ui-font"].title} options={UI_FONT_CHOICES} stacks={FONT_STACKS.ui} value={uiFont} onChange={(uiFont) => set({ uiFont })} />
    </Setting>
  );
}

export function HeadingFontSetting() {
  const { headingFont } = usePreferences("appearance");
  return (
    <Setting id="heading-font">
      <Choice label={SETTINGS["heading-font"].title} options={HEADING_FONT_CHOICES} value={headingFont} onChange={(headingFont) => set({ headingFont })} />
    </Setting>
  );
}

export function MotionSetting() {
  const { reduceMotion } = usePreferences("appearance");
  return (
    <Setting id="motion">
      <Switch label={SETTINGS.motion.title} isLabelHidden value={reduceMotion} onChange={(reduceMotion) => set({ reduceMotion })} />
    </Setting>
  );
}

export function SymbolArtSetting() {
  const { symbolArt } = usePreferences("appearance");
  return (
    <Setting id="symbol-art">
      <Switch label={SETTINGS["symbol-art"].title} isLabelHidden value={symbolArt} onChange={(symbolArt) => set({ symbolArt })} />
    </Setting>
  );
}

export function ReadingFontSetting() {
  const { font } = usePreferences("reading");
  return (
    <Setting id="reading-font">
      <FontChoice label={SETTINGS["reading-font"].title} options={READING_FONT_CHOICES} stacks={FONT_STACKS.reading} value={font} onChange={(font) => read({ font })} />
    </Setting>
  );
}

export function ReadingSizeSetting() {
  const { size } = usePreferences("reading");
  return (
    <Setting id="reading-size">
      <Slider
        label={SETTINGS["reading-size"].title}
        isLabelHidden
        width={220}
        valueDisplay="text"
        formatValue={percent}
        {...RANGES.readingSize}
        value={size}
        onChange={(size: number) => read({ size })}
      />
    </Setting>
  );
}

export function LeadingSetting() {
  const { leading } = usePreferences("reading");
  return (
    <Setting id="reading-leading">
      <Slider
        label={SETTINGS["reading-leading"].title}
        isLabelHidden
        width={220}
        valueDisplay="text"
        formatValue={percent}
        {...RANGES.readingLeading}
        value={leading}
        onChange={(leading: number) => read({ leading })}
      />
    </Setting>
  );
}

export function PaperSetting() {
  const { paper } = usePreferences("reading");
  return (
    <Setting id="paper">
      <Choice label={SETTINGS.paper.title} options={PAPER_CHOICES} value={paper} onChange={(paper) => read({ paper })} />
    </Setting>
  );
}

export function GroupStoriesSetting() {
  const { groupStories } = usePreferences("reading");
  return (
    <Setting id="group-stories">
      <Switch label={SETTINGS["group-stories"].title} isLabelHidden value={groupStories} onChange={(groupStories) => read({ groupStories })} />
    </Setting>
  );
}

export function MarkReadSetting() {
  const { markReadOnScroll } = usePreferences("reading");
  return (
    <Setting id="mark-read">
      <Switch label={SETTINGS["mark-read"].title} isLabelHidden value={markReadOnScroll} onChange={(markReadOnScroll) => read({ markReadOnScroll })} />
    </Setting>
  );
}
