import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";

const linux = ["ubuntu-latest"];
const platforms = [...linux, "macos-latest", "windows-latest"];

export function plan(base: string, files: string[], releasePR = false) {
  if (base === "main" && releasePR) return { mode: "full", os: linux };
  if (base !== "dev" || !files.length) return { mode: "full", os: platforms };
  let mode = "docs";
  for (const file of files) {
    if (/^(?:docs\/|[^/]+\.md$)/.test(file)) continue;
    if (
      /^(?:agents\/.+\.md|skills\/rezzy\/(?:.+\.md|agents\/openai\.yaml))$/.test(
        file,
      )
    ) {
      if (mode === "docs") mode = "guidance";
    } else if (/^skills\/rezzy\/assets\/.+\.tex$/.test(file)) {
      if (mode !== "full") mode = "templates";
    } else if (
      /^(?:src\/(?:document|pdf|matrix)\.ts|skills\/rezzy\/scripts\/(?:build\.mjs|pdf\.worker\.mjs|THIRD-PARTY\.txt)|tests\/unit\.test\.ts)$/.test(
        file,
      )
    ) {
      mode = "full";
    } else {
      return { mode: "full", os: platforms };
    }
  }
  return { mode, os: linux };
}

export function checkLinks(root: string, files: string[]) {
  for (const file of files) {
    const path = resolve(root, file);
    const markdown = readFileSync(path, "utf8");
    for (const [, target] of markdown.matchAll(/\]\(([^)]+)\)/g)) {
      if (/^(?:[a-z]+:|#|\/\/)/i.test(target)) continue;
      const dest = resolve(
        dirname(path),
        decodeURIComponent(target.split(/[?#]/)[0]),
      );
      if (relative(root, dest).startsWith("..") || !existsSync(dest))
        throw new Error(`Broken local link in ${file}: ${target}`);
    }
  }
}

if (import.meta.main) {
  const paths = (...args: string[]) =>
    execFileSync("git", args, { encoding: "utf8" }).split("\0").filter(Boolean);
  checkLinks(process.cwd(), paths("ls-files", "-z", "*.md"));
  const { BASE_SHA, GITHUB_BASE_REF } = process.env;
  const files =
    GITHUB_BASE_REF === "dev" && BASE_SHA
      ? paths("diff", "--no-renames", "--name-only", "-z", BASE_SHA, "HEAD")
      : [];
  const { mode, os } = plan(
    GITHUB_BASE_REF ?? "",
    files,
    process.env.RELEASE_PR === "true",
  );
  console.log(`mode=${mode}\nos=${JSON.stringify(os)}`);
}
