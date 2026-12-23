import type { ExportParts } from "./rows";

/**
 * One JSON document, read and written a list at a time so a long history never
 * sits in memory whole. A list that can't be read says so in its place: a copy
 * that is quietly incomplete is worse than one that admits it.
 */
export function exportStream(
  about: object,
  sections: Record<string, ExportParts>,
  failed: (section: string, err: unknown) => string,
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  let gone = false;
  return new ReadableStream({
    async start(controller) {
      const write = (text: string) => controller.enqueue(encoder.encode(text));
      write(`{\n"about": ${JSON.stringify(about)}`);
      for (const [section, parts] of Object.entries(sections)) {
        write(`,\n"${section}": {`);
        let first = true;
        for (const [name, read] of Object.entries(parts)) {
          if (gone) return;
          let value: unknown;
          try {
            value = await read();
          } catch (err) {
            value = { notIncluded: failed(section, err) };
          }
          if (gone) return;
          write(`${first ? "" : ","}\n"${name}": ${JSON.stringify(value)}`);
          first = false;
        }
        write("\n}");
      }
      write("\n}\n");
      controller.close();
    },
    cancel() {
      gone = true;
    },
  });
}
