import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** What makes the AI write something, by the names its callers use. */
const ASKS =
  /\b(generateFlashcards|rewriteFlashcard|generateQuizBatch|editAssist|distill|weeklySynthesis|simplifyChunk|detectGaps|classifyConnections|buildResearchNote|buildCurriculumNote|organizeItems|generateStudyPlan|saveStudyPlan|createAiJob|gradeOpenAnswer|generateTags|streamText|generateText|generateObject|streamWebAnswer|webAnswerOnce|searchTheWeb)\(/;
const CHECKS = /\b(aiRefusal|checkAiBudget)\(/;

const files = (dir: string, wanted: RegExp): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? files(path, wanted) : wanted.test(entry.name) ? [path] : [];
  });

/** Each exported function with its body, up to the next one. */
const functions = (source: string) => source.split(/^(?=export async function )/m).filter((part) => part.startsWith("export async function "));
const nameOf = (body: string) => body.match(/function (\w+)/)![1];

describe("AI allowance", () => {
  it("is asked for by every action that uses the AI", () => {
    const asking = files("src/modules/mind/actions", /^(?!.*test).*\.ts$/).flatMap((path) => functions(readFileSync(path, "utf8"))).filter((f) => ASKS.test(f));
    expect(asking.length).toBeGreaterThan(6);
    expect(asking.filter((f) => !CHECKS.test(f)).map(nameOf)).toEqual([]);
  });

  it("is asked for by every route that uses the AI", () => {
    const asking = files("src/app/api", /^route\.ts$/).filter((path) => ASKS.test(readFileSync(path, "utf8")));
    expect(asking.length).toBeGreaterThan(8);
    expect(asking.filter((path) => !CHECKS.test(readFileSync(path, "utf8")))).toEqual([]);
  });
});
