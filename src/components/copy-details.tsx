"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";

export function CopyDetails({ text, label = "Copy details" }: { text: () => string; label?: string }) {
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");
  const Icon = state === "done" ? Check : Copy;
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={() =>
        navigator.clipboard.writeText(text()).then(
          () => setState("done"),
          () => setState("failed"),
        )
      }
    >
      <Icon className="mr-1.5 h-3.5 w-3.5" />
      <span aria-live="polite">{state === "done" ? "Copied" : state === "failed" ? "Couldn't copy" : label}</span>
    </Button>
  );
}
