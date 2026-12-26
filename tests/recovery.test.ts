import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import type * as FsModule from "node:fs";
import { hostname, platform, tmpdir } from "node:os";
import { basename, join } from "node:path";
import { afterEach, expect, test, vi } from "vitest";

type RenameHook = (
  oldPath: FsModule.PathLike,
  newPath: FsModule.PathLike,
  realRename: typeof FsModule.renameSync,
) => void;

type RmHook = (
  target: FsModule.PathLike,
  options: FsModule.RmOptions | undefined,
  realRm: typeof FsModule.rmSync,
) => void;

const hooks: {
  rename?: RenameHook;
  rm?: RmHook;
  mkdir?: (path: string) => void;
} = {};

vi.mock("node:os", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:os")>();
  return { ...actual, platform: vi.fn(actual.platform) };
});

vi.mock("node:fs", async (importOriginal) => {
  const actual = await importOriginal<typeof FsModule>();
  return {
    ...actual,
    mkdirSync(
      path: FsModule.PathLike,
      options?: FsModule.MakeDirectoryOptions,
    ) {
      hooks.mkdir?.(String(path));
      return actual.mkdirSync(path, options);
    },
    renameSync(oldPath: FsModule.PathLike, newPath: FsModule.PathLike) {
      if (hooks.rename) {
        hooks.rename(oldPath, newPath, actual.renameSync);
        return;
      }
      actual.renameSync(oldPath, newPath);
    },
    rmSync(target: FsModule.PathLike, options?: FsModule.RmOptions) {
      if (hooks.rm) {
        hooks.rm(target, options, actual.rmSync);
        return;
      }
      actual.rmSync(target, options);
    },
  };
});

const fs = await vi.importActual<typeof FsModule>("node:fs");
const { publish, sourceState } = await import("../src/history.ts");

const temporary: string[] = [];
const children: ChildProcess[] = [];

function scratch(label = "rezzy-history test ") {
  const root = fs.mkdtempSync(join(tmpdir(), label));
  temporary.push(root);
  return root;
}

function read(path: string) {
  return fs.readFileSync(path, "utf8");
}

function deadPid() {
  const out = execFileSync(
    process.execPath,
    ["-e", "process.stdout.write(String(process.pid))"],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
  );
  return Number(out.trim());
}

function spawnSleeper() {
  const child = spawn(
    process.execPath,
    ["-e", "setInterval(() => {}, 60000)"],
    {
      stdio: "ignore",
    },
  );
  children.push(child);
  if (!child.pid) throw Error("Failed to spawn live child process");
  return child;
}

function stopChild(child: ChildProcess) {
  return new Promise<void>((resolve) => {
    if (child.exitCode !== null || child.signalCode !== null) {
      resolve();
      return;
    }
    child.once("exit", () => resolve());
    child.kill();
  });
}

function setLockPid(lock: string, pid: number, startedAt = Date.now()) {
  const ownerPath = join(lock, "owner.json");
  const owner = JSON.parse(read(ownerPath));
  owner.pid = pid;
  owner.host = hostname();
  owner.startedAt = startedAt;
  fs.writeFileSync(ownerPath, JSON.stringify(owner));
}

function save(
  dir: string,
  value: string,
  kind: "resume" | "cover-letter" = "resume",
) {
  return publish(
    dir,
    kind,
    Buffer.from(value),
    Buffer.from("pdf " + value),
    sourceState(dir, kind),
  );
}

function captureCrash(
  setup: (dir: string) => void,
  trigger: (dir: string, snapshot: () => string) => void,
) {
  const work = scratch("rezzy work dir ");
  setup(work);
  let crashed = "";
  const snapshot = () => {
    crashed = scratch("rezzy crashed dir ");
    fs.cpSync(work, crashed, { recursive: true });
    return crashed;
  };
  trigger(work, snapshot);
  expect(crashed).not.toBe("");
  return crashed;
}

afterEach(async () => {
  hooks.rename = undefined;
  hooks.rm = undefined;
  hooks.mkdir = undefined;
  vi.mocked(platform).mockReset();
  for (const child of children.splice(0)) {
    await stopChild(child);
  }
  for (const dir of temporary.splice(0)) {
    fs.rmSync(dir, {
      recursive: true,
      force: true,
      maxRetries: 3,
      retryDelay: 50,
    });
  }
});

