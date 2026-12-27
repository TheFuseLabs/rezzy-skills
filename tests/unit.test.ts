import DOMMatrix from "@thednp/dommatrix";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { application, workspace } from "../src/workspace.ts";

if (!("DOMMatrix" in globalThis)) {
  (globalThis as Record<string, unknown>).DOMMatrix = DOMMatrix;
}
const { build, checkLog, orderOK } = await import("../src/document.ts");

const temporary: string[] = [];
function scratch() {
  const root = mkdtempSync(join(tmpdir(), "rezzy-unit-"));
  temporary.push(root);
  return root;
}
afterEach(() => {
  for (const path of temporary.splice(0))
    rmSync(path, { recursive: true, force: true });
});

const texSections = (...names: string[]) =>
  names.map((name) => `\\section{${name}}`).join("\n");

describe("orderOK", () => {
  test("accepts valid student and experienced section orders", () => {
    expect(
      orderOK(
        texSections(
          "Professional Summary",
          "Education",
          "Experience",
          "Projects",
          "Relevant Skills",
          "Extra Curriculars and Achievements",
        ),
      ),
    ).toBe(true);
    expect(
      orderOK(
        texSections("Education", "Experience", "Projects", "Relevant Skills"),
      ),
    ).toBe(true);
    expect(
      orderOK(
        texSections(
          "Professional Summary",
          "Experience",
          "Projects",
          "Education",
          "Relevant Skills",
        ),
      ),
    ).toBe(true);
    expect(
      orderOK(texSections("Education", "Projects", "Relevant Skills")),
    ).toBe(true);
    expect(orderOK("\\section*{Education}\n\\section*{Relevant Skills}")).toBe(
      true,
    );
  });

  test("rejects invalid ordering, unknown names, duplicates, and empty docs", () => {
    expect(orderOK("")).toBe(false);
    expect(
      orderOK(texSections("Projects", "Education", "Relevant Skills")),
    ).toBe(false);
    expect(
      orderOK(texSections("Relevant Skills", "Experience", "Education")),
    ).toBe(false);
    expect(orderOK(texSections("Education", "Work History"))).toBe(false);
    expect(orderOK(texSections("Education", "Education"))).toBe(false);
  });
});

describe("checkLog", () => {
  test("passes clean logs and reports TeX layout, font, and fatal errors", () => {
    expect(() =>
      checkLog("This is XeTeX\nOutput written on document.pdf (1 page)."),
    ).not.toThrow();
    expect(() => checkLog("Overfull \\hbox (12.0pt too wide)")).toThrow(
      /Overfull \\hbox/,
    );
    expect(() => checkLog("Overfull \\vbox (4.0pt too high)")).toThrow(
      /Overfull \\vbox/,
    );
    expect(() =>
      checkLog("Missing character: There is no Ω in font cmr10!"),
    ).toThrow(/Missing character:/);
    expect(() => checkLog("! Undefined control sequence.")).toThrow(
      /Undefined control sequence/,
    );
  });

  test("caps reported log errors at 8 lines", () => {
    const log = Array.from(
      { length: 12 },
      (_, i) => `Overfull \\hbox (${i + 1}pt too wide)`,
    ).join("\n");
    let message = "";
    try {
      checkLog(log);
    } catch (err) {
      message = (err as Error).message;
    }
    expect(message.split("\n")).toHaveLength(8);
  });
});

describe("workspace and application allocation", () => {
  test("parses quoted absolute paths, ignores comments, and rejects invalid config", () => {
    const home = scratch();
    const configDir = join(home, ".rezzy");
    const configPath = join(configDir, "config.toml");
    mkdirSync(configDir);

    writeFileSync(configPath, "# empty config\nother = 'value'\n");
    expect(workspace(home)).toBe(join(home, "rezzy"));

    const abs = resolve(home, "career-files");
    writeFileSync(configPath, `workspace = '${abs}' # comment\n`);
    expect(workspace(home)).toBe(abs);

    writeFileSync(configPath, 'workspace = "relative/path"\n');
    expect(() => workspace(home)).toThrow(/quoted absolute workspace path/);

    writeFileSync(configPath, "workspace = ~/Documents/rezzy\n");
    expect(() => workspace(home)).toThrow(/quoted absolute workspace path/);
  });

  test("normalizes posting IDs, guards Windows reserved names, and rejects empty slugs", () => {
    const root = scratch();
    expect(application(root, "Acme", "Controls Engineer", "req_42")).toBe(
      join(root, "applications/acme/controls-engineer-req-42"),
    );
    expect(application(root, "Acme", "Controls Engineer", "REQ 99")).toBe(
      join(root, "applications/acme/controls-engineer-req-99"),
    );
    expect(application(root, "CON", "NUL", "com1")).toBe(
      join(root, "applications/_con/_nul-req-_com1"),
    );
    expect(() => application(root, "!!!", "Engineer")).toThrow(
      /Missing company or role/,
    );
    expect(() => application(root, "Acme", "   ")).toThrow(
      /Missing company or role/,
    );
  });
});

describe("CLI and build input validation", () => {
  const cli = resolve("skills/rezzy/scripts/build.mjs");
  const runCli = (args: string[], input = "") =>
    execFileSync(process.execPath, [cli, ...args], {
      input,
      encoding: "utf8",
      stdio: "pipe",
    });

  test("requires private checks on stdin before compilation", () => {
    const args = ["--source", "doc.tex", "--kind", "resume", "--check"];
    for (const input of ["", "Erin Patel\n", "Erin Patel\n   \nR&D Lab"])
      expect(() => runCli(args, input)).toThrow(/stdin/);
    expect(() => runCli([...args, "--expect", "legacy"])).toThrow(
      /Unknown option/,
    );
  });

  test("rejects missing or conflicting CLI flags", () => {
    expect(() => runCli([])).toThrow(/Supply --source/);
    expect(() =>
      runCli(["--source", "doc.tex", "--kind", "letter", "--check"]),
    ).toThrow(/Supply --source/);
    expect(() =>
      runCli([
        "--source",
        "doc.tex",
        "--kind",
        "resume",
        "--check",
        "--out",
        "out",
      ]),
    ).toThrow(/Supply --source/);
    expect(() => runCli(["--source", "doc.tex", "--kind", "resume"])).toThrow(
      /Supply --source/,
    );
  });

  test("rejects invalid page targets and missing expected fields before compiling", async () => {
    const dir = scratch();
    const file = join(dir, "doc.tex");
    writeFileSync(file, "\\section{Education}");
    await expect(
      build("unused", file, "resume", 0, ["Erin Patel", "erin@example.org"]),
    ).rejects.toThrow(/positive page target/);
    await expect(
      build("unused", file, "resume", 1.5, ["Erin Patel", "erin@example.org"]),
    ).rejects.toThrow(/positive page target/);
    await expect(
      build("unused", file, "resume", 1, ["Erin Patel"]),
    ).rejects.toThrow(/positive page target/);
  });
});

describe("standalone compilation", () => {
  test.each([
    String.raw`\input{other.tex}`,
    String.raw`\includegraphics{portrait.pdf}`,
    String.raw`\openout1=another-file`,
    String.raw`\immediate\write18{example}`,
  ])(
    "rejects direct external directives before invoking Tectonic: %s",
    async (directive) => {
      const file = join(scratch(), "letter.tex");
      writeFileSync(file, "Erin Patel\n" + directive);
      await expect(
        build("unused", file, "cover-letter", 1, [
          "Erin Patel",
          "erin@example.org",
        ]),
      ).rejects.toThrow(/standalone Rezzy template/);
    },
  );
});
