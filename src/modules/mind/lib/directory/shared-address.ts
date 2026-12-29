/**
 * The web address in what another app shared. Android puts it in `url` or,
 * more often, in the middle of `text`.
 */
export function sharedAddress(...parts: string[]): string | null {
  for (const part of parts) {
    for (const found of part.match(/https?:\/\/[^\s<>"']+/gi) ?? []) {
      // A full stop or bracket after it belongs to the sentence.
      const address = found.replace(/[.,;:!?)\]]+$/, "");
      if (URL.canParse(address)) return address;
    }
  }
  return null;
}
