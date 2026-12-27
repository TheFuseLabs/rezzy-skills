import { createHash, randomBytes } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { hostname, platform } from "node:os";
import { join } from "node:path";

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

const STALE_LOCK_MS = 60_000;
const OWNER_FILE = "owner.json";
const JOURNAL_FILE = "journal.json";
const SNAPSHOT_DIR = "snapshot";
const RECOVER_LOCK = ".publishing.recover";
const RM_OPTS = { recursive: true, force: true, maxRetries: 3, retryDelay: 50 };

interface Owner {
  pid?: number;
  host?: string;
  startedAt?: number;
  released?: boolean;
}

interface FileRecord {
  file: string;
  existed: boolean;
  oldSha256: string | null;
  newSha256: string;
}

interface Journal {
  version: 1;
  kind: Kind;
  phase: "staging" | "committing";
  revision: string;
  files: FileRecord[];
}

function sha256(bytes: Buffer) {
  return createHash("sha256").update(bytes).digest("hex");
}

function writeAtomic(dir: string, name: string, data: string | Buffer) {
  const temp = join(dir, `${name}.tmp-${randomBytes(4).toString("hex")}`);
  writeFileSync(temp, data, { mode: 0o600 });
  try {
    renameSync(temp, join(dir, name));
  } catch (err) {
    rmSync(temp, { force: true });
    throw err;
  }
}

function readJson<T>(path: string): T | null {
  try {
    return JSON.parse(readFileSync(path, "utf8")) as T;
  } catch {
    return null;
  }
}

function isPidAlive(pid: number) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return (err as NodeJS.ErrnoException).code !== "ESRCH";
  }
}

function latestMtime(lock: string) {
  const stats = lstatSync(lock);
  if (!stats.isDirectory()) {
    throw Error(
      `Unexpected non-directory publish lock at ${lock}. Inspect and remove it before retrying.`,
    );
  }
  let latest = stats.mtimeMs;
  for (const name of readdirSync(lock)) {
    try {
      latest = Math.max(latest, lstatSync(join(lock, name)).mtimeMs);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
    }
  }
  return latest;
}

function isLockActive(lock: string, now = Date.now()) {
  const mtime = latestMtime(lock);
  const owner = readJson<Owner>(join(lock, OWNER_FILE));
  if (owner && typeof owner === "object") {
    if (owner.released === true) return false;
    if (
      typeof owner.pid === "number" &&
      typeof owner.host === "string" &&
      typeof owner.startedAt === "number"
    ) {
      if (owner.host === hostname()) return isPidAlive(owner.pid);
      if (now - owner.startedAt < STALE_LOCK_MS) return true;
      return now - mtime < STALE_LOCK_MS;
    }
  }
  return now - mtime < STALE_LOCK_MS;
}

function makeOwner(): Owner {
  return {
    pid: process.pid,
    host: hostname(),
    startedAt: Date.now(),
  };
}

function releaseOwner(lock: string) {
  try {
    writeAtomic(lock, OWNER_FILE, JSON.stringify({ released: true }));
  } catch {
    // Best-effort: stale timeout still unlocks if lock dir is unwritable.
  }
}

function createLockDirectory(path: string) {
  for (let attempt = 0; ; attempt++) {
    try {
      mkdirSync(path, { mode: 0o700 });
      return true;
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code === "EEXIST") return false;
      // Windows can deny recreation while another publisher's directory
      // deletion is pending. Retry only mkdir, never the publish itself.
      if (code !== "EPERM" || platform() !== "win32" || attempt >= 3) throw err;
      Atomics.wait(
        new Int32Array(new SharedArrayBuffer(4)),
        0,
        0,
        10 * (attempt + 1),
      );
    }
  }
}

function acquireRecoverLock(root: string, kind: Kind, recoverLock: string) {
  if (createLockDirectory(recoverLock)) {
    try {
      writeAtomic(recoverLock, OWNER_FILE, JSON.stringify(makeOwner()));
      return true;
    } catch (err) {
      rmSync(recoverLock, RM_OPTS);
      throw err;
    }
  }
  let active: boolean;
  try {
    active = isLockActive(recoverLock);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw err;
  }
  if (active) {
    throw Error(
      `Another ${kind} publish recovery is already in progress (${recoverLock}). Wait and retry.`,
    );
  }
  const stale = join(
    root,
    `${RECOVER_LOCK}.stale-${randomBytes(4).toString("hex")}`,
  );
  try {
    renameSync(recoverLock, stale);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === "ENOENT" || code === "EPERM" || code === "EBUSY") {
      throw Error(
        `Another ${kind} publish recovery is already in progress (${recoverLock}). Wait and retry.`,
      );
    }
    throw err;
  }
  rmSync(stale, RM_OPTS);
  return false;
}

