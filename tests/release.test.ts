import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test } from "vitest";
import {
  nextVersion,
  packageRelease,
  releaseTag,
  version,
} from "../tools/release.ts";

const temporary: string[] = [];
afterEach(() => {
  for (const dir of temporary.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "rezzy release "));
  temporary.push(root);
  const git = (...args: string[]) => execFileSync("git", args, { cwd: root });
  git("init", "-q");
  for (const dir of [
    ".claude-plugin",
    ".cursor-plugin",
    ".codex-plugin",
    "skills/rezzy",
    "agents/resume",
    "assets",
    ".agents/skills/local",
  ])
    mkdirSync(join(root, dir), { recursive: true });
  for (const file of [
    "package.json",
    ".claude-plugin/plugin.json",
    ".cursor-plugin/plugin.json",
    ".codex-plugin/plugin.json",
  ])
    writeFileSync(join(root, file), '{"name":"rezzy","version":"0.1.0"}\n');
  for (const file of [
    "skills/rezzy/SKILL.md",
    "agents/writer.md",
    "agents/resume/instructions.ts",
    "assets/logo.svg",
    "assets/composer.svg",
    ".agents/skills/local/SKILL.md",
    "LICENSE",
    "README.md",
  ])
    writeFileSync(join(root, file), "fixture\n");
  git("add", "-f", ".");
  git(
    "-c",
    "user.name=Test",
    "-c",
    "user.email=test@example.org",
    "-c",
    "commit.gpgsign=false",
    "commit",
    "-qm",
    "fixture",
  );
  return { root, git };
}

test("the package and every shipped plugin agree on a stable version", () => {
  expect(version(process.cwd())).toMatch(/^\d+\.\d+\.\d+$/);
});

test("bumps reset lower components and reject invalid input", () => {
  expect(nextVersion("1.9.9", "patch")).toBe("1.9.10");
  expect(nextVersion("1.9.9", "minor")).toBe("1.10.0");
  expect(nextVersion("1.9.9", "major")).toBe("2.0.0");
  expect(() => nextVersion("1.0.0", "other")).toThrow();
  expect(() => nextVersion("01.0.0", "patch")).toThrow();
});

test("first release, duplicate, bump, and stale version", () => {
  const { root, git } = fixture();
  expect(releaseTag(root)).toBe("v0.1.0");
  git("tag", "v0.1.0");
  expect(() => releaseTag(root)).toThrow(/bump/);
  expect(version(root, "minor")).toBe("0.2.0");
  expect(releaseTag(root)).toBe("v0.2.0");
  git("tag", "v0.10.0");
  expect(() => releaseTag(root)).toThrow(/0\.10\.0/);
});

test("manifest drift stops preparation before any writes", () => {
  const { root } = fixture();
  writeFileSync(
    join(root, ".cursor-plugin/plugin.json"),
    '{"version":"0.2.0"}',
  );
  expect(() => version(root, "major")).toThrow(/cursor/);
  expect(readFileSync(join(root, "package.json"), "utf8")).toContain("0.1.0");
});

test("archives are scoped to their installer and have matching checksums", () => {
  const { root } = fixture();
  const out = join(root, "artifacts");
  packageRelease(root, out);
  const sums = readFileSync(join(out, "SHA256SUMS"), "utf8").trim().split("\n");
  expect(sums).toHaveLength(4);
  for (const plugin of ["", "claude", "codex", "cursor"]) {
    const name = `rezzy${plugin ? "-" + plugin : ""}-0.1.0.zip`;
    const zip = join(out, name);
    const digest = createHash("sha256").update(readFileSync(zip)).digest("hex");
    expect(sums).toContain(`${digest}  ${name}`);
    const dest = join(out, plugin || "standalone");
    mkdirSync(dest);
    if (process.platform === "win32")
      execFileSync("tar", ["-xf", zip, "-C", dest]);
    else execFileSync("unzip", ["-q", zip, "-d", dest]);
    const has = (file: string) => existsSync(join(dest, file));
    expect(has(plugin ? "skills/rezzy/SKILL.md" : "rezzy/SKILL.md")).toBe(true);
    expect(has(plugin ? "LICENSE" : "rezzy/LICENSE")).toBe(true);
    expect(has("agents/resume/instructions.ts")).toBe(false);
    expect(has("agents/writer.md")).toBe(["claude", "cursor"].includes(plugin));
    for (const icon of ["logo", "composer"])
      expect(has(`assets/${icon}.svg`)).toBe(plugin === "codex");
    for (const target of ["claude", "codex", "cursor"])
      expect(has(`.${target}-plugin/plugin.json`)).toBe(target === plugin);
    expect(has(".agents") || has("README.md") || has("package.json")).toBe(
      false,
    );
  }
});

test.skipIf(process.platform === "win32")(
  "release dry run rejects missing checksums and mismatched archive contents",
  () => {
    const { root } = fixture();
    const out = join(root, "preview");
    mkdirSync(join(root, "tools"));
    writeFileSync(
      join(root, "tools/release.ts"),
      readFileSync("tools/release.ts"),
    );
    const verify = () =>
      execFileSync(
        "bash",
        [join(process.cwd(), "tools/verify-release.sh"), out],
        { cwd: root, stdio: "pipe" },
      );
    packageRelease(root, out);
    verify();

    const sums = join(out, "SHA256SUMS");
    const original = readFileSync(sums, "utf8");
    writeFileSync(sums, original.split("\n").slice(1).join("\n"));
    expect(verify).toThrow();
    writeFileSync(sums, original.replace(/^[a-f0-9]{64}/, "0".repeat(64)));
    expect(verify).toThrow();
    writeFileSync(sums, original);
    writeFileSync(join(root, "skills/rezzy/SKILL.md"), "changed\n");
    expect(verify).toThrow();
  },
);
