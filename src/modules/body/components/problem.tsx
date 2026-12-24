"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Activity } from "lucide-react";
import { Screen } from "@/components/screen";

/** Shown in place of a screen whose data couldn't be read. */
export function BodyProblem({ message, close }: { message: string; close?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Screen close={close}>
      <EmptyState
        headingLevel={close === undefined ? 1 : 2}
        title="Body isn't available"
        description={message}
        icon={<Activity className="h-8 w-8" />}
        actions={
          // An installed app has no reload button of its own.
          <Button label="Try again" isLoading={pending} onClick={() => start(() => router.refresh())} />
        }
      />
    </Screen>
  );
}