function acquireLock(root: string, kind: Kind, lock: string) {
  for (let attempt = 0; attempt < 3; attempt++) {
    if (createLockDirectory(lock)) {
      try {
        writeAtomic(lock, OWNER_FILE, JSON.stringify(makeOwner()));
        return { tookOver: false };
      } catch (err) {
        rmSync(lock, RM_OPTS);
        throw err;
      }
    }

    let active: boolean;
    try {
      active = isLockActive(lock);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") continue;
      throw err;
    }
    if (active) {
      throw Error(
        `Another ${kind} publish is already in progress (${lock}). Wait for it to finish and retry.`,
      );
    }

    const recoverLock = join(root, RECOVER_LOCK);
    if (!acquireRecoverLock(root, kind, recoverLock)) continue;
    try {
      if (!existsSync(lock)) continue;
      let stillActive: boolean;
      try {
        stillActive = isLockActive(lock);
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code === "ENOENT") continue;
        throw err;
      }
      if (stillActive) {
        throw Error(
          `Another ${kind} publish is already in progress (${lock}). Wait for it to finish and retry.`,
        );
      }
      try {
        writeAtomic(lock, OWNER_FILE, JSON.stringify(makeOwner()));
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code === "ENOENT") continue;
        throw err;
      }
      return { tookOver: true };
    } finally {
      rmSync(recoverLock, RM_OPTS);
    }
  }
  throw Error(
    `Could not acquire ${kind} publish lock (${lock}) due to concurrent publish activity. Retry.`,
  );
}

function isValidJournal(value: unknown, kind: Kind): value is Journal {
  if (!value || typeof value !== "object") return false;
  const j = value as Partial<Journal>;
  if (
    j.version !== 1 ||
    j.kind !== kind ||
    (j.phase !== "staging" && j.phase !== "committing") ||
    typeof j.revision !== "string" ||
    !/^\d+$/.test(j.revision) ||
    !Array.isArray(j.files)
  ) {
    return false;
  }
  if (j.phase === "staging") return true;
  const expected = new Set([`${kind}.tex`, `${kind}.pdf`]);
  if (j.files.length !== expected.size) return false;
  return j.files.every(
    (f) =>
      f &&
      typeof f === "object" &&
      expected.delete(f.file) &&
      typeof f.existed === "boolean" &&
      (f.existed ? typeof f.oldSha256 === "string" : f.oldSha256 === null) &&
      typeof f.newSha256 === "string",
  );
}

function backupMatches(backup: string, expectedSha256: string | null) {
  if (!expectedSha256 || !existsSync(backup)) return false;
  const stats = lstatSync(backup);
  return stats.isFile() && sha256(readFileSync(backup)) === expectedSha256;
}

function restoreFile(lock: string, backup: string, dest: string, file: string) {
  // Keep *.old intact inside lock until the whole rollback succeeds.
  const temp = join(lock, `restore-${file}-${randomBytes(4).toString("hex")}`);
  copyFileSync(backup, temp);
  try {
    renameSync(temp, dest);
  } catch (err) {
    rmSync(temp, { force: true });
    throw err;
  }
}

function snapshotMatches(dir: string, files: FileRecord[]) {
  if (!existsSync(dir) || !lstatSync(dir).isDirectory()) return false;
  return files.every((f) => {
    const target = join(dir, f.file);
    return (
      existsSync(target) &&
      lstatSync(target).isFile() &&
      sha256(readFileSync(target)) === f.newSha256
    );
  });
}

function recoverInterrupted(
  dir: string,
  root: string,
  kind: Kind,
  lock: string,
  incoming: Map<string, string>,
) {
  const journalPath = join(lock, JOURNAL_FILE);
  if (!existsSync(journalPath)) {
    const unexpected = readdirSync(lock).filter(
      (name) =>
        name !== OWNER_FILE &&
        !name.startsWith(`${OWNER_FILE}.tmp-`) &&
        !name.startsWith(`${JOURNAL_FILE}.tmp-`),
    );
    if (unexpected.length) {
      throw Error(
        `Interrupted ${kind} publish in ${lock} has no recovery journal and preserves files (${unexpected.join(", ")}). Inspect and recover manually before retrying.`,
      );
    }
    return;
  }

  const journal = readJson<unknown>(journalPath);
  if (!isValidJournal(journal, kind)) {
    throw Error(
      `Interrupted ${kind} publish has a corrupt recovery journal in ${lock}. Backups are preserved; inspect before retrying.`,
    );
  }
  if (journal.phase === "staging") return;

  const stagedDir = join(lock, SNAPSHOT_DIR);
  const revDir = join(root, journal.revision);
  if (!existsSync(stagedDir)) {
    if (snapshotMatches(revDir, journal.files)) return;
    throw Error(
      `Interrupted ${kind} publish in ${lock} is missing its staged snapshot and ${revDir} does not match. Backups are preserved; inspect before retrying.`,
    );
  }

  // Plan and verify all rollbacks before modifying any working file.
  const actions: Array<{ record: FileRecord; kind: "restore" | "remove" }> = [];
  for (const record of journal.files) {
    const nextPath = join(lock, "next-" + record.file);
    if (existsSync(nextPath)) continue;

    const dest = join(dir, record.file);
    const backup = join(lock, record.file + ".old");
    if (!existsSync(dest)) {
      if (!record.existed) continue;
      if (!backupMatches(backup, record.oldSha256)) {
        throw Error(
          `Interrupted ${kind} publish cannot restore missing ${dest} because backup ${backup} is missing or modified. Backups in ${lock} are preserved.`,
        );
      }
      actions.push({ record, kind: "restore" });
      continue;
    }

    const currentHash = sha256(readFileSync(dest));
    if (record.existed && currentHash === record.oldSha256) continue;
    if (currentHash === record.newSha256) {
      if (record.existed) {
        if (!backupMatches(backup, record.oldSha256)) {
          throw Error(
            `Interrupted ${kind} publish cannot roll back ${dest} because backup ${backup} is missing or modified. Backups in ${lock} are preserved.`,
          );
        }
        actions.push({ record, kind: "restore" });
      } else {
        actions.push({ record, kind: "remove" });
      }
      continue;
    }

    if (incoming.get(record.file) === currentHash) continue;
    throw Error(
      `Interrupted ${kind} publish in ${lock} was not rolled back because ${dest} was manually edited. Review the file and preserved backups in ${lock} before retrying.`,
    );
  }

  for (const action of actions.reverse()) {
    const dest = join(dir, action.record.file);
    if (action.kind === "restore") {
      restoreFile(
        lock,
        join(lock, action.record.file + ".old"),
        dest,
        action.record.file,
      );
    } else {
      rmSync(dest, { force: true });
    }
  }
}

