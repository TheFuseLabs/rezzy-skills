import { afterEach, expect, test, vi } from "vitest";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { publish, sourceState } from "../src/history.ts";

const fsHooks = vi.hoisted(() => ({
  beforeRename: undefined as
    | ((oldPath: string, newPath: string) => void)
    | undefined,
}));

vi.mock("node:fs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs")>();
  return {
    ...actual,
    renameSync: ((oldPath, newPath) => {
      fsHooks.beforeRename?.(String(oldPath), String(newPath));
      return actual.renameSync(oldPath, newPath);
    }) as typeof actual.renameSync,
  };
});

const temporary: string[] = [];
function scratch() {
  const root = mkdtempSync(join(tmpdir(), "rezzy-history-test-"));
  temporary.push(root);
  return root;
}

afterEach(() => {
  fsHooks.beforeRename = undefined;
  for (const path of temporary.splice(0))
    rmSync(path, { recursive: true, force: true });
});

const read = (p: string) => readFileSync(p, "utf8");

test("publish rolls back first working file when second replacement fails", () => {
  const dir = join(scratch(), "opening with spaces");
  mkdirSync(dir, { recursive: true });

  const first = publish(
    dir,
    "resume",
    Buffer.from("v1 tex"),
    Buffer.from("v1 pdf"),
    "absent",
  );
  const historyRoot = join(dir, "history", "resume");
  const lock = join(historyRoot, ".publishing");
  const expectedSecondSrc = join(lock, "next-resume.pdf");
  const expectedSecondDest = join(dir, "resume.pdf");

  let firstReplacedBeforeFailure = false;
  fsHooks.beforeRename = (oldPath, newPath) => {
    if (oldPath === expectedSecondSrc && newPath === expectedSecondDest) {
      firstReplacedBeforeFailure = read(join(dir, "resume.tex")) === "v2 tex";
      throw Object.assign(new Error("simulated second file replace failure"), {
        code: "EACCES",
      });
    }
  };

  expect(() =>
    publish(
      dir,
      "resume",
      Buffer.from("v2 tex"),
      Buffer.from("v2 pdf"),
      sourceState(dir, "resume"),
    ),
  ).toThrow("simulated second file replace failure");
  fsHooks.beforeRename = undefined;

  expect(firstReplacedBeforeFailure).toBe(true);
  expect(read(join(dir, "resume.tex"))).toBe("v1 tex");
  expect(read(join(dir, "resume.pdf"))).toBe("v1 pdf");
  expect(readdirSync(historyRoot)).toEqual(["001"]);
  expect(read(join(first, "resume.tex"))).toBe("v1 tex");
  expect(read(join(first, "resume.pdf"))).toBe("v1 pdf");
  expect(existsSync(lock)).toBe(false);

  const second = publish(
    dir,
    "resume",
    Buffer.from("v3 tex"),
    Buffer.from("v3 pdf"),
    sourceState(dir, "resume"),
  );
  expect(second).toBe(join(historyRoot, "002"));
  expect(read(join(dir, "resume.tex"))).toBe("v3 tex");
  expect(read(join(dir, "resume.pdf"))).toBe("v3 pdf");
  expect(readdirSync(historyRoot).sort()).toEqual(["001", "002"]);
  expect(read(join(first, "resume.tex"))).toBe("v1 tex");
  expect(read(join(first, "resume.pdf"))).toBe("v1 pdf");
  expect(read(join(second, "resume.tex"))).toBe("v3 tex");
  expect(read(join(second, "resume.pdf"))).toBe("v3 pdf");
  expect(existsSync(lock)).toBe(false);
});
