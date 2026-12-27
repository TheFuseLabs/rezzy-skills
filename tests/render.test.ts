import { expect, test } from "vitest";
import {
  existsSync,
  readFileSync,
  readdirSync,
  writeFileSync,
  cpSync,
} from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { join } from "node:path";
import { scratch, read, fixture } from "./helpers.ts";

test("installed skill compiles résumé and cover letter without a local node_modules", () => {
  const dir = scratch();
  const out = join(dir, "opening");
  const root = join(dir, "rezzy");
  cpSync(join("skills", "rezzy"), root, { recursive: true });
  for (const kind of ["resume", "cover-letter"]) {
    const file = join(dir, "scratch.tex");
    const tex = fixture(root, kind);
    writeFileSync(file, tex);
    const helper = join(root, "scripts/build.mjs");
    const readState = () =>
      execFileSync(process.execPath, [helper, "--state", out, "--kind", kind], {
        cwd: dir,
        encoding: "utf8",
        timeout: 30000,
        stdio: "pipe",
      }).trim();
    const args = [
      helper,
      "--kind",
      kind,
      "--source",
      file,
      "--out",
      out,
      "--expect",
      "Erin Patel",
      "--expect",
      "erin@example.org",
    ];
    if (kind === "resume")
      args.push("--expect", "R&D Lab", "--expect", "Expected May 2027");
    const run = (
      text: string,
      extra: string[] = [],
      baseState = readState(),
    ) => {
      writeFileSync(file, text);
      return execFileSync(
        process.execPath,
        [...args, "--base-state", baseState, ...extra],
        {
          cwd: dir,
          encoding: "utf8",
          timeout: 180000,
          stdio: "pipe",
        },
      );
    };
    const check = spawnSync(
      process.execPath,
      [
        join(root, "scripts/build.mjs"),
        "--kind",
        kind,
        "--source",
        file,
        "--check",
        "--expect",
        "Erin Patel",
        "--expect",
        "erin@example.org",
        ...(kind === "resume"
          ? ["--expect", "R&D Lab", "--expect", "Expected May 2027"]
          : []),
      ],
      { cwd: dir, encoding: "utf8", timeout: 180000, stdio: "pipe" },
    );
    expect(check.status, check.error?.message ?? check.stderr).toBe(0);
    expect(check.stderr).toBe("");
    expect(check.stdout).toContain("pages: 1");
    // The preceding check warmed the TeX cache. Publish without network access.
    args.push("--only-cached");
    expect(existsSync(join(out, kind + ".pdf"))).toBe(false);

    expect(readState()).toBe("absent");
    run(tex);
    const pdf = readFileSync(join(out, kind + ".pdf"));
    expect(pdf.subarray(0, 4).toString()).toBe("%PDF");
    expect(read(join(out, kind + ".tex"))).toBe(tex);
    if (kind === "resume") {
      expect(() =>
        execFileSync(process.execPath, args, {
          cwd: dir,
          encoding: "utf8",
          timeout: 30000,
          stdio: "pipe",
        }),
      ).toThrow(/Supply --base-state/);
      expect(() =>
        execFileSync(
          process.execPath,
          [
            helper,
            "--kind",
            kind,
            "--source",
            file,
            "--check",
            "--base-state",
            readState(),
            "--expect",
            "Erin Patel",
            "--expect",
            "erin@example.org",
          ],
          {
            cwd: dir,
            encoding: "utf8",
            timeout: 30000,
            stdio: "pipe",
          },
        ),
      ).toThrow(/Use --base-state with --out/);
      const second = tex.replace(
        "\\end{document}",
        "\\newpage\\noindent Second page\\end{document}",
      );
      expect(() => run(second)).toThrow(/Expected 1 page/);
      expect(() => run(tex.replace("Erin Patel", "Other Person"))).toThrow(
        /Missing expected text/,
      );
      expect(() => run(tex.replace("Expected May 2027", "May 2026"))).toThrow(
        /Missing expected text/,
      );
      expect(() => run(tex.replace("Drone", "X".repeat(180)))).toThrow(
        /Overfull/,
      );
      expect(() => run(tex.replace("Drone", "REZZY-PROJECT"))).toThrow(
        /Unfilled/,
      );
      expect(() => run(tex.replace("25\\% load.", "25\\% REZZY-WORK"))).toThrow(
        /Unfilled/,
      );
      expect(() =>
        run(tex.replace("25\\% load.", "\\\\\\% REZZY-WORK")),
      ).toThrow(/Unfilled/);
      expect(() => run(tex.replace("{Projects}", "{Education}"))).toThrow(
        /section names/,
      );
      expect(readFileSync(join(out, "resume.pdf")).equals(pdf)).toBe(true);
      expect(readdirSync(join(out, "history/resume"))).toEqual(["001"]);
      const staleState = readState();
      const manualTex = tex.replace("Volunteer mentor.", "Manual mentor.");
      writeFileSync(join(out, "resume.tex"), manualTex);
      expect(() =>
        run(tex.replace("Volunteer mentor.", "Stale draft."), [], staleState),
      ).toThrow(/Working resume\.tex changed.*preserved.*--state/s);
      expect(read(join(out, "resume.tex"))).toBe(manualTex);
      expect(readFileSync(join(out, "resume.pdf")).equals(pdf)).toBe(true);
      expect(readdirSync(join(out, "history/resume"))).toEqual(["001"]);
      run(second, ["--pages", "2"]);
      expect(read(join(out, "history/resume/002/resume.tex"))).toBe(second);
      const commented = tex
        .replace(
          "\\section{Education}",
          "% \\section{Education}\n% REZZY-LEGACY\n\\section{Education}",
        )
        .replace(
          "\\\\ \\vspace{1pt}",
          "\\\\% \\section{Education} REZZY-EVEN\n\\vspace{1pt}",
        )
        .replace("25\\% load.", "25\\%% REZZY-INLINE\nload.");
      run(commented);
      expect(read(join(out, "history/resume/003/resume.tex"))).toBe(commented);
    }
  }
  expect(readdirSync(join(out, "history/cover-letter")).sort()).toEqual([
    "001",
  ]);
}, 300000);
