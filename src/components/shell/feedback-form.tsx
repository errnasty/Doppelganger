"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { ImagePlus, X } from "lucide-react";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Button } from "@/components/ui/button";
import { Dialog, DialogOverlay, DialogPortal } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { LoadingButton } from "@/components/ui/loading-button";
import { Textarea } from "@/components/ui/textarea";
import type { Kind } from "@/lib/feedback/db";
import type { FeedbackAbout } from "@/lib/feedback/open";
import { shrink } from "@/lib/feedback/shrink";
import { explainFailure } from "@/lib/problems/browser";
import { toast } from "@/lib/toast";

const WORDS: Record<Kind, { tab: string; label: string; example: string; sent: string }> = {
  bug: { tab: "Report a bug", label: "What went wrong?", example: "I tapped Save on a payment and nothing happened.", sent: "Bug reported. Thank you" },
  idea: { tab: "Suggest a feature", label: "What would you like?", example: "I'd like to see how my bench press changed over the year.", sent: "Idea sent. Thank you" },
};

type Picture = { file: Blob; url: string };

/**
 * Tells the app's owner what's broken or missing, from any screen. One box to
 * fill in: the app adds the rest. What was typed stays until it's sent.
 */
export function FeedbackForm({ first }: { first: FeedbackAbout }) {
  const router = useRouter();
  const [open, setOpen] = useState(true);
  const [{ kind, code }, setAbout] = useState(first);
  const [said, setSaid] = useState("");
  const [picture, setPicture] = useState<Picture | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onOpen(e: Event) {
      setAbout((e as CustomEvent<FeedbackAbout>).detail);
      setProblem(null);
      setOpen(true);
    }
    window.addEventListener("open-feedback", onOpen);
    return () => window.removeEventListener("open-feedback", onOpen);
  }, []);
  useEffect(() => () => void (picture && URL.revokeObjectURL(picture.url)), [picture]);

  async function add(chosen: Blob | null | undefined) {
    if (!chosen) return;
    setProblem(null);
    try {
      const small = await shrink(chosen);
      setPicture({ file: small, url: URL.createObjectURL(small) });
    } catch {
      setProblem("That picture can't be read here. Try a screenshot.");
    }
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (sending) return;
    if (!said.trim()) {
      setProblem("Say what it's about first.");
      box.current?.focus();
      return;
    }
    setProblem(null);
    setSending(true);
    const form = new FormData();
    form.set("kind", kind);
    form.set("said", said);
    form.set("screen", location.pathname.slice(0, 200));
    form.set("device", `${navigator.userAgent.slice(0, 260)}, ${innerWidth}×${innerHeight}`);
    if (kind === "bug" && code) form.set("code", code);
    if (picture) form.set("picture", picture.file, "picture.jpg");
    try {
      const res = await fetch("/api/feedback", { method: "POST", body: form });
      if (!res.ok) return setProblem(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? "Couldn't send it. Try again.");
      setOpen(false);
      setSaid("");
      setPicture(null);
      toast.success(WORDS[kind].sent, { action: { label: "See it", onClick: () => router.push("/settings/feedback") } });
    } catch (err) {
      setProblem(explainFailure("Feedback", err));
    } finally {
      setSending(false);
    }
  }

  const words = WORDS[kind];
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogPortal>
        <DialogOverlay />
        <DialogPrimitive.Content
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            box.current?.focus();
          }}
          className="fixed left-[50%] top-[4%] z-50 max-h-[92dvh] w-[calc(100%-2rem)] max-w-lg translate-x-[-50%] overflow-y-auto rounded-xl border border-border bg-background shadow-lg duration-200 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 sm:top-[12%]"
        >
          <form onSubmit={send} noValidate className="flex flex-col gap-4 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <DialogPrimitive.Title className="editorial-display text-xl leading-tight">Send feedback</DialogPrimitive.Title>
              <DialogPrimitive.Close asChild>
                <Button type="button" variant="ghost" size="icon" aria-label="Close" className="-mr-2">
                  <X className="h-4 w-4" />
                </Button>
              </DialogPrimitive.Close>
            </div>
            <DialogPrimitive.Description className="sr-only">Closing keeps what you typed.</DialogPrimitive.Description>
            <SegmentedControl label="What it is" layout="fill" value={kind} onChange={(next) => setAbout({ kind: next as Kind, code })}>
              {(Object.keys(WORDS) as Kind[]).map((k) => (
                <SegmentedControlItem key={k} value={k} label={WORDS[k].tab} />
              ))}
            </SegmentedControl>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="feedback-said">{words.label}</Label>
              <Textarea
                id="feedback-said"
                ref={box}
                value={said}
                rows={4}
                maxLength={4000}
                placeholder={words.example}
                aria-invalid={problem ? true : undefined}
                aria-describedby={problem ? "feedback-problem" : "feedback-with"}
                onChange={(e) => {
                  setSaid(e.target.value);
                  setProblem(null);
                }}
                onPaste={(e) => {
                  const pasted = [...e.clipboardData.files].find((f) => f.type.startsWith("image/"));
                  if (!pasted) return;
                  e.preventDefault();
                  void add(pasted);
                }}
              />
            </div>
            <input
              ref={file}
              type="file"
              accept="image/*"
              hidden
              aria-label="Picture"
              onChange={(e) => {
                void add(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            {picture ? (
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element -- made in this browser a moment ago */}
                <img src={picture.url} alt="The picture you're sending" className="h-20 w-20 shrink-0 rounded-md border border-border object-cover object-top" />
                <div className="flex flex-col items-start gap-1">
                  <p className="text-xs text-muted-foreground">Check it shows nothing you&apos;d rather keep to yourself.</p>
                  <Button type="button" size="sm" variant="outline" className="tap-area" onClick={() => setPicture(null)}>
                    Remove picture
                  </Button>
                </div>
              </div>
            ) : (
              <Button type="button" variant="outline" className="self-start" onClick={() => file.current?.click()}>
                <ImagePlus className="h-4 w-4" />
                Add a screenshot
              </Button>
            )}
            {problem && (
              <p id="feedback-problem" role="alert" className="text-sm text-destructive">
                {problem}
              </p>
            )}
            <p id="feedback-with" className="text-xs text-muted-foreground">
              Read by the app&apos;s owner, and by Claude, who helps fix it.{" "}
              {kind === "bug"
                ? "The screen you're on, your device and any errors from the last half hour are sent with it."
                : "The screen you're on and your device are sent with it."}
            </p>
            <LoadingButton type="submit" loading={sending}>
              Send
            </LoadingButton>
          </form>
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  );
}
