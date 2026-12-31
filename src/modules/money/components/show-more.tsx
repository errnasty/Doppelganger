"use client";

import { Children, useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";

/** A list that starts with its first few rows. Its children are its `li`s. */
export function ShowMore({ first = 5, what, children }: { first?: number; what: string; children: React.ReactNode }) {
  const [all, setAll] = useState(false);
  const rows = Children.toArray(children);
  return (
    <div className="flex flex-col items-start gap-2">
      <Card padding={0} width="100%">
        <ul className="divide-y divide-border">{all ? rows : rows.slice(0, first)}</ul>
      </Card>
      {!all && rows.length > first && <Button label={`Show ${rows.length - first} more ${what}`} variant="ghost" size="sm" onClick={() => setAll(true)} />}
    </div>
  );
}
