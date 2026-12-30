import JSZip from "jszip";
import { expect, it } from "vitest";
import { extractByKind } from "./extract";
import { openZip, textOf, TooMuchInsideError } from "./unzip";

const zipOf = async (files: Record<string, string>) => {
  const zip = new JSZip();
  for (const [name, text] of Object.entries(files)) zip.file(name, text);
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
};

it("opens an ordinary file", async () => {
  const zip = await openZip(await zipOf({ "a.txt": "The moon pulls the sea. é" }));
  expect(await textOf(zip.file("a.txt")!)).toBe("The moon pulls the sea. é");
});

it("refuses one that would unpack into more than there is room for", async () => {
  const small = await zipOf({ "a.txt": "0".repeat(2_000_000) });
  expect(small.length).toBeLessThan(10_000);
  await expect(openZip(small, 1_000_000)).rejects.toThrow(TooMuchInsideError);
});

it("stops at the size a file gave, when more comes out", async () => {
  const real = 500_000;
  const made = await zipOf({ "a.txt": "0".repeat(real) });
  // Every place the zip gives the size now says 10.
  const [was, says] = [real, 10].map((n) => Buffer.from(Uint32Array.of(n).buffer));
  for (let at = made.indexOf(was); at >= 0; at = made.indexOf(was, at + 4)) says.copy(made, at);
  const zip = await openZip(made, 1000);
  await expect(textOf(zip.file("a.txt")!)).rejects.toThrow();
});

it("refuses more words than the app can work on", async () => {
  await expect(extractByKind("text", Buffer.from("word ".repeat(2_100_000)))).rejects.toThrow(TooMuchInsideError);
});
