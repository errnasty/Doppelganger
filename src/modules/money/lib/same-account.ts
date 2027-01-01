type Known = { name: string; currency: string; last4: string[]; closed: boolean };

/** One that is most likely the account being typed in: by its ending, else by its name. An open one first. */
export function sameAccount<T extends Known>(accounts: T[], typed: Omit<Known, "closed">): T | undefined {
  const name = typed.name.trim().toLowerCase();
  const like = accounts.filter((a) => a.currency === typed.currency).sort((a, b) => Number(a.closed) - Number(b.closed));
  return like.find((a) => a.last4.some((d) => typed.last4.includes(d))) ?? (name ? like.find((a) => a.name.trim().toLowerCase() === name) : undefined);
}
