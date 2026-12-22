"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { Button } from "@/components/ui/button";

const FeedDiscoveryDialog = dynamic(() => import("./feed-discovery-dialog").then((m) => m.FeedDiscoveryDialog), { ssr: false });

const NONE: string[] = [];

/** The way on from a screen that has nothing to show until a feed is followed. */
export function DiscoverFeedsButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant="brand" onClick={() => setOpen(true)}>
        Find feeds to follow
      </Button>
      {open && <FeedDiscoveryDialog open={open} onOpenChange={setOpen} followedUrls={NONE} />}
    </>
  );
}
