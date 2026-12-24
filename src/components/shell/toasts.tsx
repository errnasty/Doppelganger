"use client";

import { CircleAlert, CircleCheck, Info, LoaderCircle, TriangleAlert } from "lucide-react";
import { Toaster } from "sonner";
import { useTheme } from "@/lib/preferences/react";
import "./toasts.css";

/**
 * The short messages: a pill in the corner, or just above the tab bar on a
 * phone. Every one is shown in full, so an Undo isn't lost under the next. One
 * that leaves by itself is swiped away; one to act on also has a close button
 * (lib/toast.ts).
 */
export function Toasts() {
  const { resolvedTheme } = useTheme();
  return (
    <Toaster
      theme={resolvedTheme}
      expand
      gap={8}
      position="bottom-right"
      swipeDirections={["left", "right", "bottom"]}
      mobileOffset={{ bottom: "calc(4.25rem + env(safe-area-inset-bottom))" }}
      icons={{
        success: <CircleCheck />,
        info: <Info />,
        warning: <TriangleAlert />,
        error: <CircleAlert />,
        loading: <LoaderCircle className="animate-spin" />,
      }}
    />
  );
}
