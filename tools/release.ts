import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const plugins = ["claude", "codex", "cursor"];
const manifests = [
  "package.json",
  ...plugins.map((name) => `.${name}-plugin/plugin.json`),
];
const bumps = ["major", "minor", "patch"];

const stable = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

export function nextVersion(current: string, bump: string) {
  const index = bumps.indexOf(bump);
  if (index < 0) throw new Error("Choose patch, minor or major.");
  if (!stable.test(current))
    throw new Error(
      `Expected a stable major.minor.patch version, got ${current}`,
    );
  const parts = current.split(".");
  parts[index] = String(BigInt(parts[index]) + 1n);
  return parts.map((part, i) => (i > index ? "0" : part)).join(".");
}

export function version(root: string, bump?: string) {
  const files = manifests.map((name) => {
    const path = join(root, name);
    const text = readFileSync(path, "utf8");
    const value: unknown = JSON.parse(text).version;
    if (typeof value !== "string" || !stable.test(value))
      throw new Error(`Expected major.minor.patch in ${name}`);
    return { path, text, value };
  });
  const current = files[0].value;
  const mismatch = files.find((file) => file.value !== current);
  if (mismatch)
    throw new Error(`Align ${mismatch.path} with package.json (${current})`);
  if (bump === undefined) return current;
  const next = nextVersion(current, bump);
  for (const { path, text } of files)
    writeFileSync(
      path,
      text.replace(
        /("version"\s*:\s*")[^"]+"/,
        (_, prefix) => prefix + next + '"',
      ),
    );
  return next;
}

export function releaseTag(root: string) {
  const current = version(root);
  const tags = execFileSync(
    "git",
    ["tag", "--list", "v*", "--sort=-version:refname"],
    { cwd: root, encoding: "utf8" },
  );
  const latest = tags.split(/\r?\n/).find((tag) => stable.test(tag.slice(1)));
  if (
    latest &&
    !bumps.some((bump) => nextVersion(latest.slice(1), bump) === current)
  )
    throw new Error(
      `v${current} must be a patch, minor or major bump from ${latest}.`,
    );
  return "v" + current;
}

export function packageRelease(root: string, output: string) {
  const release = version(root);
  mkdirSync(output, { recursive: true });
  const sums: string[] = [];
  function archive(name: string, args: string[]) {
    const file = `${name}-${release}.zip`;
    const path = join(output, file);
    execFileSync(
      "git",
      ["archive", "--format=zip", "--output", path, ...args],
      { cwd: root },
    );
    const digest = createHash("sha256")
      .update(readFileSync(path))
      .digest("hex");
    sums.push(`${digest}  ${file}\n`);
  }
  archive("rezzy", [
    "--prefix=rezzy/",
    "--add-file=LICENSE",
    "HEAD:skills/rezzy",
  ]);
  for (const plugin of plugins) {
    const paths = [`.${plugin}-plugin/plugin.json`, "skills/rezzy", "LICENSE"];
    if (plugin === "codex") paths.push("assets");
    else paths.push("agents/*.md");
    archive(`rezzy-${plugin}`, ["HEAD", "--", ...paths]);
  }
  writeFileSync(join(output, "SHA256SUMS"), sums.join(""));
}

if (import.meta.main) {
  const [command, arg] = process.argv.slice(2);
  const root = process.cwd();
  if (command === "bump" && arg) console.log(version(root, arg));
  else if (command === "package" && arg) packageRelease(root, arg);
  else if (command === "tag") console.log(releaseTag(root));
  else if (command === "version") console.log(version(root));
  else
    throw new Error(
      "Use version, tag, bump <patch|minor|major>, or package <output directory>.",
    );
}
