import { requireUser } from "@/lib/auth";
import { ShareScreen } from "@/modules/mind/components/directory/share-screen";
import { sharedAddress } from "@/modules/mind/lib/directory/shared-address";

export const metadata = { title: "Save to your Directory" };

type Shared = { title?: string | string[]; text?: string | string[]; url?: string | string[] };

/** Where the phone's own Share menu sends a page (`share_target` in the manifests). */
export default async function SharePage({ searchParams }: { searchParams: Promise<Shared> }) {
  await requireUser();
  const { title, text, url } = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
  return <ShareScreen address={sharedAddress(one(url), one(text), one(title))} title={one(title)} />;
}
