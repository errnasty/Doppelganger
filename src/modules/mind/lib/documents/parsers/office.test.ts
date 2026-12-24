import { parseOffice } from "officeparser";
import { expect, it } from "vitest";
import { extractOffice } from "./office";

it.each(["docx", "pptx"] as const)("reads the words out of a .%s", async (kind) => {
  const made = await (await parseOffice(Buffer.from("# Tides\n\nThe moon pulls the sea.\n\n- Spring\n- Neap\n"), { fileType: "md" })).to(kind);
  const { text } = await extractOffice(Buffer.from(made.value), kind);
  for (const words of ["Tides", "The moon pulls the sea.", "Spring", "Neap"]) expect(text).toContain(words);
});