test("recovers crash between tex and pdf renames on retry, including paths with spaces", () => {
  const crashed = captureCrash(
    (dir) => {
      save(dir, "v1");
    },
    (dir, snapshot) => {
      hooks.rename = (oldPath, newPath, realRename) => {
        if (basename(String(oldPath)) === "next-resume.pdf") {
          snapshot();
          throw Error("simulated crash before pdf rename");
        }
        realRename(oldPath, newPath);
      };
      expect(() => save(dir, "v2")).toThrow(/simulated crash/);
    },
  );
  hooks.rename = undefined;

  // Crashed dir is mismatched: resume.tex is v2 while resume.pdf is still pdf v1.
  expect(read(join(crashed, "resume.tex"))).toBe("v2");
  expect(read(join(crashed, "resume.pdf"))).toBe("pdf v1");

  const lock = join(crashed, "history", "resume", ".publishing");
  setLockPid(lock, deadPid());

  // Even if the retry fails before replacing working files, recovery already fixed the mismatch.
  hooks.rename = (oldPath, newPath, realRename) => {
    if (basename(String(oldPath)) === "next-resume.tex") {
      throw Error("retry failed before rename");
    }
    realRename(oldPath, newPath);
  };
  expect(() => save(crashed, "v3")).toThrow(/retry failed before rename/);
  hooks.rename = undefined;

  expect(read(join(crashed, "resume.tex"))).toBe("v1");
  expect(read(join(crashed, "resume.pdf"))).toBe("pdf v1");
  expect(fs.existsSync(lock)).toBe(false);

  // Subsequent publish succeeds cleanly as revision 002 without losing 001.
  const rev = save(crashed, "v3");
  expect(rev).toBe(join(crashed, "history", "resume", "002"));
  expect(read(join(crashed, "resume.tex"))).toBe("v3");
  expect(read(join(crashed, "resume.pdf"))).toBe("pdf v3");
  expect(read(join(crashed, "history", "resume", "001", "resume.tex"))).toBe(
    "v1",
  );
  expect(fs.readdirSync(join(crashed, "history", "resume")).sort()).toEqual([
    "001",
    "002",
  ]);
});

test("recovers first-ever publish crashed between tex and pdf renames without orphan files", () => {
  const crashed = captureCrash(
    () => {},
    (dir, snapshot) => {
      hooks.rename = (oldPath, newPath, realRename) => {
        if (basename(String(oldPath)) === "next-resume.pdf") {
          snapshot();
          throw Error("crash on first publish");
        }
        realRename(oldPath, newPath);
      };
      expect(() => save(dir, "first")).toThrow(/crash on first publish/);
    },
  );
  hooks.rename = undefined;

  expect(read(join(crashed, "resume.tex"))).toBe("first");
  expect(fs.existsSync(join(crashed, "resume.pdf"))).toBe(false);

  const lock = join(crashed, "history", "resume", ".publishing");
  setLockPid(lock, deadPid());

  // Abort retry before rename 1 to confirm recovery removed the orphan resume.tex.
  hooks.rename = (oldPath, newPath, realRename) => {
    if (basename(String(oldPath)) === "next-resume.tex") {
      throw Error("stop before rename 1");
    }
    realRename(oldPath, newPath);
  };
  expect(() => save(crashed, "second")).toThrow(/stop before rename 1/);
  hooks.rename = undefined;

  expect(fs.existsSync(join(crashed, "resume.tex"))).toBe(false);
  expect(fs.existsSync(join(crashed, "resume.pdf"))).toBe(false);

  const rev = save(crashed, "second");
  expect(rev).toBe(join(crashed, "history", "resume", "001"));
  expect(read(join(crashed, "resume.tex"))).toBe("second");
  expect(read(join(crashed, "resume.pdf"))).toBe("pdf second");
});

