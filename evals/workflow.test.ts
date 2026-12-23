import { expect, test, afterEach } from "vitest";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
  cpSync,
} from "node:fs";
import { execFileSync } from "node:child_process";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { parse } from "yaml";
import { application, workspace } from "../src/workspace.ts";
import { publish } from "../src/history.ts";

const temporary: string[] = [];
function scratch() {
  const root = mkdtempSync(join(tmpdir(), "rezzy-test-"));
  temporary.push(root);
  return root;
}
afterEach(() => {
  for (const path of temporary.splice(0))
    rmSync(path, { recursive: true, force: true });
});
const read = (p: string) => readFileSync(p, "utf8");
const skills = ["rezzy", "rezzy-cover-letter", "rezzy-review"];

test("each skill is independently readable and references only installed files", () => {
  for (const name of skills) {
    const root = resolve("skills", name);
    const body = read(join(root, "SKILL.md"));
    const metadata = parse(body.split("---")[1]);
    expect(metadata.name).toBe(name);
    expect(metadata.description.length).toBeLessThanOrEqual(1024);
    expect(
      parse(read(join(root, "agents/openai.yaml"))).interface.default_prompt,
    ).toContain("$" + name);
    for (const [, path] of body.matchAll(/\]\(([^)]+)\)/g))
      expect(existsSync(join(root, path)), path).toBe(true);
  }
  expect(readdirSync("skills").sort()).toEqual(skills);
  for (const host of ["claude", "cursor", "codex"]) {
    const manifest = JSON.parse(read("." + host + "-plugin/plugin.json"));
    expect(manifest.name).toBe("rezzy");
    expect(manifest.skills ?? "./skills/").toBe("./skills/");
  }
  for (const file of [
    ".agents/plugins/marketplace.json",
    ".claude-plugin/marketplace.json",
    ".cursor-plugin/marketplace.json",
  ]) {
    const { plugins } = JSON.parse(read(file));
    expect(plugins.map((p: { name: string }) => p.name)).toEqual(["rezzy"]);
  }
});

test("workspace stays private and allocates distinct openings", () => {
  const home = scratch();
  expect(workspace(home)).toBe(join(home, "rezzy"));
  mkdirSync(join(home, ".rezzy"));
  writeFileSync(
    join(home, ".rezzy/config.toml"),
    'workspace = "~/Documents/Career"',
  );
  const root = workspace(home);
  expect(root).toBe(join(home, "Documents/Career"));
  const a = () =>
    application(root, "../Boeing", "Mechanical Engineer", "REQ-102");
  expect(a()).toBe(
    join(root, "applications/boeing/mechanical-engineer-req-102"),
  );
  expect(a()).not.toBe(
    application(root, "Boeing", "Mechanical Engineer", "103"),
  );
  const date = new Date(2026, 11, 23);
  const next = () =>
    application(root, "Boeing", "Mechanical Engineer", undefined, date);
  expect(next()).toMatch(/-2026-12-23-01$/);
  expect(next()).toMatch(/-2026-12-23-02$/);
});

test("snapshots survive manual edits, separate histories and locked writes", () => {
  const root = scratch();
  const save = (value: string) =>
    publish(root, "resume", Buffer.from(value), Buffer.from("pdf " + value));
  const first = save("one");
  writeFileSync(join(root, "resume.tex"), "hand edit");
  const second = save(read(join(root, "resume.tex")));
  expect(read(join(first, "resume.tex"))).toBe("one");
  expect(read(join(second, "resume.pdf"))).toBe("pdf hand edit");
  expect(
    publish(root, "cover-letter", Buffer.from("a"), Buffer.from("b")),
  ).toBe(join(root, "history/cover-letter/001"));
  mkdirSync(join(root, "history/resume/.publishing"));
  expect(() => save("bad")).toThrow();
  expect(read(join(root, "resume.pdf"))).toBe("pdf hand edit");
});

function fixture(root: string, kind: string) {
  const fields: Record<string, string> = {
    NAME: "Erin Patel",
    CONTACT: "erin@example.org",
    SUMMARY: "Mechanical engineer working on flight tests.",
    WORKDATES: "May 2025 -- August 2025",
    DEGREE: "BEng Mechanical Engineering",
    DATES: "Expected May 2027",
    INSTITUTION: "North Lake University",
    LOCATION: "Toronto, ON",
    COURSES: "Dynamics, Controls",
    TITLE: "Test Intern",
    EMPLOYER: "R\\&D Lab",
    WORK: "Built a fixture for measuring deflection at 25\\% load.",
    PROJECT: "Drone",
    TOOLS: "CAD",
    CONTRIBUTION: "Designed the landing gear.",
    CATEGORY: "Tools",
    SKILLS: "CAD, MATLAB",
    ACTIVITY: "Volunteer mentor.",
    DATE: "May 12, 2026",
    ADDRESS: "Flight Lab",
    RECIPIENT: "Hiring Manager",
    OPENING: "I designed landing gear for a student drone.",
    EVIDENCE: "I used a fixture to measure deflection under load.",
    CLOSING: "I would like to discuss your flight test program.",
  };
  return read(join(root, "assets", kind + ".tex")).replace(
    /REZZY-([A-Z]+)/g,
    (key, k) => fields[k] ?? key,
  );
}

test("installed full and standalone skills compile without a local node_modules", () => {
  const dir = scratch();
  const out = join(dir, "opening");
  for (const [name, kind] of [
    ["rezzy", "resume"],
    ["rezzy", "cover-letter"],
    ["rezzy-cover-letter", "cover-letter"],
  ]) {
    const root = join(dir, name);
    cpSync(join("skills", name), root, { recursive: true });
    const file = join(dir, "scratch.tex");
    const tex = fixture(root, kind);
    const args = [
      join(root, "scripts/build.mjs"),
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
    const run = (text: string, extra: string[] = []) => {
      writeFileSync(file, text);
      return execFileSync(process.execPath, [...args, ...extra], {
        cwd: dir,
        encoding: "utf8",
        timeout: 180000,
        stdio: "pipe",
      });
    };
    run(tex);
    const pdf = readFileSync(join(out, kind + ".pdf"));
    expect(pdf.subarray(0, 4).toString()).toBe("%PDF");
    expect(read(join(out, kind + ".tex"))).toBe(tex);
    if (kind === "resume") {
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
      expect(() => run(tex.replace("{Projects}", "{Education}"))).toThrow(
        /section names/,
      );
      expect(readFileSync(join(out, "resume.pdf")).equals(pdf)).toBe(true);
      expect(readdirSync(join(out, "history/resume"))).toEqual(["001"]);
      run(second, ["--pages", "2"]);
      expect(read(join(out, "history/resume/002/resume.tex"))).toBe(second);
    }
  }
  expect(readdirSync(join(out, "history/cover-letter")).sort()).toEqual([
    "001",
    "002",
  ]);
}, 300000);
