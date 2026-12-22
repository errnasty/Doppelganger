"use client";

import { useState, useTransition } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { LoadingButton } from "@/components/ui/loading-button";
import { explainFailure } from "@/lib/problems/browser";
import { toast } from "@/lib/toast";
import { count } from "@/lib/ui/count";
import { addFeedAction } from "@/modules/mind/actions/feeds";
import type { Folder } from "@/modules/mind/db/schema";

export function AddFeedDialog({
  open,
  onOpenChange,
  folders,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  folders: Folder[];
}) {
  const [url, setUrl] = useState("");
  const [folderId, setFolderId] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function reset() {
    setUrl("");
    setFolderId("");
    setError(null);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) reset();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add a feed</DialogTitle>
          <DialogDescription>
            Paste the address of a site&apos;s RSS feed. It often ends in /feed or /rss.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            startTransition(async () => {
              setError(null);
              const result = await addFeedAction({ url, folderId: folderId || null }).catch((err) => ({
                ok: false as const,
                error: explainFailure("Adding a feed", err),
              }));
              if (result.ok) {
                toast.success(`Feed added, with ${count(result.inserted, "article")}`);
                onOpenChange(false);
                reset();
              } else {
                setError(result.error);
              }
            });
          }}
          className="space-y-4"
        >
          <div className="space-y-2">
            <Label htmlFor="feed-url">Feed address</Label>
            <Input
              id="feed-url"
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              autoFocus
              placeholder="example.com/feed"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "feed-url-error" : undefined}
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
            {error && (
              <p id="feed-url-error" role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
          </div>
          {folders.length > 0 && (
            <div className="space-y-2">
              <Label htmlFor="folder">Folder (optional)</Label>
              <select
                id="folder"
                value={folderId}
                onChange={(e) => setFolderId(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-2 py-1 text-base md:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">— None —</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <LoadingButton type="submit" loading={pending} loadingText="Adding…" disabled={!url.trim()}>
              Add feed
            </LoadingButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
