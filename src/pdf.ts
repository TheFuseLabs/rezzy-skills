import { getDocument } from "pdfjs-dist";

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const EMAIL =
  /^[^\s@<>()[\],;:"\\|:]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*\.[\p{L}][\p{L}\p{N}-]+$/u;
const BOUNDARY = /[\p{L}\p{N}]/u;
const PHONE_GAP = String.raw`(?:[ \t]*[\p{Pd}\u2212]+[ \t]*|\.|[ \t]+)`;
const PHONE_PAREN = String.raw`\(\+?[ \t]*\d+[ \t]*\)`;
const PHONE_SPAN = new RegExp(
  String.raw`(?:${PHONE_PAREN}|\d+)(?:${PHONE_GAP}?${PHONE_PAREN}|${PHONE_GAP}\d+|(?<=\))\d+)*`,
  "gu",
);
const PHONE_FULL = new RegExp(
  String.raw`^(?:\+?[ \t]*)?${PHONE_SPAN.source}$`,
  "u",
);

function matchesEmail(haystack: string, needle: string) {
  return new RegExp(
    String.raw`(?<![\p{L}\p{N}._%+@\-]|[\p{L}\p{N}]['\u2019])${escapeRegex(needle)}(?![\p{L}\p{N}_@]|[.-][\p{L}\p{N}])`,
    "iu",
  ).test(haystack);
}

function matchesPhone(haystack: string, needle: string) {
  const want = needle.replace(/\D/g, "");
  for (const m of haystack.matchAll(PHONE_SPAN)) {
    let start = m.index;
    if (start > 0 && haystack[start - 1] === "+") start--;
    const before = start > 0 ? haystack[start - 1] : "";
    const after = haystack[m.index + m[0].length] ?? "";
    if (BOUNDARY.test(before) || BOUNDARY.test(after)) continue;
    if (m[0].replace(/\D/g, "") === want) return true;
  }
  return false;
}

function hasExpected(text: string, compact: string, value: string) {
  const clean = value.normalize("NFKC").trim();
  if (!clean) return false;
  if (EMAIL.test(clean)) return matchesEmail(text, clean);
  const digits = clean.replace(/\D/g, "").length;
  if (digits >= 7 && digits <= 15 && PHONE_FULL.test(clean))
    return matchesPhone(text, clean);
  return compact.includes(clean.replace(/\s+/g, ""));
}

export async function validatePdf(
  pdf: Buffer,
  pages: number | undefined,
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
    if (pages !== undefined && doc.numPages !== pages)
      throw Error(`Expected ${pages} page(s), found ${doc.numPages}`);
    let text = "";
    let fill = 0;
    for (let n = 1; n <= doc.numPages; n++) {
      const sheet = await doc.getPage(n);
      const content = await sheet.getTextContent();
      // The template has no footer. Measure the last visible baseline on page one.
      if (n === 1) {
        const [, bottom, , top] = sheet.view;
        for (const item of content.items) {
          if ("str" in item && item.str.trim())
            fill = Math.max(fill, (top - item.transform[5]) / (top - bottom));
        }
      }
      const page = content.items
        .map((i) => ("str" in i ? i.str + (i.hasEOL ? "\n" : "") : ""))
        .join("");
      if (!page.trim()) throw Error("No text on page " + n);
      text += page + "\n";
    }
    const nfkc = text.normalize("NFKC");
    const compact = nfkc.replace(/\s+/g, "");
    for (const [i, value] of expected.entries()) {
      if (!hasExpected(nfkc, compact, value))
        throw Error("Missing expected text #" + (i + 1) + " in extracted PDF");
    }
    return { text, pages: doc.numPages, fill };
  } finally {
    await task.destroy();
  }
}
