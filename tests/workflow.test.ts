import { expect, test } from "vitest";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  realpathSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
  cpSync,
} from "node:fs";
import { execFileSync } from "node:child_process";
import { delimiter, dirname, join, relative, resolve } from "node:path";
import { application, workspace } from "../src/workspace.ts";
import { publish, sourceState } from "../src/history.ts";
import { scratch, read, snapshotTree } from "./helpers.ts";

test("workspace commands run with only the Rezzy helper installed", () => {
  const home = scratch();
  const helper = join(home, "build.mjs");
  cpSync("skills/rezzy/scripts/build.mjs", helper);
  expect(read(helper)).not.toMatch(/atob\(|fromBase64\(|pdfjs-dist/);
  const result = execFileSync(process.execPath, [helper, "--workspace"], {
    cwd: home,
    env: { ...process.env, HOME: home, USERPROFILE: home },
    encoding: "utf8",
  });
  expect(result.trim()).toBe(join(home, "rezzy"));
});

test("build is deterministic, preserves unknown files, enforces symlink safety and prunes known outputs", () => {
  const root = join(scratch(), "safe build root");
  mkdirSync(root, { recursive: true });
  for (const entry of ["agents", "skills", "src", "tsconfig.json", "tools"])
    cpSync(entry, join(root, entry), { recursive: true });

  symlinkSync(resolve("node_modules"), join(root, "node_modules"), "junction");

  const runBuild = () =>
    execFileSync(
      process.execPath,
      [resolve("tools/build.mjs"), "--root", root],
      {
        encoding: "utf8",
        stdio: "pipe",
      },
    );

  const expectBuildError = (pattern: RegExp) => {
    let caught: unknown;
    try {
      runBuild();
    } catch (err) {
      caught = err;
    }
    expect(caught, `expected build to fail matching ${pattern}`).toBeTruthy();
    const stderr = String(
      (caught as { stderr?: string | Buffer }).stderr ?? caught,
    );
    expect(stderr).toMatch(pattern);
    return stderr;
  };

  // Unregistered source files and unexpected directories must be preserved and flagged.
  const newTemplate = join(root, "skills/rezzy/assets/new-template.tex");
  const coverDraft = join(root, "skills/rezzy/assets/draft.tex");
  const nestedUnknown = join(root, "skills/rezzy/scripts/extra-dir/note.txt");
  const emptyDir = join(root, "skills/rezzy/drafts");
  writeFileSync(newTemplate, "% unregistered template\n");
  writeFileSync(coverDraft, "% draft\n");
  mkdirSync(dirname(nestedUnknown), { recursive: true });
  writeFileSync(nestedUnknown, "keep me");
  mkdirSync(emptyDir, { recursive: true });

  const unknownErr = expectBuildError(/Unexpected file\(s\) in skills\//);
  expect(unknownErr).toContain("skills/rezzy/assets/new-template.tex");
  expect(unknownErr).toContain("skills/rezzy/assets/draft.tex");
  expect(unknownErr).toContain("skills/rezzy/scripts/extra-dir/note.txt");
  expect(unknownErr).toContain("skills/rezzy/drafts/");
  expect(unknownErr).toContain("SKILLS.<skill>.owned");
  expect(read(newTemplate)).toBe("% unregistered template\n");
  expect(read(coverDraft)).toBe("% draft\n");
  expect(read(nestedUnknown)).toBe("keep me");
  expect(existsSync(emptyDir)).toBe(true);

  rmSync(newTemplate);
  rmSync(coverDraft);
  rmSync(join(root, "skills/rezzy/scripts/extra-dir"), { recursive: true });
  rmSync(emptyDir, { recursive: true });

  // Unexpected symlinks are refused and preserved; symlinks at generated outputs are replaced.
  const externalLink = join(root, "skills/rezzy/references/external-link.md");
  const linkedDir = join(root, "skills/rezzy/linked-dir");
  let symlinksSupported = true;
  try {
    symlinkSync(
      join(root, "skills/rezzy/references/workspace.md"),
      externalLink,
    );
    symlinkSync(join(root, "agents"), linkedDir, "dir");
  } catch (err) {
    rmSync(externalLink, { force: true });
    rmSync(linkedDir, { force: true });
    if (
      process.platform !== "win32" ||
      (err as NodeJS.ErrnoException).code !== "EPERM"
    )
      throw err;
    symlinksSupported = false;
  }

  if (symlinksSupported) {
    const symlinkErr = expectBuildError(/Refusing symlink\(s\) in skills\//);
    expect(symlinkErr).toContain("skills/rezzy/references/external-link.md");
    expect(symlinkErr).toContain("skills/rezzy/linked-dir");
    expect(lstatSync(externalLink).isSymbolicLink()).toBe(true);
    expect(lstatSync(linkedDir).isSymbolicLink()).toBe(true);
    rmSync(externalLink);
    rmSync(linkedDir);

    // Symlinks (including dangling ones) at generated output paths are safely replaced.
    const genLink = join(root, "skills/rezzy/references/specialists.md");
    rmSync(genLink);
    symlinkSync(join(root, "skills/rezzy/references/workspace.md"), genLink);
    const danglingGenLink = join(root, "skills/rezzy/scripts/THIRD-PARTY.txt");
    rmSync(danglingGenLink);
    symlinkSync(join(root, "does-not-exist.md"), danglingGenLink);
  }

  writeFileSync(join(root, "skills/rezzy/scripts/build.mjs"), "corrupted");

  runBuild();
  const first = snapshotTree(join(root, "skills"));
  expect(first).toEqual(snapshotTree(resolve("skills")));

  const manifestPath = join(root, "tools/build-manifest.json");
  const manifest = JSON.parse(read(manifestPath));
  const stale = "references/nested/temporary.md";
  manifest.rezzy.push(stale);
  writeFileSync(manifestPath, JSON.stringify(manifest));
  const oldFile = join(root, "skills/rezzy", stale);
  mkdirSync(dirname(oldFile), { recursive: true });
  writeFileSync(oldFile, "old output");
  runBuild();
  expect(existsSync(dirname(oldFile))).toBe(false);
  expect(snapshotTree(join(root, "skills"))).toEqual(first);
  expect(read(manifestPath)).toBe(read("tools/build-manifest.json"));

  writeFileSync(manifestPath, JSON.stringify({ rezzy: ["../escape.txt"] }));
  expectBuildError(/Invalid path in build manifest/);
});

test("only explicit note creation initializes career memory", () => {
  const home = scratch();
  const run = (args: string[], input = "") =>
    execFileSync(
      process.execPath,
      [resolve("skills/rezzy/scripts/build.mjs"), ...args],
      {
        env: { ...process.env, HOME: home, USERPROFILE: home },
        encoding: "utf8",
        stdio: "pipe",
        input,
      },
    ).trim();
  const root = run(["--workspace"]);
  expect(root).toBe(join(home, "rezzy"));
  expect(existsSync(root)).toBe(false);
  mkdirSync(join(home, ".rezzy"));
  writeFileSync(
    join(home, ".rezzy", "config.toml"),
    'workspace = "~/Career notes"',
  );
  const profile = join(home, "Career notes", "profile");
  run(["--company", "Acme", "--role", "Engineer"]);
  const args = ["--create-note", "overview.md"];
  const note = "# Erin Patel\n";
  expect(() => run([...args, "--workspace"], note)).toThrow(/alone/);
  expect(() => run(["--create-note", "../other.md"], note)).toThrow(/Choose/);
  expect(() => run(args, "  ")).toThrow(/non-empty/);
  expect(existsSync(profile)).toBe(false);
  const file = run(args, note);
  expect(file).toBe(join(profile, "overview.md"));
  expect(readdirSync(profile)).toEqual(["overview.md"]);
  expect(() => run(args, "replacement")).toThrow(/EEXIST/);
  expect(read(file)).toBe(note);
  const guide = read("skills/rezzy/references/workspace.md");
  for (const [, name] of guide.matchAll(/^\| (\w+\.md)\s*\|/gm)) {
    if (name !== "overview.md")
      expect(run(["--create-note", name], note)).toBe(join(profile, name));
  }
  if (process.platform !== "win32") {
    expect(lstatSync(profile).mode & 0o077).toBe(0);
    expect(lstatSync(file).mode & 0o077).toBe(0);
  }
  expect(existsSync(root)).toBe(false);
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

test("posting IDs preserve distinct identities, stable reuse and legacy documents", () => {
  const root = join(scratch(), "My Career Workspace");
  const legacyReq = join(
    root,
    "applications/boeing/mechanical-engineer-req-102",
  );
  mkdirSync(legacyReq, { recursive: true });
  writeFileSync(join(legacyReq, "resume.tex"), "legacy req-102");

  expect(application(root, "Boeing", "Mechanical Engineer", "REQ-102")).toBe(
    legacyReq,
  );
  expect(application(root, "Boeing", "Mechanical Engineer", "102")).toBe(
    legacyReq,
  );
  expect(application(root, "Boeing", "Mechanical Engineer", "req-102")).toBe(
    legacyReq,
  );
  expect(read(join(legacyReq, "resume.tex"))).toBe("legacy req-102");

  const legacyDash = join(
    root,
    "applications/boeing/mechanical-engineer-req-a-42",
  );
  mkdirSync(legacyDash, { recursive: true });
  writeFileSync(join(legacyDash, "resume.tex"), "legacy a-42");

  const dot = application(root, "Boeing", "Mechanical Engineer", "A.42");
  const dash = application(root, "Boeing", "Mechanical Engineer", "A-42");
  const under = application(root, "Boeing", "Mechanical Engineer", "A_42");
  const slash = application(root, "Boeing", "Mechanical Engineer", "A/42");
  const space = application(root, "Boeing", "Mechanical Engineer", "A 42");
  const dbl = application(root, "Boeing", "Mechanical Engineer", "A--42");

  expect(dash).toBe(legacyDash);
  expect(read(join(legacyDash, "resume.tex"))).toBe("legacy a-42");
  expect(new Set([dot, dash, under, slash, space, dbl]).size).toBe(6);

  // Stable reuse across repeated calls, casing, whitespace and optional REQ- prefix.
  writeFileSync(join(dot, "resume.tex"), "dot opening");
  expect(application(root, "Boeing", "Mechanical Engineer", "A.42")).toBe(dot);
  expect(application(root, "Boeing", "Mechanical Engineer", " a.42 ")).toBe(
    dot,
  );
  expect(application(root, "Boeing", "Mechanical Engineer", "REQ-A.42")).toBe(
    dot,
  );
  expect(application(root, "Boeing", "Mechanical Engineer", "REQ-A-42")).toBe(
    dash,
  );
  expect(read(join(dot, "resume.tex"))).toBe("dot opening");

  // Spoofing the hashed suffix cannot collide with the hashed posting directory.
  const dotSuffix = dot.slice(dot.lastIndexOf("req-") + 4);
  expect(
    application(root, "Boeing", "Mechanical Engineer", dotSuffix),
  ).not.toBe(dot);

  // Allocation is deterministic regardless of which colliding ID arrives first.
  const reversed = join(scratch(), "Reversed Workspace");
  const dashFirst = application(
    reversed,
    "Boeing",
    "Mechanical Engineer",
    "A-42",
  );
  const dotSecond = application(
    reversed,
    "Boeing",
    "Mechanical Engineer",
    "A.42",
  );
  expect(relative(reversed, dashFirst)).toBe(relative(root, dash));
  expect(relative(reversed, dotSecond)).toBe(relative(root, dot));

  expect(() =>
    application(root, "Boeing", "Mechanical Engineer", "---"),
  ).toThrow(/Missing posting ID/);
  expect(() =>
    application(root, "Boeing", "Mechanical Engineer", "   "),
  ).toThrow(/Missing posting ID/);
  expect(() =>
    application(root, "Boeing", "Mechanical Engineer", "REQ-"),
  ).toThrow(/Missing posting ID/);
});

test("workspace handles quotes, absolute paths, tilde and comments", () => {
  const home = scratch();
  const configDir = join(home, ".rezzy");
  const config = join(configDir, "config.toml");
  mkdirSync(configDir);

  const readWorkspace = (toml: string) => {
    writeFileSync(config, toml);
    return workspace(home);
  };

  expect(readWorkspace('# workspace = "~/Ignored"\n')).toBe(
    join(home, "rezzy"),
  );
  expect(readWorkspace('workspace = "~/O\'Neil/CV"')).toBe(
    join(home, "O'Neil/CV"),
  );
  expect(
    readWorkspace(
      '# leading comment\nworkspace = "~/O\'Neil/Career Docs" # keep \' and "\n',
    ),
  ).toBe(join(home, "O'Neil/Career Docs"));
  expect(readWorkspace("workspace = '~/Team \"A\"/CV' # keep \" and '")).toBe(
    join(home, 'Team "A"/CV'),
  );

  const absApostrophe = join(home, "O'Neil Career", "CV");
  expect(readWorkspace(`workspace = "${absApostrophe}" # absolute`)).toBe(
    absApostrophe,
  );
  const absDoubleQuote = join(home, 'Team "A" Career', "CV");
  expect(readWorkspace(`workspace = '${absDoubleQuote}' # absolute`)).toBe(
    absDoubleQuote,
  );

  for (const invalid of [
    "workspace = \"~/O'Neil/CV'",
    'workspace = \'~/Team "A"/CV"',
    "workspace = \"~/rezzy'",
    "workspace = '~/rezzy\"",
    'workspace = "~/bad"quote/CV"',
    "workspace = '~/bad'quote/CV'",
    'workspace = ""',
    "workspace = ''",
    'workspace = "relative/O\'Neil"',
    "workspace = 'relative/\"quoted\"'",
    "workspace = ~/rezzy",
    'workspace = "~/O\'Neil/CV" trailing',
  ]) {
    expect(() => readWorkspace(invalid), invalid).toThrow(
      /quoted absolute workspace path or ~\/folder/,
    );
  }
});

test("snapshots survive manual edits, separate histories and locked writes", () => {
  const root = scratch();
  const save = (value: string, expectedState = sourceState(root, "resume")) =>
    publish(
      root,
      "resume",
      Buffer.from(value),
      Buffer.from("pdf " + value),
      expectedState,
    );
  const initialState = sourceState(root, "resume");
  expect(initialState).toBe("absent");
  expect(() => save("bad", "not-a-state")).toThrow(/Supply --base-state/);
  expect(existsSync(join(root, "history/resume"))).toBe(false);

  const first = save("one", initialState);
  const afterFirst = sourceState(root, "resume");
  expect(afterFirst).toMatch(/^sha256:[0-9a-f]{64}$/);

  // Concurrent edit after state capture is rejected without touching files or history.
  writeFileSync(join(root, "resume.tex"), "hand edit");
  expect(() => save("stale draft", afterFirst)).toThrow(
    /Working resume\.tex changed.*preserved.*--state/s,
  );
  expect(read(join(root, "resume.tex"))).toBe("hand edit");
  expect(read(join(root, "resume.pdf"))).toBe("pdf one");
  expect(readdirSync(join(root, "history/resume"))).toEqual(["001"]);
  expect(existsSync(join(root, "history/resume/.publishing"))).toBe(false);

  // Re-reading and recapturing state allows publishing the merged revision.
  const second = save(read(join(root, "resume.tex")));
  expect(read(join(first, "resume.tex"))).toBe("one");
  expect(read(join(second, "resume.pdf"))).toBe("pdf hand edit");

  // Unchanged publish succeeds when working .tex still matches captured state.
  const unchangedState = sourceState(root, "resume");
  const third = save("updated after hand edit", unchangedState);
  expect(read(join(third, "resume.tex"))).toBe("updated after hand edit");

  // Concurrent creation on first build is rejected without overwriting or snapshotting.
  expect(sourceState(root, "cover-letter")).toBe("absent");
  writeFileSync(join(root, "cover-letter.tex"), "manual letter");
  expect(() =>
    publish(
      root,
      "cover-letter",
      Buffer.from("stale"),
      Buffer.from("pdf stale"),
      "absent",
    ),
  ).toThrow(/Working cover-letter\.tex was created.*preserved.*--state/s);
  expect(read(join(root, "cover-letter.tex"))).toBe("manual letter");
  expect(existsSync(join(root, "cover-letter.pdf"))).toBe(false);
  expect(readdirSync(join(root, "history/cover-letter"))).toEqual([]);
  expect(
    publish(
      root,
      "cover-letter",
      Buffer.from("a"),
      Buffer.from("b"),
      sourceState(root, "cover-letter"),
    ),
  ).toBe(join(root, "history/cover-letter/001"));

  // Concurrent deletion is rejected without overwriting or advancing history.
  const beforeDelete = sourceState(root, "cover-letter");
  rmSync(join(root, "cover-letter.tex"));
  expect(() =>
    publish(
      root,
      "cover-letter",
      Buffer.from("stale"),
      Buffer.from("pdf stale"),
      beforeDelete,
    ),
  ).toThrow(/Working cover-letter\.tex was removed.*preserved.*--state/s);
  expect(existsSync(join(root, "cover-letter.tex"))).toBe(false);
  expect(readdirSync(join(root, "history/cover-letter"))).toEqual(["001"]);

  mkdirSync(join(root, "history/resume/.publishing"));
  expect(() => save("bad")).toThrow();
  expect(read(join(root, "resume.pdf"))).toBe("pdf updated after hand edit");
});

test("TeX comment stripping preserves escaped percents and backslash parity", async () => {
  const { build, orderOK, stripComments } = await import("../src/document.ts");
  expect(
    stripComments(
      [
        "% \\section{Education}",
        "25\\% load % REZZY-WORK",
        "25\\%% REZZY-INLINE",
        "line \\\\% \\section{Education} REZZY-EVEN",
        "line \\\\\\% REZZY-ODD",
        "text % 25\\% ignored",
      ].join("\r\n"),
    ),
  ).toBe(
    [
      "",
      "25\\% load ",
      "25\\%",
      "line \\\\",
      "line \\\\\\% REZZY-ODD",
      "text ",
    ].join("\n"),
  );

  const valid = [
    "% \\section{Education}",
    "\\section{Education}",
    "\\section{Experience}",
    "line \\\\% \\section{Education}",
    "\\section{Projects}",
  ].join("\n");
  expect(orderOK(valid)).toBe(true);
  expect(orderOK("% \\section{Education}\n")).toBe(false);
  expect(
    orderOK("\\section{Education}\n\\section{Education}\n\\section{Projects}"),
  ).toBe(false);
  expect(orderOK("\\section{Education}\n25\\% \\section{Education}")).toBe(
    false,
  );
  expect(orderOK("\\section{Education}\n\\\\\\% \\section{Education}")).toBe(
    false,
  );

  const dir = scratch();
  const check = async (content: string) => {
    const file = join(dir, "doc.tex");
    writeFileSync(file, content);
    await build("unused-compiler", file, "resume", 1, [
      "Erin Patel",
      "erin@example.org",
    ]);
  };
  await expect(check("\\section{Education}\n25\\% REZZY-WORK")).rejects.toThrow(
    /Unfilled/,
  );
  await expect(
    check("\\section{Education}\n\\\\\\% REZZY-WORK"),
  ).rejects.toThrow(/Unfilled/);
  await expect(
    check("\\section{Education}\n25\\% \\section{Education}"),
  ).rejects.toThrow(/section names/);
  await expect(
    check("\\section{Education}\n\\\\\\% \\section{Education}"),
  ).rejects.toThrow(/section names/);
});

test("compiler discovery skips project executables and never implicitly installs", () => {
  const home = scratch();
  const project = join(home, "project");
  const local = join(project, "node_modules", ".bin");
  const system = join(home, "tools with spaces");
  const exe = process.platform === "win32" ? "tectonic.exe" : "tectonic";
  for (const dir of [local, project, system]) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, exe), "test fixture", { mode: 0o755 });
  }
  const helper = resolve("skills/rezzy/scripts/build.mjs");
  const run = (dirs: string[], ...args: string[]) =>
    execFileSync(process.execPath, [helper, ...args], {
      cwd: project,
      env: {
        ...process.env,
        HOME: home,
        USERPROFILE: home,
        PATH: dirs.join(delimiter),
      },
      encoding: "utf8",
      stdio: "pipe",
    }).trim();
  const untrusted = [".", project, local];
  expect(() => run(untrusted, "--compiler")).toThrow(/Tectonic missing/);
  expect(() => run(untrusted, "--setup", "--only-cached")).toThrow(
    /separately/,
  );
  expect(existsSync(join(home, ".rezzy"))).toBe(false);
  expect(run([...untrusted, system], "--compiler")).toBe(
    realpathSync(join(system, exe)),
  );
});
