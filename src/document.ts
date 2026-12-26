import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  assertMatchingSourceState,
  assertSourceState,
  publish,
  type Kind,
} from "./history.ts";
import { validatePdf } from "./pdf.ts";

export function checkLog(log: string) {
  const issues = log
    .split("\n")
    .filter((line) => /Overfull \\[hv]box|Missing character:|^! /.test(line));
  if (issues.length) throw Error(issues.slice(0, 8).join("\n"));
}

export function stripComments(tex: string) {
  return tex
    .split(/\r\n|\r|\n/)
    .map((line) => {
      for (let i = 0; i < line.length; i++) {
        if (line[i] === "\\") i++;
        else if (line[i] === "%") return line.slice(0, i);
      }
      return line;
    })
    .join("\n");
}

export function orderOK(tex: string) {
  const sections = Array.from(
    stripComments(tex).matchAll(/\\section\*?\{([^}]+)\}/g),
    (m) => m[1],
  );
  const base = [
    "Professional Summary",
    "Education",
    "Experience",
    "Projects",
    "Relevant Skills",
    "Extra Curriculars and Achievements",
  ];
  if (
    !sections.includes("Experience") &&
    sections.includes("Education") &&
    sections.includes("Projects") &&
    sections.indexOf("Projects") < sections.indexOf("Education")
  )
    return false;
  const experienced = [base[0], base[2], base[3], base[1], ...base.slice(4)];
  return (
    sections.length > 0 &&
    [base, experienced].some(
      (order) =>
        order.filter((s) => sections.includes(s)).join("|") ===
        sections.join("|"),
    )
  );
}

export async function build(
  compiler: string,
  source: string,
  kind: Kind,
  pages: number,
  expected: string[],
  destination?: string,
  baseState?: string,
  onlyCached = false,
) {
  if (!Number.isSafeInteger(pages) || pages < 1 || expected.length < 2)
    throw Error("Supply a positive page target, name and contact");
  let expectedState: string | undefined;
  if (destination !== undefined) {
    if (!destination) throw Error("Supply a destination directory");
    expectedState = assertSourceState(baseState);
    assertMatchingSourceState(destination, kind, expectedState);
  } else if (baseState !== undefined) {
    throw Error("Use --base-state with --out, not --check");
  }
  const input = readFileSync(source);
  const active = stripComments(input.toString("utf8"));
  // Catch direct file and process requests before compilation. TeX can
  // construct commands dynamically, so keep Tectonic's untrusted mode too.
  if (
    /\\(?:input(?!\{glyphtounicode\})|include|includegraphics|openin|openout|read|write|special|immediate|directlua)(?![a-zA-Z])/.test(
      active,
    )
  )
    throw Error(
      "External files and executable TeX directives are unsupported. Use the standalone Rezzy template.",
    );
  if (/REZZY-[A-Z]/.test(active)) throw Error("Unfilled template field");
  if (kind === "resume" && !orderOK(active))
    throw Error("Use the Rezzy section names and ordering");
  const cwd = mkdtempSync(join(tmpdir(), "rezzy-"));
  try {
    writeFileSync(join(cwd, "document.tex"), input);
    try {
      const args = ["--untrusted", "--keep-logs"];
      if (onlyCached) args.push("--only-cached");
      execFileSync(compiler, [...args, "document.tex"], {
        cwd,
        timeout: 180000,
        stdio: ["ignore", "pipe", "pipe"],
      });
    } catch (e) {
      throw Error(
        "Compilation failed: " +
          String((e as { stderr?: Buffer }).stderr || e).slice(-1500),
      );
    }
    checkLog(readFileSync(join(cwd, "document.log"), "utf8"));
    const pdf = readFileSync(join(cwd, "document.pdf"));
    const text = await validatePdf(pdf, pages, expected);
    if (!input.equals(readFileSync(source)))
      throw Error("Source changed during build. Re-read and retry.");
    const bullets = active
      .split("\\section{Extra Curriculars")[0]
      .matchAll(/\\resumeItem\{([^{}\n]*)\}/g);
    const wrapCandidates = Array.from(bullets, (m) => m[1]).flatMap((s, i) =>
      s.length > 111 && s.length < 153 ? [i + 1] : [],
    );
    const revision =
      destination !== undefined && expectedState !== undefined
        ? publish(destination, kind, input, pdf, expectedState)
        : undefined;
    return { pages, characters: text.trim().length, wrapCandidates, revision };
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}
