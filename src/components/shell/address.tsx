"use client";

import { createContext, use, useState, useSyncExternalStore } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/**
 * The address for the bars around the page. They start up a moment after the
 * page does, so that it can show first. A link tapped in that moment changes
 * the address before they start; they would then find themselves drawn for
 * another page and be thrown away and rebuilt. So they start from the address
 * the server drew them for, and catch up right after.
 */
type Address = { pathname: string; search: string };
const Served = createContext<Address | null>(null);

export function ServedAddress({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  // Kept from the first draw, which is the server's.
  const [served] = useState({ pathname, search });
  return <Served value={served}>{children}</Served>;
}

const never = () => () => {};

export function useAddress(): { pathname: string; params: URLSearchParams } {
  const served = use(Served);
  const now = usePathname();
  const nowSearch = useSearchParams().toString();
  const pathname = useSyncExternalStore(never, () => now, () => served?.pathname ?? now);
  const search = useSyncExternalStore(never, () => nowSearch, () => served?.search ?? nowSearch);
  return { pathname, params: new URLSearchParams(search) };
}
