"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { Screen } from "@/components/screen";
import { Connecting } from "@/components/symbols/connecting";
import { explainFailure } from "@/lib/problems/browser";
import { finishMoomoo } from "@/modules/money/actions";

/** Where moomoo sends the person back to. Finishes the sign-in, then goes on to Investments. */
export function MoomooReturn({ state, code }: { state: string; code: string | null }) {
  const router = useRouter();
  const started = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    // A code works once.
    if (started.current) return;
    started.current = true;
    finishMoomoo({ state, code })
      .catch((err) => ({ ok: false as const, error: explainFailure("Finishing the moomoo sign-in", err) }))
      .then((result) => {
        if (!result.ok) return setError(result.error);
        setConnected(true);
        router.replace("/money/investments");
      });
  }, [state, code, router]);
  return (
    <Screen>
      <Heading level={1}>Connecting moomoo</Heading>
      <div role="status">{!error && <Text color="secondary">Finishing the sign-in…</Text>}</div>
      {!error && <Connecting service="moomoo" done={connected} />}
      {error && (
        <>
          <Banner status="error" title={error} />
          <div>
            <Button label="Back to Investments" href="/money/investments" />
          </div>
        </>
      )}
    </Screen>
  );
}
