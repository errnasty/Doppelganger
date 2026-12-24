"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

/**
 * For a page that shows what it could load: says that some of it is missing, so
 * a zero isn't read as a real zero. Stays until dismissed or the page is left.
 */
export function LoadNotice({ code }: { code: string | null }) {
  const router = useRouter();
  useEffect(() => {
    if (!code) return;
    const id = toast.error("Some of this page couldn't be loaded", {
      id: `load-${code}`,
      description: `What's missing may show as empty or zero. Reference ${code}.`,
      duration: Infinity,
      closeButton: true,
      action: { label: "Try again", onClick: () => router.refresh() },
    });
    return () => void toast.dismiss(id);
  }, [code, router]);
  return null;
}
