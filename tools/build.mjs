import { build } from "esbuild";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, posix, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const MANIFEST_REL = "tools/build-manifest.json";

export const SKILLS = {
  rezzy: {
    owned: new Set([
      "SKILL.md",
      "agents/openai.yaml",
      "assets/resume.tex",
      "references/editing.md",
    ]),
    shared: "all",
    runtime: true,
    specialists: true,
  },
  "rezzy-cover-letter": {
    owned: new Set(["SKILL.md", "agents/openai.yaml"]),
    shared: "all",
    runtime: true,
    specialists: true,
  },
  "rezzy-review": {
    owned: new Set(["SKILL.md", "agents/openai.yaml"]),
    shared: ["references/review.md", "references/workspace.md"],
    runtime: false,
    specialists: false,
  },
};

const ROLES = ["job-analyst", "company-analyst", "profile-analyst", "writer"];

function collectRegularFiles(baseDir, prefix = "") {
  const files = new Map();
  const entries = readdirSync(baseDir, { withFileTypes: true }).sort((a, b) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
  );
  for (const entry of entries) {
    const full = join(baseDir, entry.name);
    const rel = prefix ? posix.join(prefix, entry.name) : entry.name;
    const stats = lstatSync(full);
    if (stats.isSymbolicLink())
      throw Error("Refusing symlink in build input: " + full);
    if (stats.isDirectory()) {
      for (const [k, v] of collectRegularFiles(full, rel)) files.set(k, v);
    } else if (stats.isFile()) {
      files.set(rel, readFileSync(full));
    }
  }
  return files;
}

function isSafeRelPath(rel) {
  if (
    typeof rel !== "string" ||
    !rel ||
    rel.includes("\\") ||
    rel.includes("\0") ||
    rel.startsWith("/") ||
    rel.endsWith("/")
  )
    return false;
  return rel.split("/").every((seg) => seg && seg !== "." && seg !== "..");
}

