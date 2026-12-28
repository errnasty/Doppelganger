"use client";

import { Text } from "@astryxdesign/core/Text";
import { SymbolArt, useSymbolArt } from "./symbol-art";

/**
 * A service's stream running into the logo while it's being connected, and a
 * tick once it's `done`. Only a picture: say in words what is going on as well.
 */
export function Connecting({ service, done = false }: { service: string; done?: boolean }) {
  if (!useSymbolArt()) return null;
  return (
    <div aria-hidden className="flex items-center gap-3 motion-safe:animate-in motion-safe:fade-in">
      <Text weight="semibold">{service}</Text>
      <SymbolArt art={{ kind: "connect", done }} className="h-16 min-w-0 max-w-sm flex-1" />
    </div>
  );
}
