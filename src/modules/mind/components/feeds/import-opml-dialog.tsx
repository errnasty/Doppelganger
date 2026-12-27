"use client";

import { useRef, useState, useTransition } from "react";
import { Upload } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { importOpmlAction, type OpmlImportResult } from "@/modules/mind/actions/feeds";
import { toast } from "@/lib/toast";

export function ImportOpmlDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<Extract<OpmlImportResult, { ok: true }> | null>(null);
  const [pending, startTransition] = useTransition();

  function submit() {
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    startTransition(async () => {
      try {
        const r = await importOpmlAction(fd);
        if (!r.ok) return void toast.error(r.error);
        setResult(r);
        toast.success(r.feedsAdded === 1 ? "Added 1 site" : `Added ${r.feedsAdded} sites`);
      } catch (err) {
        toast.failure(err, "Couldn't add these sites");
      }
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) {
          setFile(null);
          setResult(null);
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Bring in sites from another reader</DialogTitle>
          <DialogDescription>
            In Feedly, Inoreader or another news reader, look in its settings for <b>Export</b>. It gives you a file ending
            in .opml. Choose that file here, and your sites and folders come across. Ones you already follow are skipped.
          </DialogDescription>
        </DialogHeader>

        {!result && (
          <>
            <input
              ref={inputRef}
              type="file"
              aria-label="File from your other reader"
              accept=".opml,.xml,application/xml,text/xml"
              className="hidden"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="flex w-full flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border bg-card/50 px-6 py-10 text-center transition-colors hover:bg-accent"
            >
              <Upload aria-hidden className="h-7 w-7 text-muted-foreground" />
              <span className="max-w-full break-words text-sm font-medium">{file ? file.name : "Choose the file"}</span>
              {file && <span className="text-xs text-muted-foreground">Choose a different one</span>}
            </button>
          </>
        )}

        {result && (
          <div className="space-y-1 rounded-md border border-border p-3 text-sm">
            <div>Folders added: <span className="font-medium">{result.foldersCreated}</span></div>
            <div>Sites added: <span className="font-medium">{result.feedsAdded}</span></div>
            <div>Already followed: <span className="font-medium">{result.feedsSkipped}</span></div>
            {result.unusable > 0 && (
              <div>Without a usable address: <span className="font-medium">{result.unusable}</span></div>
            )}
            {result.feedsAdded > 0 && (
              <p className="pt-1 text-muted-foreground">
                Their articles are on the way. Look in Feeds in a minute or two; you can close this.
              </p>
            )}
          </div>
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {result ? "Done" : "Cancel"}
          </Button>
          {!result && (
            <Button disabled={!file || pending} onClick={submit}>
              {pending ? "Adding…" : "Add these sites"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