test("recovers crash between pdf rename and snapshot commit while preserving existing snapshots", () => {
  const crashed = captureCrash(
    (dir) => {
      save(dir, "v1");
    },
    (dir, snapshot) => {
      hooks.rename = (oldPath, newPath, realRename) => {
        if (basename(String(oldPath)) === "snapshot") {
          snapshot();
          throw Error("crash before snapshot commit");
        }
        realRename(oldPath, newPath);
      };
      expect(() => save(dir, "v2")).toThrow(/crash before snapshot commit/);
    },
  );
  hooks.rename = undefined;

  const lock = join(crashed, "history", "resume", ".publishing");
  setLockPid(lock, deadPid());

  // Pre-existing independent 002 snapshot must not be overwritten.
  const existing002 = join(crashed, "history", "resume", "002");
  fs.mkdirSync(existing002, { recursive: true });
  fs.writeFileSync(join(existing002, "resume.tex"), "committed elsewhere");
  fs.writeFileSync(join(existing002, "resume.pdf"), "pdf committed elsewhere");

  const rev = save(crashed, "v3");
  expect(rev).toBe(join(crashed, "history", "resume", "003"));
  expect(read(join(existing002, "resume.tex"))).toBe("committed elsewhere");
  expect(read(join(crashed, "history", "resume", "001", "resume.tex"))).toBe(
    "v1",
  );
  expect(read(join(crashed, "resume.tex"))).toBe("v3");
  expect(read(join(crashed, "resume.pdf"))).toBe("pdf v3");
  expect(fs.existsSync(lock)).toBe(false);
});

test("recovers crash after snapshot commit before lock removal, preserving snapshot and manual edits", () => {
  const crashed = captureCrash(
    (dir) => {
      save(dir, "v1");
    },
    (dir, snapshot) => {
      hooks.rm = (target, options, realRm) => {
        if (basename(String(target)) === ".publishing") {
          snapshot();
        }
        realRm(target, options);
      };
      save(dir, "v2");
    },
  );
  hooks.rm = undefined;
  hooks.mkdir = undefined;
  vi.mocked(platform).mockReset();

  const lock = join(crashed, "history", "resume", ".publishing");
  expect(fs.existsSync(lock)).toBe(true);
  expect(read(join(crashed, "history", "resume", "002", "resume.tex"))).toBe(
    "v2",
  );
  setLockPid(lock, deadPid());

  // User makes a manual edit after the committed snapshot before retrying.
  fs.writeFileSync(join(crashed, "resume.tex"), "manual edit on v2");

  // Even if retry fails before its renames, 002 and the manual edit stay intact.
  hooks.rename = (oldPath, newPath, realRename) => {
    if (basename(String(oldPath)) === "next-resume.tex") {
      throw Error("stop after recovery");
    }
    realRename(oldPath, newPath);
  };
  expect(() => save(crashed, "manual edit on v2")).toThrow(
    /stop after recovery/,
  );
  hooks.rename = undefined;

  expect(read(join(crashed, "resume.tex"))).toBe("manual edit on v2");
  expect(read(join(crashed, "history", "resume", "002", "resume.tex"))).toBe(
    "v2",
  );
  expect(fs.existsSync(lock)).toBe(false);

  const rev = save(crashed, "manual edit on v2");
  expect(rev).toBe(join(crashed, "history", "resume", "003"));
  expect(read(join(crashed, "history", "resume", "002", "resume.tex"))).toBe(
    "v2",
  );
  expect(read(join(crashed, "history", "resume", "003", "resume.tex"))).toBe(
    "manual edit on v2",
  );
});

