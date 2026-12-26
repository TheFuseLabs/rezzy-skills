import { createHash } from "node:crypto";
import { expect, test, afterEach } from "vitest";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
  cpSync,
} from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join, posix, relative, resolve } from "node:path";
import { tmpdir } from "node:os";
import { parse } from "yaml";
import { application, workspace } from "../src/workspace.ts";
import { publish } from "../src/history.ts";
import { DOMMatrix } from "../src/matrix.ts";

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

function snapshotTree(root: string, prefix = ""): Record<string, string> {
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

test("build is deterministic, avoids symlinks and prunes stale outputs", () => {
  const root = scratch();
  for (const entry of ["agents", "shared", "skills", "src", "tsconfig.json"])
    cpSync(entry, join(root, entry), { recursive: true });

  const runBuild = () =>
    execFileSync(
      process.execPath,
      [resolve("tools/build.mjs"), "--root", root],
      {
        encoding: "utf8",
        stdio: "pipe",
      },
    );

  writeFileSync(join(root, "skills/rezzy/references/stale.md"), "stale");
  mkdirSync(join(root, "skills/rezzy/scripts/stale-dir"), { recursive: true });
  writeFileSync(join(root, "skills/rezzy/scripts/stale-dir/stale.mjs"), "x");
  writeFileSync(join(root, "skills/rezzy-cover-letter/assets/stale.tex"), "x");
  writeFileSync(join(root, "skills/rezzy-review/references/stale.md"), "x");
  mkdirSync(join(root, "skills/rezzy-review/scripts"), { recursive: true });
  writeFileSync(join(root, "skills/rezzy-review/scripts/stale.mjs"), "x");
  writeFileSync(
    join(root, "skills/rezzy-cover-letter/references/workspace.md"),
    "corrupted",
  );
  try {
    symlinkSync(
      join(root, "shared/references/workspace.md"),
      join(root, "skills/rezzy/references/external-link.md"),
    );
  } catch (err) {
    if (
      process.platform !== "win32" ||
      (err as NodeJS.ErrnoException).code !== "EPERM"
    )
      throw err;
  }

  runBuild();
  const first = snapshotTree(join(root, "skills"));
  expect(first).toEqual(snapshotTree(resolve("skills")));
  expect(existsSync(join(root, "skills/rezzy/scripts/stale-dir"))).toBe(false);
  expect(existsSync(join(root, "skills/rezzy-review/scripts"))).toBe(false);

  // Add then remove a shared file to confirm deleted shared inputs are pruned.
  const tempShared = join(root, "shared/references/temporary.md");
  writeFileSync(tempShared, "# Temporary\n");
  runBuild();
  expect(existsSync(join(root, "skills/rezzy/references/temporary.md"))).toBe(
    true,
  );
  expect(
    existsSync(join(root, "skills/rezzy-cover-letter/references/temporary.md")),
  ).toBe(true);
  rmSync(tempShared);
  runBuild();
  const second = snapshotTree(join(root, "skills"));
  expect(second).toEqual(first);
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
        "--out",
        dest,
        ...expected.flatMap((value) => ["--expect", value]),
      ],
      { cwd: dir, encoding: "utf8", timeout: 180000, stdio: "pipe" },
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
  globalThis.DOMMatrix ??= DOMMatrix as unknown as typeof globalThis.DOMMatrix;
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
  ).resolves.toContain("Erin Patel");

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

function assertLocalLinksExist(skillRoot: string, files: string[]) {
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

test("skills CLI installs each skill in isolation with referenced files and standalone runtime", () => {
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
        "--bypass-audit",
      ],
      project,
    );

    const installed = join(project, ".claude/skills", name);
    expect(existsSync(join(installed, "SKILL.md"))).toBe(true);
    const installedTree = snapshotTree(installed);
    expect(installedTree).toEqual(snapshotTree(resolve("skills", name)));
    assertLocalLinksExist(installed, Object.keys(installedTree));

    if (name === "rezzy" || name === "rezzy-cover-letter") {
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

      const kinds =
        name === "rezzy"
          ? (["resume", "cover-letter"] as const)
          : (["cover-letter"] as const);
      for (const kind of kinds) {
        const source = join(project, `${kind}-scratch.tex`);
        const out = join(project, `out-${kind}`);
        const tex = fixture(installed, kind);
        writeFileSync(source, tex);
        const args = [
          helper,
          "--kind",
          kind,
          "--source",
          source,
          "--out",
          out,
          "--expect",
          "Erin Patel",
          "--expect",
          "erin@example.org",
        ];
        if (kind === "resume")
          args.push("--expect", "R&D Lab", "--expect", "Expected May 2027");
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
  }
}, 300000);
