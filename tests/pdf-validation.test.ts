import { expect, test } from "vitest";
import {
  chmodSync,
  existsSync,
  readFileSync,
  readdirSync,
  writeFileSync,
  cpSync,
} from "node:fs";
import { execFileSync } from "node:child_process";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import DOMMatrix from "@thednp/dommatrix";
import { compiler } from "../src/compiler.ts";
import { sourceState } from "../src/history.ts";
import { scratch, read, fixture } from "./helpers.ts";

async function setupPdfWorker() {
  globalThis.DOMMatrix ??= DOMMatrix as unknown as typeof globalThis.DOMMatrix;
  // Match the installed helper's legacy worker on Node 24.
  const { GlobalWorkerOptions } = await import("pdfjs-dist");
  GlobalWorkerOptions.workerSrc = pathToFileURL(
    resolve("skills/rezzy/scripts/pdf.worker.mjs"),
  ).href;
}

test("contact validation rejects partial email and phone matches on real PDFs while preserving working files", async () => {
  const dir = scratch();
  const root = join(dir, "rezzy skill");
  const out = join(dir, "opening with spaces");
  cpSync(join("skills", "rezzy"), root, { recursive: true });
  const helper = join(root, "scripts/build.mjs");
  const source = join(dir, "resume scratch.tex");
  const baseTex = fixture(root, "resume");
  const validTex = baseTex.replace(
    "erin@example.org",
    "\\href{mailto:Erin.Patel@Example.org}{\\underline{Erin.Patel@Example.org}} $|$ (416) 555-0199 $|$ +44 20 7946 0958",
  );
  const runBuild = (text: string, expected: string[], dest = out) => {
    writeFileSync(source, text);
    return execFileSync(
      process.execPath,
      [
        helper,
        "--kind",
        "resume",
        "--source",
        source,
        "--no-more-evidence",
        "--out",
        dest,
        "--base-state",
        sourceState(dest, "resume"),
      ],
      {
        input: expected.join("\n"),
        cwd: dir,
        encoding: "utf8",
        timeout: 180000,
        stdio: "pipe",
      },
    );
  };

  runBuild(validTex, [
    "Erin Patel",
    "erin.patel@example.org",
    "416-555-0199",
    "+44-20-7946-0958",
    "R&D Lab",
    "Expected May 2027",
    "25%",
    "2025",
  ]);
  const initialPdf = readFileSync(join(out, "resume.pdf"));
  expect(initialPdf.subarray(0, 4).toString()).toBe("%PDF");
  expect(read(join(out, "resume.tex"))).toBe(validTex);

  expect(() =>
    runBuild(baseTex.replace("erin@example.org", "xerin@example.org"), [
      "Erin Patel",
      "erin@example.org",
    ]),
  ).toThrow(/Missing expected text/);
  expect(() =>
    runBuild(validTex.replace("(416) 555-0199", "(416) 555-01990"), [
      "Erin Patel",
      "416-555-0199",
    ]),
  ).toThrow(/Missing expected text/);
  expect(() => runBuild(validTex, ["Erin Patel", "555-0199"])).toThrow(
    /Missing expected text/,
  );
  expect(() => runBuild(validTex, ["Erin Patel", "20 7946 0958"])).toThrow(
    /Missing expected text/,
  );
  expect(readFileSync(join(out, "resume.pdf")).equals(initialPdf)).toBe(true);
  expect(read(join(out, "resume.tex"))).toBe(validTex);
  expect(readdirSync(join(out, "history/resume"))).toEqual(["001"]);

  // Verify boundary and formatting edge cases against a second real compiled PDF.
  const edgeOut = join(dir, "edge out");
  const edgeTex = baseTex
    .replace(
      "erin@example.org",
      "\\href{mailto:fiona.flint@example.org}{\\underline{fiona.flint@example.org}} $|$ 416--555--0199 $|$ +1 (647) 555-0123",
    )
    .replace(
      "Volunteer mentor.",
      [
        "Reach erin+jobs@example.org. Package skills@1.10.1, Engineer @ North Lake.",
        "\\resumeItem{Wrong emails: xerin@example.org, erin@example.org.uk, a.erin@example.org, o'erin@example.org.}",
        "\\resumeItem{Wrong phones: 312-555-01880, 9312-555-0188, x212-555-0144, 212-555-0144x.}",
      ].join("\n"),
    );
  runBuild(edgeTex, ["Erin Patel", "fiona.flint@example.org"], edgeOut);
  const edgePdf = readFileSync(join(edgeOut, "resume.pdf"));
  await setupPdfWorker();
  const { validatePdf } = await import("../src/pdf.ts");

  await expect(
    validatePdf(edgePdf, 1, [
      "Erin Patel",
      "fiona.flint@example.org",
      "FIONA.FLINT@EXAMPLE.ORG",
      "erin+jobs@example.org",
      "416-555-0199",
      "(416) 555-0199",
      "416.555.0199",
      "416 555 0199",
      "4165550199",
      "+1 (647) 555-0123",
      "+1-647-555-0123",
      "+1 647.555.0123",
      "1-647-555-0123",
      "skills@1.10.1",
      "Engineer @ North Lake",
      "R&D Lab",
      "Expected May 2027",
      "25%",
      "2025",
    ]),
  ).resolves.toMatchObject({ text: expect.stringContaining("Erin Patel") });

  for (const rejected of [
    "erin@example.org",
    "jobs@example.org",
    "555-0199",
    "416-555-019",
    "+1 (416) 555-0199",
    "647-555-0123",
    "312-555-0188",
    "212-555-0144",
  ]) {
    await expect(
      validatePdf(edgePdf, 1, ["Erin Patel", rejected]),
      `expected ${rejected} to be rejected`,
    ).rejects.toThrow(/Missing expected text/);
  }
}, 300000);