test("preserves manual edits after staging crash or uncommitted partial rename", () => {
  // 1. Crash during staging: manual edit is untouched by recovery.
  const stagingCrash = captureCrash(
    (dir) => {
      save(dir, "v1");
    },
    (dir, snapshot) => {
      hooks.rename = (oldPath, newPath, realRename) => {
        if (
          basename(String(newPath)) === "journal.json" &&
          fs.existsSync(
            join(dir, "history", "resume", ".publishing", "journal.json"),
          )
        ) {
          snapshot();
          throw Error("crash during staging");
        }
        realRename(oldPath, newPath);
      };
      expect(() => save(dir, "v2")).toThrow(/crash during staging/);
    },
  );
  hooks.rename = undefined;
  setLockPid(join(stagingCrash, "history", "resume", ".publishing"), deadPid());
  fs.writeFileSync(
    join(stagingCrash, "resume.tex"),
    "manual edit during staging",
  );
  const revStaging = save(stagingCrash, read(join(stagingCrash, "resume.tex")));
  expect(revStaging).toBe(join(stagingCrash, "history", "resume", "002"));
  expect(read(join(revStaging, "resume.tex"))).toBe(
    "manual edit during staging",
  );

  // 2. Crash between renames + manual edit: conflicting retry refuses and preserves both edit and backups.
  const partialCrash = captureCrash(
    (dir) => {
      save(dir, "v1");
    },
    (dir, snapshot) => {
      hooks.rename = (oldPath, newPath, realRename) => {
        if (basename(String(oldPath)) === "next-resume.pdf") {
          snapshot();
          throw Error("crash mid-rename");
        }
        realRename(oldPath, newPath);
      };
      expect(() => save(dir, "v2")).toThrow(/crash mid-rename/);
    },
  );
  hooks.rename = undefined;
  const lock = join(partialCrash, "history", "resume", ".publishing");
  setLockPid(lock, deadPid());
  fs.writeFileSync(join(partialCrash, "resume.tex"), "hand edited after crash");

  expect(() => save(partialCrash, "stale v2 retry")).toThrow(/manually edited/);
  expect(read(join(partialCrash, "resume.tex"))).toBe(
    "hand edited after crash",
  );
  expect(read(join(partialCrash, "resume.pdf"))).toBe("pdf v1");
  expect(read(join(lock, "resume.tex.old"))).toBe("v1");
  expect(read(join(lock, "resume.pdf.old"))).toBe("pdf v1");

  // Publishing the manual edit itself succeeds cleanly on retry without clobbering it.
  const revManual = save(partialCrash, "hand edited after crash");
  expect(revManual).toBe(join(partialCrash, "history", "resume", "002"));
  expect(read(join(partialCrash, "resume.tex"))).toBe(
    "hand edited after crash",
  );
  expect(read(join(partialCrash, "resume.pdf"))).toBe(
    "pdf hand edited after crash",
  );
  expect(fs.existsSync(lock)).toBe(false);
});

test("preserves backups when in-process rollback or recovery fails, then recovers on retry", () => {
  // 1. In-process rename failure + rollback failure preserves .publishing and backups, and same-process retry recovers.
  const dir = scratch();
  save(dir, "v1");
  hooks.rename = (oldPath, newPath, realRename) => {
    const src = basename(String(oldPath));
    if (src === "next-resume.pdf") {
      throw Error("disk busy on pdf");
    }
    if (src.startsWith("restore-resume.tex-")) {
      throw Error("rollback blocked");
    }
    realRename(oldPath, newPath);
  };
  expect(() => save(dir, "v2")).toThrow(
    /rollback failed.*Backups are preserved/,
  );
  hooks.rename = undefined;

  const lock = join(dir, "history", "resume", ".publishing");
  expect(fs.existsSync(lock)).toBe(true);
  expect(read(join(lock, "resume.tex.old"))).toBe("v1");
  expect(read(join(lock, "resume.pdf.old"))).toBe("pdf v1");
  expect(read(join(lock, "snapshot", "resume.tex"))).toBe("v2");

  // Same-process retry must not deadlock on its own PID; it recovers and publishes v3.
  const rev = save(dir, "v3");
  expect(rev).toBe(join(dir, "history", "resume", "002"));
  expect(read(join(dir, "resume.tex"))).toBe("v3");
  expect(read(join(dir, "resume.pdf"))).toBe("pdf v3");
  expect(fs.existsSync(lock)).toBe(false);

  // 2. Recovery failure mid-rollback (P2) preserves both backups; next retry finishes recovery.
  const p2Crash = captureCrash(
    (d) => {
      save(d, "v1");
    },
    (d, snapshot) => {
      hooks.rename = (oldPath, newPath, realRename) => {
        if (basename(String(oldPath)) === "snapshot") {
          snapshot();
          throw Error("crash before snapshot");
        }
        realRename(oldPath, newPath);
      };
      expect(() => save(d, "v2")).toThrow(/crash before snapshot/);
    },
  );
  hooks.rename = undefined;
  const p2Lock = join(p2Crash, "history", "resume", ".publishing");
  setLockPid(p2Lock, deadPid());

  hooks.rename = (oldPath, newPath, realRename) => {
    if (basename(String(oldPath)).startsWith("restore-resume.tex-")) {
      throw Error("tex restore failed");
    }
    realRename(oldPath, newPath);
  };
  expect(() => save(p2Crash, "v3")).toThrow(/tex restore failed/);
  hooks.rename = undefined;

  // pdf was restored, tex restore failed, and BOTH .old backups are still intact.
  expect(read(join(p2Crash, "resume.pdf"))).toBe("pdf v1");
  expect(read(join(p2Crash, "resume.tex"))).toBe("v2");
  expect(read(join(p2Lock, "resume.tex.old"))).toBe("v1");
  expect(read(join(p2Lock, "resume.pdf.old"))).toBe("pdf v1");

  const revAfterPartial = save(p2Crash, "v3");
  expect(revAfterPartial).toBe(join(p2Crash, "history", "resume", "002"));
  expect(read(join(p2Crash, "resume.tex"))).toBe("v3");
  expect(read(join(p2Crash, "resume.pdf"))).toBe("pdf v3");
  expect(fs.existsSync(p2Lock)).toBe(false);

  // 3. Corrupted backup during recovery refuses and preserves lock.
  const corruptCrash = captureCrash(
    (d) => {
      save(d, "v1");
    },
    (d, snapshot) => {
      hooks.rename = (oldPath, newPath, realRename) => {
        if (basename(String(oldPath)) === "next-resume.pdf") {
          snapshot();
          throw Error("crash mid-rename");
        }
        realRename(oldPath, newPath);
      };
      expect(() => save(d, "v2")).toThrow(/crash mid-rename/);
    },
  );
  hooks.rename = undefined;
  const corruptLock = join(corruptCrash, "history", "resume", ".publishing");
  setLockPid(corruptLock, deadPid());
  fs.writeFileSync(join(corruptLock, "resume.tex.old"), "corrupted backup");

  expect(() => save(corruptCrash, "v3")).toThrow(
    /backup .* missing or modified/,
  );
  expect(fs.existsSync(corruptLock)).toBe(true);
  expect(read(join(corruptCrash, "resume.tex"))).toBe("v2");
});

