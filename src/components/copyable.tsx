"use client";

import { useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";

const SAID = { no: "Copy", yes: "Copied", selected: "Selected" } as const;

/** Something to paste elsewhere, with a button that copies it. Where copying is refused, it selects the text to copy by hand. */
export function Copyable({ text }: { text: string }) {
  const [copied, setCopied] = useState<keyof typeof SAID>("no");
  const code = useRef<HTMLElement>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied("yes");
    } catch {
      if (code.current) window.getSelection()?.selectAllChildren(code.current);
      setCopied("selected");
    }
    setTimeout(() => setCopied("no"), 2500);
  }

  return (
    <div className="flex items-center gap-2 rounded-md bg-muted py-1 pl-3 pr-1">
      <code ref={code} className="min-w-0 flex-1 text-sm [overflow-wrap:anywhere]">
        {text}
      </code>
      <Button
        label={SAID[copied]}
        size="sm"
        variant="ghost"
        icon={copied === "yes" ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
        onClick={() => void copy()}
      />
    </div>
  );
}
