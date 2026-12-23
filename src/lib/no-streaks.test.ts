import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

// Progress here is hours, levels and honest "not enough yet", never days in a row.
it("nothing in the app counts or mentions streaks", () => {
  const found = readdirSync("src", { recursive: true, encoding: "utf8" })
    .filter((f) => /\.tsx?$/.test(f) && !/\.(db)?test\.ts$/.test(f) && !f.endsWith("changelog.ts"))
    .filter((f) => /streak|days? in a row|don['’]t break|keep it alive/i.test(readFileSync(join("src", f), "utf8")));
  expect(found).toEqual([]);
});
