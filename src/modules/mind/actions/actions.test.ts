import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return files(path);
    return /\.tsx?$/.test(entry.name) && !/test\.ts$/.test(entry.name) ? [path] : [];
  });
const read = (path: string) => ({ path, source: readFileSync(path, "utf8") });

const actions = files("src/modules/mind/actions")
  .map(read)
  .filter(({ source }) => source.startsWith('"use server"'))
  .flatMap(({ source }) => source.split(/^(?=export async function )/m).slice(1).map((f) => f.split(/^}$/m)[0]));

describe("Mind's actions", () => {
  it("check what they are given before changing anything", () => {
    const changing = actions.filter((f) => /\.(insert|update|delete)\(|\b(unfollow|syncFeed|patchSettings|gradeCard|toggleTask|mergeTags)\(/.test(f));
    expect(changing.length).toBeGreaterThan(35);
    // These are given nothing, or a file, or check by hand.
    const byHand = ["createThread", "syncAllAction", "uploadToDirectoryAction", "uploadDocumentAction", "recordBriefFeedbackAction", "followStoryAction", "reportMisfileAction", "createCardsFromTextAction"];
    const unchecked = changing.filter((f) => !/\.(safeParse|parse)\(/.test(f)).map((f) => f.match(/function (\w+)/)![1]);
    expect(unchecked.filter((name) => !byHand.includes(name))).toEqual([]);
  });

  it("never hand someone an error's own text", () => {
    // It may name a table or a server. `failed` and `runAction` word it, and keep the rest in Settings > Problems.
    const raw = /error: (`[^`]*\$\{)?(err|e|error) instanceof Error \? /;
    const places = ["src/modules/mind/actions", "src/modules/mind/lib/ai-jobs", "src/app/api/directory", "src/app/(app)/settings"];
    expect(places.flatMap(files).map(read).filter(({ source }) => raw.test(source)).map(({ path }) => path)).toEqual([]);
  });
});
