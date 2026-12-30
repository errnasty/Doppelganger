import JSZip from "jszip";

/** Its message is shown to people. */
export class TooMuchInsideError extends Error {
  constructor() {
    super("That file unpacks into more than this app can read. Try a smaller part of it");
    this.name = "TooMuchInsideError";
  }
}

const MOST_FILES = 20_000;
/** Pictures count, though only words are read. */
export const MOST_UNPACKED = 300 * 1024 * 1024;

/** How big a file inside says it is. JSZip reads it from the list at the end, before it unpacks anything. */
const sizeOf = (file: JSZip.JSZipObject) => (file as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize ?? 0;

/**
 * Opens a zip (.epub, .docx and .pptx are all zips), unless it holds more than
 * this server has room for. A few kilobytes can unpack into gigabytes.
 */
export async function openZip(buffer: Buffer, most = MOST_UNPACKED): Promise<JSZip> {
  const zip = await JSZip.loadAsync(buffer);
  const files = Object.values(zip.files);
  if (files.length > MOST_FILES || files.reduce((sum, f) => sum + sizeOf(f), 0) > most) throw new TooMuchInsideError();
  return zip;
}

/** Reads one file as text, and stops if it goes on for longer than it said it would. */
export function textOf(file: JSZip.JSZipObject): Promise<string> {
  const said = sizeOf(file);
  return new Promise((resolve, reject) => {
    const parts: Buffer[] = [];
    let size = 0;
    const stream = file.nodeStream("nodebuffer");
    stream.on("data", (part: Buffer) => {
      size += part.length;
      if (size > said) {
        stream.pause();
        stream.removeAllListeners("data");
        reject(new TooMuchInsideError());
      } else parts.push(part);
    });
    stream.on("error", reject);
    stream.on("end", () => resolve(Buffer.concat(parts).toString("utf8")));
  });
}
