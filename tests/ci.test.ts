import { expect, test } from "vitest";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { plan, checkLinks } from "../tools/ci.ts";
import { parse } from "yaml";
import { scratch, read } from "./helpers.ts";

test("dev checks cover the most demanding change in either order", () => {
  const files = ["README.md", "docs/marketing/launch/github-social.png"];
  expect(plan("dev", files).mode).toBe("docs");
  files.push("skills/rezzy/references/editing.md", "agents/rezzy-writer.md");
  expect(plan("dev", files).mode).toBe("guidance");
  files.push("skills/rezzy/assets/resume.tex");
  expect(plan("dev", files.reverse()).mode).toBe("templates");
  files.push(
    "src/document.ts",
    "skills/rezzy/scripts/build.mjs",
    "skills/rezzy/scripts/pdf.mjs",
  );
  expect(plan("dev", files.reverse())).toEqual({
    mode: "full",
    os: ["ubuntu-latest"],
  });
});
test("release, platform changes and unknown paths always get every OS", () => {
  const full = {
    mode: "full",
    os: ["ubuntu-latest", "macos-latest", "windows-latest"],
  };
  expect(plan("main", ["README.md"])).toEqual(full);
  expect(plan("", [])).toEqual(full);
  expect(plan("dev", [])).toEqual(full);
  for (const file of [
    "src/compiler.ts",
    "skills/rezzy/scripts/node.ps1",
    "src/new.ts",
    ".github/workflows/check.yml",
    "pnpm-lock.yaml",
  ])
    expect(plan("dev", ["README.md", file, "src/document.ts"])).toEqual(full);
});
test("local Markdown links resolve relative to the source file", () => {
  const root = scratch();
  const path = join(root, "README.md");
  writeFileSync(
    path,
    "[section](README.md#intro) [external](https://example.org)",
  );
  checkLinks(root, ["README.md"]);
  for (const target of ["missing.pdf", "../"]) {
    writeFileSync(path, `[bad](${target})`);
    expect(() => checkLinks(root, ["README.md"])).toThrow(/README.md/);
  }
});

test("release PRs run every platform once before publication", () => {
  expect(plan("main", [])).toEqual({
    mode: "full",
    os: ["ubuntu-latest", "macos-latest", "windows-latest"],
  });
  const checks = parse(read(".github/workflows/check.yml"));
  expect(checks.on.pull_request.branches).toContain("main");
  expect(checks.on).not.toHaveProperty("workflow_call");
  const { jobs } = parse(read(".github/workflows/release.yml"));
  expect(
    Object.values(jobs).some(
      (job) =>
        (job as { uses?: string }).uses === "./.github/workflows/check.yml",
    ),
  ).toBe(false);
  expect(jobs.preview.if).toContain("github.event.action != 'closed'");
  expect(jobs.publish.if).toContain("github.event.pull_request.merged == true");
  expect(jobs.preview.if).not.toContain("head.ref");
  const tag = jobs.preview.steps.find(
    (step: { run?: string }) => step.run === "node tools/release.ts tag",
  );
  for (const job of [tag, jobs.publish]) {
    expect(job.if).toContain(
      "github.event.pull_request.head.repo.full_name == github.repository",
    );
    expect(job.if).toContain("github.event.pull_request.head.ref == 'dev'");
  }
});
