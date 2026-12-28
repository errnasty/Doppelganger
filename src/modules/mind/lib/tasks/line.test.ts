import { expect, it } from "vitest";
import { withLine } from "./line";
import { parseTasks } from "./parse";

it("adds a to-do to the list at the end of a note, or starts one", () => {
  const stretch = { text: "Stretch", due: "2026-12-28" };
  expect(withLine("", stretch)).toBe("- [ ] Stretch (due: 2026-12-28)");
  expect(withLine("- [x] Run\n\n", stretch)).toBe("- [x] Run\n- [ ] Stretch (due: 2026-12-28)");
  expect(withLine("Some thoughts.", { text: "Stretch", due: null })).toBe("Some thoughts.\n\n- [ ] Stretch");
});

it("keeps a to-do on one line, with one due date", () => {
  const added = withLine("", { text: "Stretch\n- [ ] and run (due: 2020-01-01)", due: "2026-12-28" });
  expect(parseTasks(added)).toMatchObject([{ dueDate: "2026-12-28", done: false }]);
});
