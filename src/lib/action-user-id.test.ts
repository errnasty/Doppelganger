import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

/**
 * Anything exported from a "use server" file can be called by any signed-in
 * browser with any arguments. Whose data it is must come from the session.
 */
it('nothing exported from a "use server" file takes a user ID', () => {
  const src = join(__dirname, "..");
  const files = readdirSync(src, { recursive: true, encoding: "utf8" })
    .filter((f) => /\.tsx?$/.test(f) && !/\.(db)?test\.ts$/.test(f))
    .map((f) => ({ f, text: readFileSync(join(src, f), "utf8") }))
    .filter(({ text }) => /^["']use server["']/.test(text));
  expect(files.length).toBeGreaterThan(5);
  const found = files.flatMap(({ f, text }) =>
    [...text.matchAll(/^export (?:async function|const) (\w+)[^{;]*?\(([^)]*)\)/gm)]
      .filter(([, , params]) => /\buser(Id|_id)?\b/i.test(params))
      .map(([, name]) => `${f}: ${name}`),
  );
  expect(found).toEqual([]);
});