test("handles stale empty locks and refuses unknown files without a recovery journal", () => {
  const dir = scratch();
  save(dir, "v1");
  const lock = join(dir, "history", "resume", ".publishing");
  fs.mkdirSync(lock);

  // Fresh empty lock is treated as active.
  expect(() => save(dir, "v2")).toThrow(/already in progress/);
  expect(fs.existsSync(lock)).toBe(true);

  // Backdate mtime past stale threshold -> safely recovered.
  const oldTime = new Date(Date.now() - 120_000);
  fs.utimesSync(lock, oldTime, oldTime);
  const rev = save(dir, "v2");
  expect(rev).toBe(join(dir, "history", "resume", "002"));
  expect(read(join(dir, "resume.tex"))).toBe("v2");

  // Stale lock with unrecognized backup file and no journal is preserved.
  fs.mkdirSync(lock);
  const unknown = join(lock, "resume.tex.old");
  fs.writeFileSync(unknown, "manual backup");
  fs.utimesSync(unknown, oldTime, oldTime);
  fs.utimesSync(lock, oldTime, oldTime);
  expect(() => save(dir, "v3")).toThrow(/no recovery journal/);
  expect(read(unknown)).toBe("manual backup");
  expect(read(join(dir, "resume.tex"))).toBe("v2");
});

test("preserves active locks under live contention and recovers once the holder exits", async () => {
  const crashed = captureCrash(
    (dir) => {
      save(dir, "v1");
    },
    (dir, snapshot) => {
      hooks.rename = (oldPath, newPath, realRename) => {
        if (basename(String(oldPath)) === "next-resume.pdf") {
          snapshot();
          throw Error("capture live lock");
        }
        realRename(oldPath, newPath);
      };
      expect(() => save(dir, "v2")).toThrow(/capture live lock/);
    },
  );
  hooks.rename = undefined;

  const lock = join(crashed, "history", "resume", ".publishing");
  const holder = spawnSleeper();
  setLockPid(lock, holder.pid!, Date.now() - 120_000);
  const old = new Date(Date.now() - 120_000);
  for (const name of fs.readdirSync(lock))
    fs.utimesSync(join(lock, name), old, old);
  fs.utimesSync(lock, old, old);

  // Live holder: publish must reject without touching lock or working files.
  expect(() => save(crashed, "contender")).toThrow(/already in progress/);
  expect(fs.existsSync(lock)).toBe(true);
  expect(read(join(crashed, "resume.tex"))).toBe("v2");
  expect(read(join(crashed, "resume.pdf"))).toBe("pdf v1");

  // Once holder exits, retry immediately recovers and publishes cleanly.
  await stopChild(holder);
  const rev = save(crashed, "v3");
  expect(rev).toBe(join(crashed, "history", "resume", "002"));
  expect(read(join(crashed, "resume.tex"))).toBe("v3");
  expect(read(join(crashed, "resume.pdf"))).toBe("pdf v3");
  expect(fs.existsSync(lock)).toBe(false);
});

