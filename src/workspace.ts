import { createHash } from "node:crypto";
import { homedir } from "node:os";
import { join, isAbsolute } from "node:path";
import { readFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";

export function workspace(home = homedir()) {
  const config = join(home, ".rezzy", "config.toml");
  if (!existsSync(config)) return join(home, "rezzy");
  const line = readFileSync(config, "utf8")
    .split(/\r?\n/)
    .find((l) => /^\s*workspace\s*=/.test(l));
  if (!line) return join(home, "rezzy");
  const match = line.match(
    /^\s*workspace\s*=\s*(?:"([^"]+)"|'([^']+)')\s*(?:#.*)?$/,
  );
  const value = match?.[1] ?? match?.[2];
  if (value?.startsWith("~/")) return join(home, value.slice(2));
  if (!value || !isAbsolute(value))
    throw Error(
      "Use a quoted absolute workspace path or ~/folder in config.toml",
    );
  return value;
}

export function createProfileNote(root: string, name: string, content: string) {
  const notes = [
    "overview.md",
    "experience.md",
    "education.md",
    "projects.md",
    "skills.md",
    "preferences.md",
    "decisions.md",
  ];
  if (!notes.includes(name))
    throw Error(`Choose a profile note from ${notes.join(", ")}`);
  if (!content.trim()) throw Error("Provide non-empty Markdown on stdin.");
  const dir = join(root, "profile");
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = join(dir, name);
  writeFileSync(file, content, { flag: "wx", mode: 0o600 });
  return file;
}

function slug(value: string, label = "company or role") {
  const result = value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");
  if (!result) throw Error(`Missing ${label}`);
  return /^(con|prn|aux|nul|com\d|lpt\d)$/.test(result) ? "_" + result : result;
}
function postingSlug(id: string) {
  const normalized = id
    .trim()
    .normalize("NFKC")
    .replace(/^req(?:[-_ ]|(?=\d))/i, "");
  const base = slug(normalized, "posting ID");
  const canonical = normalized.toLowerCase();
  if (canonical === base || "_" + canonical === base) return base;
  // Double hyphen cannot appear in a plain slug, keeping hashed IDs disjoint.
  const suffix = createHash("sha256")
    .update(canonical)
    .digest("hex")
    .slice(0, 8);
  return `${base}--${suffix}`;
}
export function application(
  root: string,
  company: string,
  role: string,
  id?: string,
  date = new Date(),
) {
  const parent = join(root, "applications", slug(company));
  const prefix = join(parent, slug(role) + "-");
  mkdirSync(parent, { recursive: true, mode: 0o700 });
  if (id) {
    const dest = prefix + "req-" + postingSlug(id);
    mkdirSync(dest, { recursive: true, mode: 0o700 });
    return dest;
  }
  const day = [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
  for (let n = 1; ; n++) {
    const dest = prefix + day + "-" + String(n).padStart(2, "0");
    try {
      mkdirSync(dest, { mode: 0o700 });
      return dest;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
    }
  }
}
