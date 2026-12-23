"use client";

import { useState, useTransition } from "react";
import { useConfirm } from "@/components/ui/app-dialogs";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { LoadingButton } from "@/components/ui/loading-button";
import { explainFailure } from "@/lib/problems/browser";
import { toast } from "@/lib/toast";
import { count } from "@/lib/ui/count";
import { changeFeedAddressAction, deleteFeedAction, findFeedAddressAction, syncFeedAction } from "@/modules/mind/actions/feeds";
import { whyNot } from "@/modules/mind/lib/feeds/broken";
import type { NavFeed } from "./feeds-nav";

/** Every feed that couldn't be read last time, why, and what to do about it. */
export function BrokenFeedsDialog({ feeds, open, onOpenChange }: { feeds: NavFeed[]; open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{feeds.length ? `${count(feeds.length, "feed")} not updating` : "Every feed is updating"}</DialogTitle>
          <DialogDescription>
            {feeds.length ? "Articles you already have stay until you unfollow." : "Nothing needs fixing."}
          </DialogDescription>
        </DialogHeader>
        <ul className="divide-y divide-border">
          {feeds.map((feed) => (
            <BrokenFeed key={feed.id} feed={feed} />
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}

function BrokenFeed({ feed }: { feed: NavFeed }) {
  const confirm = useConfirm();
  const [doing, setDoing] = useState<"retry" | "find" | "use" | "leave" | null>(null);
  const [found, setFound] = useState<{ url: string; title: string } | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const { why, passing } = whyNot(feed.lastError ?? "");
  const busy = (what: typeof doing) => pending && doing === what;

  function run(what: NonNullable<typeof doing>, task: () => Promise<string | null>) {
    setDoing(what);
    startTransition(async () => {
      setSaid(await task().catch((err) => explainFailure("Fixing a feed", err)));
    });
  }

  const retry = () =>
    run("retry", async () => {
      const r = await syncFeedAction(feed.id);
      if (r.errored) return `Still not working. ${whyNot(r.error ?? "").why}`;
      toast.success(`${feed.title} is updating again`);
      return null;
    });
  const find = () =>
    run("find", async () => {
      const address = await findFeedAddressAction(feed.id);
      setFound(address);
      return address ? null : "The site doesn't name another feed. You could unfollow it, or look for one like it under Find sites to follow.";
    });
  const use = (url: string) =>
    run("use", async () => {
      const r = await changeFeedAddressAction(feed.id, url);
      if (!r.ok) return r.error;
      toast.success(`${feed.title} is updating again`);
      return null;
    });
  async function leave() {
    const sure = await confirm({
      title: `Unfollow ${feed.title}?`,
      body: "Its articles are deleted too, starred ones included. What you saved to your Directory stays.",
      confirmLabel: "Unfollow",
      destructive: true,
    });
    if (!sure) return;
    run("leave", async () => {
      await deleteFeedAction(feed.id);
      toast.success(`Unfollowed ${feed.title}`);
      return null;
    });
  }

  return (
    <li className="space-y-2 py-3 first:pt-0 last:pb-0">
      <div>
        <p className="text-sm font-medium">{feed.title}</p>
        <p className="text-sm text-muted-foreground">{why}</p>
      </div>
      {found && (
        <div className="space-y-2 rounded-md bg-muted p-3 text-sm">
          <p>
            The site has this one: <span className="font-medium">{found.title}</span>
          </p>
          <p className="break-all text-xs text-muted-foreground">{found.url}</p>
          <LoadingButton size="sm" loading={busy("use")} disabled={pending} onClick={() => use(found.url)}>
            Use this one
          </LoadingButton>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <LoadingButton size="sm" variant="outline" loading={busy("retry")} disabled={pending} onClick={retry}>
          Try again
        </LoadingButton>
        {!passing && !found && (
          <LoadingButton size="sm" variant="outline" loading={busy("find")} loadingText="Looking…" disabled={pending} onClick={find}>
            Look for a new address
          </LoadingButton>
        )}
        <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" disabled={pending} onClick={leave}>
          Unfollow
        </Button>
      </div>
      <p role="status" className="text-sm empty:hidden">
        {said}
      </p>
    </li>
  );
}