test.each([".publishing", ".publishing.recover"])(
  "retries transient Windows EPERM while creating %s",
  (name) => {
    vi.mocked(platform).mockReturnValue("win32");
    const dir = scratch();
    save(dir, "seed");
    const root = join(dir, "history", "resume");
    if (name === ".publishing.recover") {
      const stale = join(root, ".publishing");
      fs.mkdirSync(stale);
      const old = new Date(Date.now() - 120_000);
      fs.utimesSync(stale, old, old);
    }
    let calls = 0;
    hooks.mkdir = (path) => {
      if (path === join(root, name) && ++calls === 1)
        throw Object.assign(Error("pending lock deletion"), { code: "EPERM" });
    };
    expect(save(dir, "next")).toBe(join(root, "002"));
    expect(calls).toBe(2);
    expect(read(join(dir, "resume.pdf"))).toBe("pdf next");
    expect(fs.existsSync(join(root, name))).toBe(false);
  },
);

test("Windows lock retries respect a publisher that wins the race", () => {
  vi.mocked(platform).mockReturnValue("win32");
  const dir = scratch();
  save(dir, "seed");
  const lock = join(dir, "history", "resume", ".publishing");
  hooks.mkdir = (path) => {
    if (path !== lock) return;
    hooks.mkdir = undefined;
    fs.mkdirSync(lock);
    fs.writeFileSync(join(lock, "resume.tex.old"), "another publisher");
    throw Object.assign(Error("pending lock deletion"), { code: "EPERM" });
  };
  expect(() => save(dir, "next")).toThrow(/already in progress/);
  expect(read(join(lock, "resume.tex.old"))).toBe("another publisher");
  expect(read(join(dir, "resume.tex"))).toBe("seed");
});

test("a persistent Windows lock permission error preserves the original files", () => {
  vi.mocked(platform).mockReturnValue("win32");
  const dir = scratch();
  save(dir, "seed");
  const denied = Object.assign(Error("access denied"), { code: "EPERM" });
  let calls = 0;
  hooks.mkdir = (path) => {
    if (basename(path) === ".publishing") {
      calls++;
      throw denied;
    }
  };
  expect(() => save(dir, "next")).toThrow(denied);
  expect(calls).toBe(4);
  expect(read(join(dir, "resume.tex"))).toBe("seed");
  expect(read(join(dir, "resume.pdf"))).toBe("pdf seed");
});

test("concurrent processes racing to publish never leave mismatched files or corrupt snapshots", async () => {
  const dir = scratch("rezzy concurrent dir ");
  save(dir, "seed");

  const workerScript = `
    import { publish, sourceState } from ${JSON.stringify(new URL("../src/history.ts", import.meta.url).href)};
    const [dir, tag] = process.argv.slice(1);
    let ok = 0;
    let contended = 0;
    for (let i = 0; i < 15; i++) {
      const value = tag + "-" + i;
      try {
        publish(dir, "resume", Buffer.from(value), Buffer.from("pdf " + value), sourceState(dir, "resume"));
        ok++;
      } catch (err) {
        if (!/already in progress|concurrent publish|since drafting started/i.test(err.message)) {
          console.error(err);
          process.exit(2);
        }
        contended++;
      }
    }
    process.stdout.write(JSON.stringify({ ok, contended }));
  `;

  const runWorker = (tag: string) =>
    new Promise<{ code: number | null; stdout: string; stderr: string }>(
      (resolve) => {
        const child = spawn(
          process.execPath,
          ["--input-type=module", "-e", workerScript, dir, tag],
          { stdio: ["ignore", "pipe", "pipe"] },
        );
        children.push(child);
        let stdout = "";
        let stderr = "";
        child.stdout.on("data", (d) => (stdout += d));
        child.stderr.on("data", (d) => (stderr += d));
        child.once("exit", (code) => resolve({ code, stdout, stderr }));
      },
    );

  const results = await Promise.all([
    runWorker("worker-a"),
    runWorker("worker-b"),
    runWorker("worker-c"),
  ]);

  let totalOk = 0;
  for (const r of results) {
    expect(r.stderr).toBe("");
    expect(r.code).toBe(0);
    const parsed = JSON.parse(r.stdout) as { ok: number; contended: number };
    totalOk += parsed.ok;
  }
  expect(totalOk).toBeGreaterThan(0);

  // Working files must match each other and no lock may remain.
  const finalTex = read(join(dir, "resume.tex"));
  const finalPdf = read(join(dir, "resume.pdf"));
  expect(finalPdf).toBe("pdf " + finalTex);
  expect(fs.existsSync(join(dir, "history", "resume", ".publishing"))).toBe(
    false,
  );

  // Every committed snapshot must be intact and self-consistent.
  const revs = fs.readdirSync(join(dir, "history", "resume")).sort();
  expect(revs.length).toBe(1 + totalOk);
  for (const rev of revs) {
    const tex = read(join(dir, "history", "resume", rev, "resume.tex"));
    const pdf = read(join(dir, "history", "resume", rev, "resume.pdf"));
    expect(pdf).toBe("pdf " + tex);
  }
});

