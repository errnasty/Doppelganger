/**
 * Asks the app for something to show, without changing anything.
 *
 * For reads a screen does by itself. A server action would do it too, but when
 * someone goes to another tab while an action is running, Next throws away
 * every tab it had ready and draws the screen again.
 */
export async function read<T>(path: string): Promise<T> {
  const res = await fetch(path, { cache: "no-store", headers: { accept: "application/json" } });
  // Signed out: the answer is the sign-in page.
  if (!res.ok || res.redirected) throw new Error(`${path.split("?")[0]} answered ${res.status}`);
  return (await res.json()) as T;
}
