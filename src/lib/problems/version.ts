/** The commit this build came from, so a problem can be matched to its code. */
export const VERSION = process.env.NEXT_PUBLIC_COMMIT || "local";
