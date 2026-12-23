"use client";

import { ChevronRight } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { useSave } from "@/components/use-save";
import { hideSetupList } from "@/modules/home/actions";

export type SetupItem = { id: string; label: string; time: string; href: string; done: boolean };

/** What's left to connect, and nothing that's done: Home has more to say below it. */
export function SetupList({ items }: { items: SetupItem[] }) {
  const { pending, save } = useSave();
  const left = items.filter((i) => !i.done);
  if (!left.length) return null;
  return (
    <Card padding={4}>
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <Heading level={2}>Still to set up</Heading>
          <Button label="Hide" variant="ghost" size="sm" className="-mr-3" isDisabled={pending} onClick={() => save(hideSetupList)} />
        </div>
        <ul className="flex flex-col">
          {left.map((i) => (
            <li key={i.id} className="relative flex min-h-11 items-center gap-3 py-1">
              <span className="flex-1">
                <Link href={i.href} color="inherit" className="after:absolute after:inset-0">
                  {i.label}
                </Link>
              </span>
              <Text type="supporting" color="secondary">
                {i.time}
              </Text>
              <ChevronRight aria-hidden className="h-4 w-4 text-muted-foreground" />
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}
