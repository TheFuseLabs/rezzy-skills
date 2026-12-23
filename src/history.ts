import { join } from "node:path";
import {
  existsSync,
  copyFileSync,
  renameSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";

export type Kind = "resume" | "cover-letter";

// Stage and replace on the same filesystem. Roll back both working files if
// the second replacement or the snapshot rename fails.
export function publish(dir: string, kind: Kind, source: Buffer, pdf: Buffer) {
  const root = join(dir, "history", kind);
  mkdirSync(root, { recursive: true, mode: 0o700 });
  const lock = join(root, ".publishing");
  mkdirSync(lock);
  try {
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
