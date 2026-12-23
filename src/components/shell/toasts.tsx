"use client";

import { Toaster } from "sonner";
import { useTheme } from "@/lib/preferences/react";

/** The short messages in the corner, light or dark like the rest. */
export function Toasts() {
  const { resolvedTheme } = useTheme();
  return (
    <Toaster
      theme={resolvedTheme}
      richColors
      closeButton
      position="bottom-right"
      mobileOffset={{ bottom: "calc(4.5rem + env(safe-area-inset-bottom))" }}
    />
  );
}
