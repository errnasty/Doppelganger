"use client";

import Link from "next/link";
import { GraduationCap } from "lucide-react";
import { Blank } from "@/components/blank";
import { Button } from "@/components/ui/button";

/** Study before the first flashcard, said the same way on each of its tabs. */
export function NoCards() {
  return (
    <Blank
      art="mind"
      icon={GraduationCap}
      title="Remember what you read"
      text="Open a note or document and choose Make flashcards. They come back here just before you’d forget them."
      action={
        <Button asChild>
          <Link href="/directory">Choose something to learn</Link>
        </Button>
      }
      more={
        <Button variant="ghost" onClick={() => window.dispatchEvent(new CustomEvent("open-quick-capture"))}>
          Write a note
        </Button>
      }
    />
  );
}
