import { expect, test } from "vitest";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, resolve } from "node:path";
import {
  scratch,
  read,
  skills,
  snapshotTree,
  fixture,
  assertLocalLinksExist,
} from "./helpers.ts";

const SKILLS_CLI_PACKAGE = "skills@1.10.1";

function runSkillsCli(args: string[], cwd: string) {
  const env = {
    ...process.env,
    DISABLE_TELEMETRY: "1",
    DO_NOT_TRACK: "1",
    npm_config_yes: "true",
  };
  try {
    return execFileSync("skills", args, {
      cwd,
      env,
      encoding: "utf8",
      timeout: 120000,
      stdio: "pipe",
    });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
  }
  const [command, prefix] =
    process.platform === "win32"
      ? ["cmd.exe", ["/d", "/s", "/c", "npx", "--yes", SKILLS_CLI_PACKAGE]]
      : ["npx", ["--yes", SKILLS_CLI_PACKAGE]];
  return execFileSync(command, [...prefix, ...args], {
    cwd,
    env,
    encoding: "utf8",
    timeout: 120000,
    stdio: "pipe",
  });
}

test("skills CLI installs the skill in isolation with referenced files and standalone runtime", () => {
  const repoRoot = resolve(".");
  const probeDir = scratch();
  const listed = runSkillsCli(["add", repoRoot, "--list"], probeDir);
  for (const name of skills) expect(listed).toContain(name);

  for (const name of skills) {
    const project = scratch();
    runSkillsCli(
      [
        "add",
        repoRoot,
        "--skill",
        name,
        "--agent",
        "claude-code",
        "--copy",
        "-y",
      ],
      project,
    );

    const installed = join(project, ".claude/skills", name);
    expect(existsSync(join(installed, "SKILL.md"))).toBe(true);
    const installedTree = snapshotTree(installed);
    expect(installedTree).toEqual(snapshotTree(resolve("skills", name)));
    assertLocalLinksExist(installed, Object.keys(installedTree));

    const helper = join(installed, "scripts/build.mjs");
    const home = scratch();
    const ws = execFileSync(process.execPath, [helper, "--workspace"], {
      cwd: project,
      env: { ...process.env, HOME: home, USERPROFILE: home },
      encoding: "utf8",
      timeout: 30000,
      stdio: "pipe",
    }).trim();
    expect(ws).toBe(join(home, "rezzy"));

    for (const kind of ["resume", "cover-letter"] as const) {
      const source = join(project, `${kind}-scratch.tex`);
      const out = join(project, `out-${kind}`);
      const tex = fixture(installed, kind);
      writeFileSync(source, tex);
      const args = [
        "--disallow-code-generation-from-strings",
        helper,
        "--kind",
        kind,
        "--source",
        source,
        "--out",
        out,
        "--base-state",
        "absent",
        "--expect",
        "Erin Patel",
        "--expect",
        "erin@example.org",
      ];
      if (kind === "resume")
        args.push(
          "--no-more-evidence",
          "--expect",
          "R&D Lab",
          "--expect",
          "Expected May 2027",
        );
      execFileSync(process.execPath, args, {
        cwd: project,
        encoding: "utf8",
        timeout: 180000,
        stdio: "pipe",
      });
      expect(
        readFileSync(join(out, `${kind}.pdf`))
          .subarray(0, 4)
          .toString(),
      ).toBe("%PDF");
      expect(read(join(out, `${kind}.tex`))).toBe(tex);
    }
  }
}, 300000);
