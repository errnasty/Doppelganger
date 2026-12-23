"use client";

import { useRef } from "react";
import { Download, RotateCcw, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fromFile, toFile } from "@/lib/preferences/file";
import { useAllPreferences, usePreferencesSync } from "@/lib/preferences/react";
import { DEFAULTS, samePreferences, type Preferences, type SectionId } from "@/lib/preferences/schema";
import { readPreferences, replacePreferences, resetPreferences } from "@/lib/preferences/store";
import { toast } from "@/lib/toast";
import { Setting } from "./row";

/** Says what changed, with a way back to how it was. */
function changedFrom(before: Preferences, message: string) {
  toast.success(message, { duration: 10_000, action: { label: "Undo", onClick: () => replacePreferences(before) } });
}

export function resetWithUndo(section: SectionId | undefined, message: string) {
  const before = readPreferences();
  resetPreferences(section);
  changedFrom(before, message);
}

const SYNC = {
  saved: "Saved to your account, on every device you sign in to.",
  saving: "Saving…",
  offline: "Saved on this device. Your account gets it once you're back online.",
} as const;

export function DataSetting() {
  return (
    <Setting id="data" wide>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" asChild>
          <a href="/api/export/data" download>
            <Download className="h-3.5 w-3.5" />
            Download everything
          </a>
        </Button>
        <Button size="sm" variant="outline" asChild>
          <a href="/api/export/transactions" download>
            <Download className="h-3.5 w-3.5" />
            Transactions for a spreadsheet
          </a>
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        A long history can take a minute. From Body it has every activity and gym session, and a year of daily figures. Of
        uploaded PDFs and ePubs it has the text, not the files.
      </p>
    </Setting>
  );
}

export function FileSetting() {
  const input = useRef<HTMLInputElement>(null);
  const sync = usePreferencesSync();

  function download() {
    const url = URL.createObjectURL(new Blob([toFile(readPreferences())], { type: "application/json" }));
    const link = Object.assign(document.createElement("a"), { href: url, download: "doppelganger-settings.json" });
    link.click();
    URL.revokeObjectURL(url);
  }

  async function upload(file: File) {
    try {
      const next = fromFile(await file.text());
      const before = readPreferences();
      replacePreferences(next);
      changedFrom(before, "Settings imported");
    } catch (err) {
      // Worded for the person already, and nothing the app did wrong.
      toast.warning(err instanceof Error ? err.message : "That file couldn't be read.");
    }
  }

  return (
    <Setting id="file" wide>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={download}>
          <Download className="h-3.5 w-3.5" />
          Export
        </Button>
        <Button size="sm" variant="outline" onClick={() => input.current?.click()}>
          <Upload className="h-3.5 w-3.5" />
          Import
        </Button>
        <input
          ref={input}
          type="file"
          accept=".json,application/json"
          aria-label="Settings file"
          tabIndex={-1}
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0];
            // So that choosing the same file again counts as a change.
            e.target.value = "";
            if (file) void upload(file);
          }}
        />
      </div>
      <p role="status" className="text-xs text-muted-foreground">
        {SYNC[sync]}
      </p>
    </Setting>
  );
}

export function ResetSetting() {
  const untouched = samePreferences(useAllPreferences(), DEFAULTS);
  return (
    <Setting id="reset">
      <Button size="sm" variant="outline" disabled={untouched} onClick={() => resetWithUndo(undefined, "All settings are back to their defaults")}>
        <RotateCcw className="h-3.5 w-3.5" />
        Reset everything
      </Button>
    </Setting>
  );
}
