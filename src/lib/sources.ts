/** Something that brings data in by itself, or is meant to, and how it's doing. "waiting" is set up with nothing in yet. */
export type Source = {
  id: string;
  name: string;
  state: "working" | "waiting" | "problem" | "off";
  /** When it last worked. */
  at: Date | null;
  /** What's wrong, or what it does, in one or two sentences. */
  says: string | null;
  href: string;
};

const HOUR = 60 * 60_000;

/** The time something last worked is no use if it was long ago: this is when to say so. */
export const quietFor = (at: Date | null, hours: number, now = Date.now()) => at !== null && now - at.getTime() > hours * HOUR;
