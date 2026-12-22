"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";

/** Something to paste elsewhere, with a button that copies it. */
export function Copyable({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center gap-2 rounded-md bg-muted py-1 pl-3 pr-1">
      <code className="min-w-0 flex-1 text-sm [overflow-wrap:anywhere]">{text}</code>
      <Button
        label={copied ? "Copied" : "Copy"}
        size="sm"
        variant="ghost"
        icon={copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
        onClick={() => {
          navigator.clipboard.writeText(text).then(
            () => setCopied(true),
            () => {},
          );
        }}
      />
    </div>
  );
}
