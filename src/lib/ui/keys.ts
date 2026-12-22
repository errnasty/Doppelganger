/** The parts of a React keyboard event these checks read. */
type KeyEvent = { key: string; keyCode: number; nativeEvent: { isComposing: boolean } };

/**
 * True while the person is still choosing characters, as in Chinese or Japanese.
 * Safari ends the composition just before the Enter that confirms it, and marks that
 * key press with code 229 instead.
 */
export function isComposing(e: KeyEvent): boolean {
  return e.nativeEvent.isComposing || e.keyCode === 229;
}

/** Enter that means "send" or "save", not "use this word". */
export function isEnter(e: KeyEvent): boolean {
  return e.key === "Enter" && !isComposing(e);
}
