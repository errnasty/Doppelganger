/** Why a feed couldn't be read, in plain words, and whether waiting can help. */
export function whyNot(error: string): { why: string; passing: boolean } {
  const status = Number(/^Status code (\d+)/.exec(error)?.[1]);
  if (status === 404 || status === 410) return { why: "The site has moved or closed this feed.", passing: false };
  if (status === 401 || status === 403) return { why: "The site turns away apps like this one.", passing: false };
  if (status === 429) return { why: "The site asked us to visit less often. It's tried again at the next update.", passing: true };
  if (status >= 500) return { why: "The site had a problem of its own. It's tried again at the next update.", passing: true };
  if (/^Timed out/.test(error)) return { why: "The site took too long to answer. It's tried again at the next update.", passing: true };
  if (/^fetch failed|ENOTFOUND|ECONN|certificate/i.test(error)) return { why: "The site couldn't be reached. Its address may have changed.", passing: false };
  return { why: "There's no feed at this address any more.", passing: false };
}
