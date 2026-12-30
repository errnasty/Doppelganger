/** Its message is for the log. The route says it in its own words. */
export class BodyTooLargeError extends Error {
  readonly name = "BodyTooLargeError";
}

/**
 * A request's JSON, read only as far as `maxBytes`. The length a request gives
 * can be missing or wrong, so what arrives is counted. Null when it isn't JSON.
 *
 * For addresses that let callers in by key. The rest pass proxy.ts, which
 * already stops at `proxyClientMaxBodySize` (next.config.ts).
 */
export async function readJson(request: Request, maxBytes: number): Promise<unknown> {
  if (Number(request.headers.get("content-length") ?? 0) > maxBytes) throw new BodyTooLargeError();
  if (!request.body) return null;
  const parts: Uint8Array[] = [];
  let size = 0;
  // Leaving the loop early stops the upload.
  for await (const part of request.body as unknown as AsyncIterable<Uint8Array>) {
    size += part.byteLength;
    if (size > maxBytes) throw new BodyTooLargeError();
    parts.push(part);
  }
  try {
    return JSON.parse(Buffer.concat(parts).toString("utf8"));
  } catch {
    return null;
  }
}
