/** Time stops counting this long after the last scroll, tap or key press. */
export const IDLE_AFTER_MS = 2 * 60_000;

/**
 * Counts the time someone is actually at the page: only while it is visible,
 * and only within two minutes of their last scroll, tap or key press. An
 * article left open on a desk earns two minutes, not the whole afternoon.
 *
 * Pure (the caller passes the time in), so the rules can be tested without a
 * browser. `useActiveClock` wires it to one.
 */
export class ActiveClock {
  private totalMs = 0;
  /** Time up to here is already counted. Null while the page is hidden. */
  private countedTo: number | null;
  private lastActive: number;

  /** Opening the page counts as activity. */
  constructor(now: number, visible = true) {
    this.countedTo = visible ? now : null;
    this.lastActive = now;
  }

  private advance(now: number) {
    if (this.countedTo === null) return;
    const until = Math.min(now, this.lastActive + IDLE_AFTER_MS);
    if (until > this.countedTo) this.totalMs += until - this.countedTo;
    this.countedTo = Math.max(this.countedTo, now);
  }

  activity(now: number) {
    this.advance(now);
    this.lastActive = now;
  }

  setVisible(now: number, visible: boolean) {
    if (visible) {
      if (this.countedTo !== null) return;
      this.countedTo = now;
      this.lastActive = now;
    } else {
      this.advance(now);
      this.countedTo = null;
    }
  }

  /** Whole seconds counted since the last call; the remainder carries over. */
  take(now: number): number {
    this.advance(now);
    const seconds = Math.floor(this.totalMs / 1000);
    this.totalMs -= seconds * 1000;
    return seconds;
  }
}