function cleanLockContents(lock: string) {
  for (const name of readdirSync(lock)) {
    if (name === OWNER_FILE) continue;
    rmSync(join(lock, name), RM_OPTS);
  }
}

// Stage and replace on the same filesystem. Recover interrupted publishes on
// retry and preserve active locks, manual edits, snapshots and backups.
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
  const { tookOver } = acquireLock(root, kind, lock);
  let preserveLock = tookOver;

  try {
    assertMatchingSourceState(dir, kind, expected);
    const incoming = new Map<string, string>([
      [`${kind}.tex`, sha256(source)],
      [`${kind}.pdf`, sha256(pdf)],
    ]);
    if (tookOver) {
      recoverInterrupted(dir, root, kind, lock, incoming);
      cleanLockContents(lock);
      preserveLock = false;
    }

    const latest = Math.max(
      0,
      ...readdirSync(root)
        .filter((x) => /^\d+$/.test(x))
        .map(Number),
    );
    const revisionName = String(latest + 1).padStart(3, "0");
    const revision = join(root, revisionName);
    const staged = join(lock, SNAPSHOT_DIR);

    const files: FileRecord[] = [];
    writeAtomic(
      lock,
      JOURNAL_FILE,
      JSON.stringify({
        version: 1,
        kind,
        phase: "staging",
        revision: revisionName,
        files,
      } satisfies Journal),
    );

    mkdirSync(staged, { mode: 0o700 });
    for (const [ext, bytes] of [
      ["tex", source],
      ["pdf", pdf],
    ] as const) {
      const file = `${kind}.${ext}`;
      writeFileSync(join(staged, file), bytes, { mode: 0o600 });
      const dest = join(dir, file);
      let existed = false;
      let oldSha256: string | null = null;
      if (existsSync(dest)) {
        const old = readFileSync(dest);
        existed = true;
        oldSha256 = sha256(old);
        writeFileSync(join(lock, file + ".old"), old, { mode: 0o600 });
      }
      writeFileSync(join(lock, "next-" + file), bytes, { mode: 0o600 });
      files.push({ file, existed, oldSha256, newSha256: sha256(bytes) });
    }

    writeAtomic(
      lock,
      JOURNAL_FILE,
      JSON.stringify({
        version: 1,
        kind,
        phase: "committing",
        revision: revisionName,
        files,
      } satisfies Journal),
    );

    const changed: FileRecord[] = [];
    try {
      for (const record of files) {
        renameSync(join(lock, "next-" + record.file), join(dir, record.file));
        changed.push(record);
      }
      renameSync(staged, revision);
      return revision;
    } catch (error) {
      try {
        for (const record of changed.reverse()) {
          const dest = join(dir, record.file);
          if (record.existed) {
            restoreFile(
              lock,
              join(lock, record.file + ".old"),
              dest,
              record.file,
            );
          } else {
            rmSync(dest, { force: true });
          }
        }
      } catch (rollbackError) {
        preserveLock = true;
        const msg = error instanceof Error ? error.message : String(error);
        const rbMsg =
          rollbackError instanceof Error
            ? rollbackError.message
            : String(rollbackError);
        throw Error(
          `Failed to publish ${kind} (${msg}) and rollback failed (${rbMsg}). Backups are preserved in ${lock}.`,
        );
      }
      throw error;
    }
  } finally {
    if (preserveLock) {
      releaseOwner(lock);
    } else {
      try {
        rmSync(lock, RM_OPTS);
      } catch {
        releaseOwner(lock);
      }
    }
  }
}
