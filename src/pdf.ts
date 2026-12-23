import { getDocument } from "pdfjs-dist";
const normalize = (s: string) => s.normalize("NFKC").replace(/\s+/g, "");
export async function validatePdf(
  pdf: Buffer,
  pages: number,
  expected: string[],
) {
  const task = getDocument({
    data: Uint8Array.from(pdf),
    useSystemFonts: false,
    useWorkerFetch: false,
    verbosity: 0,
  });
  try {
    const doc = await task.promise;
    if (doc.numPages !== pages)
      throw Error(`Expected ${pages} page(s), found ${doc.numPages}`);
    let text = "";
    for (let n = 1; n <= pages; n++) {
      const content = await (await doc.getPage(n)).getTextContent();
      const page = content.items.map((i) => ("str" in i ? i.str : "")).join("");
      if (!page.trim()) throw Error("No text on page " + n);
      text += page + "\n";
    }
    for (const [i, value] of expected.entries()) {
      if (!value.trim() || !normalize(text).includes(normalize(value)))
        throw Error("Missing expected text #" + (i + 1) + " in extracted PDF");
    }
    return text;
  } finally {
    await task.destroy();
  }
}
