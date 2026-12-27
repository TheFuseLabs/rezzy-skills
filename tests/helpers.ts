import { createHash } from "node:crypto";
import { expect, afterEach } from "vitest";
import {
  existsSync,
  lstatSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
} from "node:fs";
import { dirname, join, posix, relative, resolve } from "node:path";
import { tmpdir } from "node:os";

const temporary: string[] = [];
export function scratch() {
  const root = mkdtempSync(join(tmpdir(), "rezzy-test-"));
  temporary.push(root);
  return root;
}
afterEach(() => {
  for (const path of temporary.splice(0))
    rmSync(path, { recursive: true, force: true });
});
export const read = (p: string) => readFileSync(p, "utf8");
export const skills = ["rezzy"];

export function snapshotTree(
  root: string,
  prefix = "",
): Record<string, string> {
  const out: Record<string, string> = {};
  const entries = readdirSync(root, { withFileTypes: true }).sort((a, b) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
  );
  for (const entry of entries) {
    const full = join(root, entry.name);
    const rel = prefix ? posix.join(prefix, entry.name) : entry.name;
    const stats = lstatSync(full);
    expect(stats.isSymbolicLink(), `unexpected symlink: ${rel}`).toBe(false);
    if (stats.isDirectory()) {
      Object.assign(out, snapshotTree(full, rel));
    } else if (stats.isFile()) {
      out[rel] = createHash("sha256").update(readFileSync(full)).digest("hex");
    }
  }
  return out;
}

export function fixture(root: string, kind: string) {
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
    SKILLS: String.raw`CAD, MATLAB
\ifdim\dimexpr\itemsep+\parsep\relax>0pt\errmessage{Extra space between skill rows}\fi`,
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

export function assertLocalLinksExist(skillRoot: string, files: string[]) {
  const normalizedRoot = resolve(skillRoot);
  for (const rel of files) {
    if (!rel.endsWith(".md")) continue;
    const filePath = join(normalizedRoot, rel);
    for (const [, target] of read(filePath).matchAll(/\]\(([^)]+)\)/g)) {
      if (/^[a-z]+:/i.test(target) || target.startsWith("#")) continue;
      const clean = target.split("#")[0];
      const resolved = resolve(dirname(filePath), clean);
      const relToRoot = relative(normalizedRoot, resolved);
      expect(
        relToRoot.startsWith("..") || relToRoot === "",
        `link escapes skill root in ${rel}: ${target}`,
      ).toBe(false);
      expect(
        existsSync(resolved) && !lstatSync(resolved).isSymbolicLink(),
        `missing or symlinked reference in ${rel}: ${target}`,
      ).toBe(true);
    }
  }
}
