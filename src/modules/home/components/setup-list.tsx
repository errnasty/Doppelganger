"use client";

import { Check, ChevronRight } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { useSave } from "@/components/use-save";
import { hideSetupList } from "@/modules/home/actions";

export type SetupItem = { id: string; label: string; time: string; href: string; done: boolean };

/** What's left to connect. Gone once it's all done, or when hidden. */
export function SetupList({ items }: { items: SetupItem[] }) {
  const { pending, save } = useSave();
  if (items.every((i) => i.done)) return null;
  return (
    <Card padding={4}>
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <Heading level={2}>Still to set up</Heading>
          <Button label="Hide" variant="ghost" size="sm" isDisabled={pending} onClick={() => save(hideSetupList)} />
        </div>
        <ul className="flex flex-col">
          {items.map((i) => (
            <li key={i.id} className="relative flex min-h-10 items-center gap-3">
              <span aria-hidden className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-border">
                {i.done && <Check className="h-3 w-3" />}
              </span>
              {i.done ? (
                <Text color="secondary">
                  {i.label}
                  <span className="sr-only"> (done)</span>
                </Text>
              ) : (
                <>
                  <span className="flex-1">
                    <Link href={i.href} color="inherit" className="after:absolute after:inset-0">
                      {i.label}
                    </Link>
                  </span>
                  <Text type="supporting" color="secondary">
                    {i.time}
                  </Text>
                  <ChevronRight aria-hidden className="h-4 w-4 text-muted-foreground" />
                </>
              )}
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}