test("build rejects stale drafts before and during compilation and preserves manual edits", async () => {
  await setupPdfWorker();
  const { build } = await import("../src/document.ts");
  const dir = scratch();
  const out = join(dir, "opening with spaces");
  const scratchTex = join(dir, "scratch resume.tex");
  const tex = fixture(resolve("skills/rezzy"), "resume");
  const expected = ["Erin Patel", "erin@example.org", "R&D Lab"];
  const bin = await compiler(false);

  // First build from absent working file succeeds.
  const firstState = sourceState(out, "resume");
  expect(firstState).toBe("absent");
  writeFileSync(scratchTex, tex);
  const first = await build(
    bin,
    scratchTex,
    "resume",
    1,
    expected,
    out,
    firstState,
    false,
    { noMoreEvidence: true },
  );
  expect(first.revision).toBe(join(out, "history/resume/001"));
  const firstPdf = readFileSync(join(out, "resume.pdf"));

  // Unchanged working file allows subsequent publish.
  const secondTex = tex.replace("Volunteer mentor.", "Lab volunteer mentor.");
  writeFileSync(scratchTex, secondTex);
  const unchangedState = sourceState(out, "resume");
  const second = await build(
    bin,
    scratchTex,
    "resume",
    1,
    expected,
    out,
    unchangedState,
    false,
    { noMoreEvidence: true },
  );
  expect(second.revision).toBe(join(out, "history/resume/002"));
  const secondPdf = readFileSync(join(out, "resume.pdf"));
  expect(secondPdf.equals(firstPdf)).toBe(false);

  // Manual edit after state capture is rejected before overwriting files or history.
  const staleState = sourceState(out, "resume");
  const manualEdit = secondTex.replace("Drone", "Manual Drone");
  writeFileSync(join(out, "resume.tex"), manualEdit);
  writeFileSync(
    scratchTex,
    secondTex.replace("Lab volunteer mentor.", "Stale draft edit."),
  );
  await expect(
    build(bin, scratchTex, "resume", 1, expected, out, staleState),
  ).rejects.toThrow(/Working resume\.tex changed.*preserved.*--state/s);
  expect(read(join(out, "resume.tex"))).toBe(manualEdit);
  expect(readFileSync(join(out, "resume.pdf")).equals(secondPdf)).toBe(true);
  expect(readdirSync(join(out, "history/resume")).sort()).toEqual([
    "001",
    "002",
  ]);

  // Concurrent edit during compilation is caught under the publish lock.
  if (process.platform !== "win32") {
    const midCompileState = sourceState(out, "resume");
    const concurrentEdit = manualEdit.replace(
      "Manual Drone",
      "Mid-Compile Drone",
    );
    const runner = join(dir, "mutate-compiler.mjs");
    const shim = join(dir, "mutate-compiler.sh");
    writeFileSync(
      runner,
      `import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
execFileSync(${JSON.stringify(bin)}, process.argv.slice(2), { stdio: "inherit" });
writeFileSync(${JSON.stringify(join(out, "resume.tex"))}, ${JSON.stringify(concurrentEdit)});
`,
    );
    writeFileSync(
      shim,
      `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(runner)} "$@"\n`,
    );
    chmodSync(shim, 0o700);
    writeFileSync(
      scratchTex,
      manualEdit.replace("Lab volunteer mentor.", "Raced draft."),
    );
    await expect(
      build(
        shim,
        scratchTex,
        "resume",
        1,
        expected,
        out,
        midCompileState,
        false,
        { noMoreEvidence: true },
      ),
    ).rejects.toThrow(/Working resume\.tex changed.*preserved.*--state/s);
    expect(read(join(out, "resume.tex"))).toBe(concurrentEdit);
    expect(readFileSync(join(out, "resume.pdf")).equals(secondPdf)).toBe(true);
    expect(readdirSync(join(out, "history/resume")).sort()).toEqual([
      "001",
      "002",
    ]);
    expect(existsSync(join(out, "history/resume/.publishing"))).toBe(false);
  }

  // Retry after re-reading working source and capturing fresh state succeeds.
  const latestWorking = read(join(out, "resume.tex"));
  const freshState = sourceState(out, "resume");
  const merged = latestWorking.replace(
    "Lab volunteer mentor.",
    "Merged final edit.",
  );
  writeFileSync(scratchTex, merged);
  const retried = await build(
    bin,
    scratchTex,
    "resume",
    1,
    expected,
    out,
    freshState,
    false,
    { noMoreEvidence: true },
  );
  expect(retried.revision).toBe(join(out, "history/resume/003"));
  expect(read(join(out, "resume.tex"))).toBe(merged);
  expect(read(join(out, "history/resume/003/resume.tex"))).toBe(merged);
}, 300000);
