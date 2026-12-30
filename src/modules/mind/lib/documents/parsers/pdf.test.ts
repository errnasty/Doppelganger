import { expect, it } from "vitest";
import { extractPdf } from "./pdf";

/** The smallest file that holds one line of text. */
const onePage = (words: string) => {
  const line = `BT /F1 12 Tf 20 50 Td (${words}) Tj ET`;
  const parts = [
    "<</Type/Catalog/Pages 2 0 R>>",
    "<</Type/Pages/Kids[3 0 R]/Count 1>>",
    "<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 100]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>",
    `<</Length ${line.length}>>stream\n${line}\nendstream`,
    "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>",
  ];
  let pdf = "%PDF-1.4\n";
  const at = parts.map((part, i) => {
    const start = pdf.length;
    pdf += `${i + 1} 0 obj${part}endobj\n`;
    return start;
  });
  const table = pdf.length;
  pdf += `xref\n0 6\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, "0")} 00000 n \n`).join("")}trailer<</Size 6/Root 1 0 R>>\nstartxref\n${table}\n%%EOF`;
  return Buffer.from(pdf, "latin1");
};

it("reads the words out of a .pdf without turning any of it into code", async () => {
  expect(await extractPdf(onePage("The moon pulls the sea"))).toEqual({ text: "The moon pulls the sea", pageCount: 1 });
  expect((globalThis as { PDFJS?: { isEvalSupported: boolean } }).PDFJS?.isEvalSupported).toBe(false);
});