test("concurrent processes racing to recover the same abandoned publish stay consistent", async () => {
  const crashed = captureCrash(
    (dir) => {
      save(dir, "v1");
    },
    (dir, snapshot) => {
      hooks.rename = (oldPath, newPath, realRename) => {
        if (basename(String(oldPath)) === "next-resume.pdf") {
          snapshot();
          throw Error("crash before pdf rename");
        }
        realRename(oldPath, newPath);
      };
      expect(() => save(dir, "v2")).toThrow(/crash before pdf rename/);
    },
  );
  hooks.rename = undefined;
  setLockPid(join(crashed, "history", "resume", ".publishing"), deadPid());

  const workerScript = `
    import { publish, sourceState } from ${JSON.stringify(new URL("../src/history.ts", import.meta.url).href)};
    const [dir, tag] = process.argv.slice(1);
    try {
      const rev = publish(dir, "resume", Buffer.from(tag), Buffer.from("pdf " + tag), sourceState(dir, "resume"));
      process.stdout.write(JSON.stringify({ status: "ok", rev }));
    } catch (err) {
      if (!/already in progress|concurrent publish|since drafting started/i.test(err.message)) {
        console.error(err);
        process.exit(2);
      }
      process.stdout.write(JSON.stringify({ status: "contended" }));
    }
  `;

  const runWorker = (tag: string) =>
    new Promise<{ code: number | null; stdout: string; stderr: string }>(
      (resolve) => {
        const child = spawn(
          process.execPath,
          ["--input-type=module", "-e", workerScript, crashed, tag],
          { stdio: ["ignore", "pipe", "pipe"] },
        );
        children.push(child);
        let stdout = "";
        let stderr = "";
        child.stdout.on("data", (d) => (stdout += d));
        child.stderr.on("data", (d) => (stderr += d));
        child.once("exit", (code) => resolve({ code, stdout, stderr }));
      },
    );

  const results = await Promise.all([
    runWorker("recover-a"),
    runWorker("recover-b"),
    runWorker("recover-c"),
  ]);

  let okCount = 0;
  for (const r of results) {
    expect(r.stderr).toBe("");
    expect(r.code).toBe(0);
    const parsed = JSON.parse(r.stdout) as { status: string };
    if (parsed.status === "ok") okCount++;
  }
  expect(okCount).toBeGreaterThanOrEqual(1);

  const finalTex = read(join(crashed, "resume.tex"));
  const finalPdf = read(join(crashed, "resume.pdf"));
  expect(finalPdf).toBe("pdf " + finalTex);
  expect(read(join(crashed, "history", "resume", "001", "resume.tex"))).toBe(
    "v1",
  );
  expect(fs.readdirSync(join(crashed, "history", "resume")).sort().length).toBe(
    1 + okCount,
  );
  expect(fs.existsSync(join(crashed, "history", "resume", ".publishing"))).toBe(
    false,
  );
  expect(
    fs.existsSync(join(crashed, "history", "resume", ".publishing.recover")),
  ).toBe(false);
});
