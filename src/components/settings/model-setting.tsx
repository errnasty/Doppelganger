"use client";

import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { CHAT_MODELS, DEFAULT_CHAT_MODEL } from "@/lib/ai/models";
import { ASK_MODEL_KEY, getScopedItem, setScopedItem } from "@/lib/settings";
import { updateUserSettingsAction } from "@/lib/settings/actions";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { Setting } from "./row";

const known = (id: string | null) => (id && CHAT_MODELS.some((m) => m.id === id) ? id : null);

export function ModelSetting({ saved }: { saved: string | null }) {
  const [model, setModel] = useState(known(saved) ?? DEFAULT_CHAT_MODEL);

  // The account's choice wins, since work in the background uses it too. One
  // made before accounts kept it is moved there.
  useEffect(() => {
    const here = known(getScopedItem(ASK_MODEL_KEY));
    if (known(saved)) {
      if (here !== saved) setScopedItem(ASK_MODEL_KEY, saved!);
    } else if (here) {
      setModel(here);
      void updateUserSettingsAction({ aiModel: here }).catch(() => {});
    }
  }, [saved]);

  function choose(id: string) {
    setModel(id);
    // Ask reads this one with every question, so it counts at once.
    setScopedItem(ASK_MODEL_KEY, id);
    updateUserSettingsAction({ aiModel: id }).catch((err) => toast.failure(err, "Couldn't save your AI model"));
  }

  return (
    <Setting id="model">
      <div className="flex flex-col gap-1 sm:items-end">
        {CHAT_MODELS.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => choose(m.id)}
            aria-pressed={model === m.id}
            className={cn(
              "flex items-center gap-2 rounded px-2 py-1 text-left text-note transition-colors [@media(pointer:coarse)]:min-h-10 max-sm:pl-0",
              model === m.id ? "font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Check aria-hidden className={cn("h-3.5 w-3.5 shrink-0 text-brand", model !== m.id && "invisible")} />
            {m.label}
          </button>
        ))}
      </div>
    </Setting>
  );
}
