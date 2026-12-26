import { createHash } from "node:crypto";
import { join } from "node:path";
import {
  existsSync,
  copyFileSync,
  readFileSync,
  renameSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";

export type Kind = "resume" | "cover-letter";

const STATE_PATTERN = /^(?:absent|sha256:[0-9a-f]{64})$/;

export function sourceState(dir: string, kind: Kind): string {
  try {
    return (
      "sha256:" +
      createHash("sha256")
        .update(readFileSync(join(dir, kind + ".tex")))
        .digest("hex")
    );
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return "absent";
    throw error;
  }
}

export function assertSourceState(state: string | undefined): string {
  if (!state || !STATE_PATTERN.test(state))
    throw Error(
      "Supply --base-state from a prior --state check (absent or sha256:<64 hex chars>)",
    );
  return state;
}

export function assertMatchingSourceState(
  dir: string,
  kind: Kind,
  expectedState: string,
) {
  const expected = assertSourceState(expectedState);
  const current = sourceState(dir, kind);
  if (current === expected) return;
  const file = kind + ".tex";
  const detail =
    expected === "absent"
      ? `Working ${file} was created since drafting started`
      : current === "absent"
        ? `Working ${file} was removed since drafting started`
        : `Working ${file} changed since drafting started`;
  throw Error(
    `${detail} (expected ${expected}, found ${current}). Existing files and history were preserved. Re-read the latest working ${file} (if present), merge your edits into scratch, capture --state again, and retry.`,
  );
}

// Stage and replace on the same filesystem. Roll back both working files if
// the second replacement or the snapshot rename fails.
export function publish(
  dir: string,
  kind: Kind,
  source: Buffer,
  pdf: Buffer,
  expectedState: string,
) {
  const expected = assertSourceState(expectedState);
  const root = join(dir, "history", kind);
  mkdirSync(root, { recursive: true, mode: 0o700 });
  const lock = join(root, ".publishing");
  mkdirSync(lock);
  try {
    assertMatchingSourceState(dir, kind, expected);
    const latest = Math.max(
      0,
      ...readdirSync(root)
        .filter((x) => /^\d+$/.test(x))
        .map(Number),
    );
    const revision = join(root, String(latest + 1).padStart(3, "0"));
    const staged = mkdtempSync(join(lock, "snapshot-"));
    const changed: string[] = [];
    try {
      for (const [ext, bytes] of [
        ["tex", source],
        ["pdf", pdf],
      ] as const) {
        const file = kind + "." + ext;
        writeFileSync(join(staged, file), bytes, { mode: 0o600 });
        const dest = join(dir, file);
        if (existsSync(dest)) copyFileSync(dest, join(lock, file + ".old"));
        copyFileSync(join(staged, file), join(lock, file));
      }
      for (const ext of ["tex", "pdf"]) {
        const file = kind + "." + ext;
        renameSync(join(lock, file), join(dir, file));
        changed.push(file);
      }
      renameSync(staged, revision);
      return revision;
    } catch (error) {
      for (const file of changed.reverse()) {
        const backup = join(lock, file + ".old");
        if (existsSync(backup)) renameSync(backup, join(dir, file));
        else rmSync(join(dir, file));
      }
      throw error;
    }
  } finally {
    rmSync(lock, { recursive: true, force: true });
  }
}
