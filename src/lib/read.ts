import { SIGNED_OUT } from "@/lib/ui/said";

/**
 * Asks the app for something to show, without changing anything.
 *
 * For reads a screen does by itself. A server action would do it too, but when
 * someone goes to another tab while an action is running, Next throws away
 * every tab it had ready and draws the screen again.
 */
export async function read<T>(path: string): Promise<T> {
  const res = await fetch(path, { cache: "no-store", headers: { accept: "application/json" } });
  if (res.status === 401) throw new Error(SIGNED_OUT);
  if (!res.ok) throw new Error(`${path.split("?")[0]} answered ${res.status}`);
  return (await res.json()) as T;
}