function readManifest(absRoot) {
  const manifestPath = join(absRoot, ...MANIFEST_REL.split("/"));
  const manifestDir = dirname(manifestPath);
  if (lstatSync(manifestDir, { throwIfNoEntry: false })?.isSymbolicLink())
    throw Error("Refusing symlink build manifest directory: " + manifestDir);
  const stats = lstatSync(manifestPath, { throwIfNoEntry: false });
  if (!stats) return new Map();
  if (stats.isSymbolicLink())
    throw Error("Refusing symlink build manifest: " + manifestPath);
  if (!stats.isFile())
    throw Error(
      "Invalid build manifest (expected regular file): " + manifestPath,
    );
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(manifestPath, "utf8"));
  } catch (err) {
    throw Error(
      `Invalid JSON in build manifest ${manifestPath}: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
    throw Error(
      `Invalid build manifest format in ${manifestPath}: expected JSON object`,
    );
  const manifest = new Map();
  for (const [skill, entries] of Object.entries(parsed)) {
    if (!Array.isArray(entries))
      throw Error(
        `Invalid build manifest entry for ${skill} in ${manifestPath}: expected string array`,
      );
    const paths = new Set();
    for (const rel of entries) {
      if (!isSafeRelPath(rel))
        throw Error(
          `Invalid path in build manifest (${skill}): ${String(rel)}`,
        );
      paths.add(rel);
    }
    manifest.set(skill, paths);
  }
  return manifest;
}

function inspectSkillDir(
  dir,
  name,
  owned,
  generated,
  previousGenerated,
  out,
  prefix = "",
) {
  const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
  );
  for (const entry of entries) {
    const full = join(dir, entry.name);
    const rel = prefix ? posix.join(prefix, entry.name) : entry.name;
    const stats = lstatSync(full);
    if (stats.isSymbolicLink()) {
      if (generated.has(rel)) continue;
      if (previousGenerated.has(rel) && !owned.has(rel)) {
        out.stale.push(rel);
      } else {
        out.symlinks.push(`skills/${name}/${rel}`);
      }
      continue;
    }
    if (stats.isDirectory()) {
      if (owned.has(rel) || generated.has(rel)) {
        out.unexpected.push(`skills/${name}/${rel}/`);
        continue;
      }
      if (readdirSync(full).length === 0) {
        out.unexpected.push(`skills/${name}/${rel}/`);
        continue;
      }
      inspectSkillDir(
        full,
        name,
        owned,
        generated,
        previousGenerated,
        out,
        rel,
      );
      continue;
    }
    if (stats.isFile()) {
      if (owned.has(rel) || generated.has(rel)) continue;
      if (previousGenerated.has(rel)) {
        out.stale.push(rel);
      } else {
        out.unexpected.push(`skills/${name}/${rel}`);
      }
      continue;
    }
    out.unexpected.push(`skills/${name}/${rel}`);
  }
}

function pruneKnownStale(skillDir, stalePaths) {
  for (const rel of stalePaths) {
    const full = join(skillDir, ...rel.split("/"));
    rmSync(full, { force: true });
    let parent = dirname(full);
    while (
      parent !== skillDir &&
      parent !== dirname(parent) &&
      readdirSync(parent).length === 0
    ) {
      rmSync(parent, { recursive: true, force: true });
      parent = dirname(parent);
    }
  }
}

function writeIfChanged(path, bytes) {
  mkdirSync(dirname(path), { recursive: true });
  const stats = lstatSync(path, { throwIfNoEntry: false });
  if (stats) {
    if (stats.isSymbolicLink()) {
      rmSync(path, { force: true });
    } else if (stats.isFile() && readFileSync(path).equals(bytes)) {
      return;
    }
  }
  writeFileSync(path, bytes);
}

export async function buildSkills(root = process.cwd()) {
  const absRoot = resolve(root);
  const depsRoot = existsSync(join(absRoot, "node_modules"))
    ? absRoot
    : REPO_ROOT;

  const bundleResult = await build({
    absWorkingDir: absRoot,
    entryPoints: ["src/run.ts"],
    bundle: true,
    write: false,
    format: "esm",
    platform: "node",
    target: "node24",
    inject: ["src/matrix.ts"],
    minify: true,
    legalComments: "inline",
    nodePaths: [join(depsRoot, "node_modules")],
    banner: {
      js: "// Generated by pnpm build from src/. Includes PDF.js (Apache-2.0) and DOMMatrix (MIT). See THIRD-PARTY.txt.",
    },
    outfile: "skills/rezzy/scripts/build.mjs",
  });

  const runtimeFiles = new Map([
    ["scripts/build.mjs", Buffer.from(bundleResult.outputFiles[0].contents)],
    [
      "scripts/pdf.worker.mjs",
      readFileSync(
        join(
          depsRoot,
          "node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs",
        ),
      ),
    ],
    [
      "scripts/THIRD-PARTY.txt",
      Buffer.from(
        ["pdfjs-dist", "@thednp/dommatrix"]
          .map(
            (name) =>
              name +
              "\n" +
              readFileSync(
                join(depsRoot, "node_modules", name, "LICENSE"),
                "utf8",
              )
                .replace(/\r\n/g, "\n")
                .trimEnd(),
          )
          .join("\n\n") + "\n",
        "utf8",
      ),
    ],
  ]);

  const sharedFiles = collectRegularFiles(join(absRoot, "shared"));

  const prompts = ROLES.map((role) => {
    const name = "rezzy-" + role;
    const file = join(absRoot, "agents", name + ".md");
    if (lstatSync(file).isSymbolicLink())
      throw Error("Refusing symlink agent prompt: " + file);
    const raw = readFileSync(file, "utf8").replace(/\r\n/g, "\n");
    const parts = raw.split("\n---\n");
    if (parts.length < 2)
      throw Error("Missing frontmatter separator in " + file);
    return "## " + name + "\n\n" + parts.slice(1).join("\n---\n").trim();
  });
  const specialists = Buffer.from(
    "# Specialist prompts\n\n" + prompts.join("\n\n") + "\n",
    "utf8",
  );

  const previousManifest = readManifest(absRoot);
  const plans = [];
  const symlinks = [];
  const unexpected = [];

  for (const name of Object.keys(SKILLS).sort()) {
    const spec = SKILLS[name];
    const skillDir = join(absRoot, "skills", name);
    const dirStats = lstatSync(skillDir, { throwIfNoEntry: false });
    if (!dirStats) throw Error(`Missing skill directory: skills/${name}`);
    if (dirStats.isSymbolicLink())
      throw Error(`Refusing symlink skill directory: skills/${name}`);
    if (!dirStats.isDirectory())
      throw Error(
        `Invalid skill directory (expected directory): skills/${name}`,
      );

    const generated = new Map();
    const sharedList =
      spec.shared === "all" ? [...sharedFiles.keys()] : spec.shared;
    for (const rel of sharedList) {
      const bytes = sharedFiles.get(rel);
      if (!bytes) throw Error(`Missing shared input: shared/${rel}`);
      if (spec.owned.has(rel))
        throw Error(
          `Generated file collides with owned source: ${name}/${rel}`,
        );
      generated.set(rel, bytes);
    }
    if (spec.runtime) {
      for (const [rel, bytes] of runtimeFiles) generated.set(rel, bytes);
    }
    if (spec.specialists) {
      generated.set("references/specialists.md", specialists);
    }

    const previousGenerated = previousManifest.get(name) ?? new Set();
    const stale = [];
    inspectSkillDir(skillDir, name, spec.owned, generated, previousGenerated, {
      stale,
      symlinks,
      unexpected,
    });
    plans.push({ name, spec, skillDir, generated, stale });
  }

  const problems = [];
  if (symlinks.length > 0) {
    problems.push(
      "Refusing symlink(s) in skills/ (preserved, not deleted):\n" +
        symlinks.map((p) => "  - " + p).join("\n") +
        "\nRemove the symlink(s) or replace them with regular files.",
    );
  }
  if (unexpected.length > 0) {
    problems.push(
      "Unexpected file(s) in skills/ (preserved, not deleted):\n" +
        unexpected.map((p) => "  - " + p).join("\n") +
        "\nRegister skill-owned files in SKILLS.<skill>.owned in tools/build.mjs, move shared inputs to shared/, or remove unused files.",
    );
  }
  if (problems.length > 0) throw Error(problems.join("\n\n"));

  for (const plan of plans) {
    for (const rel of plan.spec.owned) {
      const ownedPath = join(plan.skillDir, ...rel.split("/"));
      const stats = lstatSync(ownedPath, { throwIfNoEntry: false });
      if (!stats || stats.isSymbolicLink() || !stats.isFile())
        throw Error(
          `Missing or invalid skill source file: ${plan.name}/${rel}`,
        );
    }
  }

  const nextManifest = {};
  for (const plan of plans) {
    pruneKnownStale(plan.skillDir, plan.stale);
    for (const rel of [...plan.generated.keys()].sort()) {
      writeIfChanged(
        join(plan.skillDir, ...rel.split("/")),
        plan.generated.get(rel),
      );
    }
    nextManifest[plan.name] = [...plan.generated.keys()].sort();
  }
  writeIfChanged(
    join(absRoot, ...MANIFEST_REL.split("/")),
    Buffer.from(JSON.stringify(nextManifest, null, 2) + "\n", "utf8"),
  );
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  const { values } = parseArgs({
    options: { root: { type: "string" } },
  });
  await buildSkills(values.root ?? process.cwd());
}
