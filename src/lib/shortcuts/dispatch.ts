import { comboOf, keysFor, SHORTCUTS, type OwnKeys, type ShortcutId } from "./registry";

/** What a screen does for a shortcut, or for a key that never changes ("key:escape"). */
export type Handlers = { [name in ShortcutId | `key:${string}`]?: () => void };

type Pressed = Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey">;

/** How long the second key of a pair may take. */
export const PAIR_MS = 1000;

/**
 * Decides what a key press does. One for the whole app, so a pair like "g h"
 * can't also set off the "h" of whatever is on screen.
 */
export class Dispatcher {
  private readonly layers: Handlers[] = [];
  private first: { keys: string; until: number } | null = null;

  constructor(private readonly own: () => OwnKeys) {}

  /** Adds a screen's handlers. The latest one added is asked first. */
  add(handlers: Handlers): () => void {
    this.layers.push(handlers);
    return () => void this.layers.splice(this.layers.indexOf(handlers), 1);
  }

  /** Runs what the press stands for. True if it was a shortcut, or part of one. */
  press(e: Pressed, typing: boolean, now: number): boolean {
    const combo = comboOf(e);
    if (!combo) return false;
    // In a text field only ⌘ and Ctrl shortcuts work, so letters can be typed.
    if (typing && !combo.startsWith("mod+")) return false;

    const first = this.first && now <= this.first.until ? this.first.keys : null;
    this.first = null;
    if (first) {
      const run = this.find(`${first} ${combo}`);
      run?.();
      // A mistyped second key does nothing, rather than something unexpected.
      return run !== undefined;
    }

    const run = this.find(combo);
    if (run) {
      run();
      return true;
    }
    if (this.starts(combo)) this.first = { keys: combo, until: now + PAIR_MS };
    return false;
  }

  private find(keys: string): (() => void) | undefined {
    const own = this.own();
    const ids = SHORTCUTS.filter((s) => keysFor(s, own).includes(keys)).map((s) => s.id);
    for (const layer of [...this.layers].reverse()) {
      for (const name of [...ids, `key:${keys}` as const]) if (layer[name]) return layer[name];
    }
  }

  private starts(keys: string): boolean {
    const own = this.own();
    return SHORTCUTS.some((s) => keysFor(s, own).some((k) => k.startsWith(`${keys} `)) && this.layers.some((l) => l[s.id]));
  }
}
