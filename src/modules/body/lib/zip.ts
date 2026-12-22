/**
 * Reads a .zip in the browser one file at a time. A Strava export carries every
 * photo too and can run to gigabytes, so only the parts asked for are loaded.
 */

export type ZipEntry = {
  name: string;
  size: number;
  open: () => Promise<Blob>;
  /** For one too big to hold whole. */
  stream: () => Promise<ReadableStream<Uint8Array>>;
};

export class NotAZip extends Error {
  constructor() {
    super("This .zip can't be opened. Download it again and try once more.");
    this.name = "NotAZip";
  }
}

const END = 0x06054b50;
const END_64_POINTER = 0x07064b50;
const END_64 = 0x06064b50;
const ENTRY = 0x02014b50;
const FILE = 0x04034b50;
/** A size or place that didn't fit is written as this, and given in full elsewhere. */
const SEE_64 = 0xffffffff;

const view = async (blob: Blob, from: number, to: number) => {
  if (from < 0 || from >= to || from >= blob.size) throw new NotAZip();
  return new DataView(await blob.slice(from, to).arrayBuffer());
};
const big = (v: DataView, at: number) => Number(v.getBigUint64(at, true));

export async function readZip(zip: Blob): Promise<ZipEntry[]> {
  try {
    return await list(zip);
  } catch (err) {
    // Reading past the end of what's there: cut short, or never a zip.
    if (err instanceof RangeError) throw new NotAZip();
    throw err;
  }
}

async function list(zip: Blob): Promise<ZipEntry[]> {
  // The index sits at the end, before a comment of up to 64 KB.
  const from = Math.max(0, zip.size - 65_557);
  const tail = await view(zip, from, zip.size);
  let at = tail.byteLength - 22;
  while (at >= 0 && tail.getUint32(at, true) !== END) at--;
  if (at < 0) throw new NotAZip();
  let size = tail.getUint32(at + 12, true);
  let start = tail.getUint32(at + 16, true);
  if (at >= 20 && tail.getUint32(at - 20, true) === END_64_POINTER) {
    const place = big(tail, at - 12);
    const end = await view(zip, place, place + 56);
    if (end.getUint32(0, true) !== END_64) throw new NotAZip();
    size = big(end, 40);
    start = big(end, 48);
  }
  if (!size) return [];

  const index = await view(zip, start, start + size);
  const text = new TextDecoder();
  const entries: ZipEntry[] = [];
  for (let p = 0; p + 46 <= index.byteLength && index.getUint32(p, true) === ENTRY; ) {
    const method = index.getUint16(p + 10, true);
    const [named, extra, comment] = [28, 30, 32].map((o) => index.getUint16(p + o, true)) as [number, number, number];
    const name = text.decode(new Uint8Array(index.buffer, index.byteOffset + p + 46, named));
    const said = { size: index.getUint32(p + 24, true), packed: index.getUint32(p + 20, true), place: index.getUint32(p + 42, true) };
    const { size: whole, packed, place } = inFull(index, p + 46 + named, extra, said);
    const stream = () => unpack(zip, place, packed, method);
    if (!name.endsWith("/")) entries.push({ name, size: whole, stream, open: async () => new Response(await stream()).blob() });
    p += 46 + named + extra + comment;
  }
  return entries;
}

type Sizes = { size: number; packed: number; place: number };

/** Swaps in the 64-bit numbers of an entry too big for the usual ones. */
function inFull(index: DataView, from: number, length: number, said: Sizes): Sizes {
  if (said.size !== SEE_64 && said.packed !== SEE_64 && said.place !== SEE_64) return said;
  const full = { ...said };
  for (let p = from; p + 4 <= from + length; p += 4 + index.getUint16(p + 2, true)) {
    if (index.getUint16(p, true) !== 1) continue;
    let at = p + 4;
    for (const key of ["size", "packed", "place"] as const) {
      if (said[key] !== SEE_64) continue;
      full[key] = big(index, at);
      at += 8;
    }
  }
  return full;
}

async function unpack(zip: Blob, place: number, packed: number, method: number): Promise<ReadableStream<Uint8Array>> {
  const head = await view(zip, place, place + 30);
  if (head.getUint32(0, true) !== FILE) throw new NotAZip();
  const from = place + 30 + head.getUint16(26, true) + head.getUint16(28, true);
  const part = zip.slice(from, from + packed);
  if (method === 0) return part.stream();
  if (method !== 8) throw new NotAZip();
  return part.stream().pipeThrough(new DecompressionStream("deflate-raw"));
}
