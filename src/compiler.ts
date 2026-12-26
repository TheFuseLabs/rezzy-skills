import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { homedir } from "node:os";
import { delimiter, dirname, isAbsolute, join } from "node:path";
import {
  existsSync,
  lstatSync,
  realpathSync,
  statSync,
  mkdirSync,
  mkdtempSync,
  renameSync,
  rmSync,
  writeFileSync,
  chmodSync,
} from "node:fs";

const releases: Record<string, [string, string]> = {
  "darwin-arm64": [
    "aarch64-apple-darwin",
    "a3f1cac7c5678f01661a92212f58480ae3b0634115d880dbc59e2953ded45667",
  ],
  "darwin-x64": [
    "x86_64-apple-darwin",
    "7c90ef5b6ddb1eb1937e4337add5237b79338e4b9676459fa91187d24d6cdf80",
  ],
  "linux-arm64": [
    "aarch64-unknown-linux-musl",
    "b10954a95404f3ab2328d2fa59a5ebab8e657f893fab096f98be8db7c0c979b8",
  ],
  "linux-x64": [
    "x86_64-unknown-linux-musl",
    "8533d07f9ccbd7a65824b9e0459041bca34af1eb33daba48f59215593753a3b7",
  ],
  "win32-x64": [
    "x86_64-pc-windows-msvc",
    "f61ce51f0b0ade1015b7de7ef368541c5424e9756ecbd0d7af97d6d48030845f",
  ],
};
const windows = process.platform === "win32";
const exe = windows ? "tectonic.exe" : "tectonic";
const version = "0.17.0";

// Resolve once before changing to a scratch directory. Never search the
// current directory or project-local package executables for system tools.
function findTool(name: "tectonic" | "tar") {
  const cwd = realpathSync(".");
  for (const dir of (process.env.PATH ?? "").split(delimiter)) {
    if (!isAbsolute(dir) || /[\\/]node_modules[\\/]\.bin[\\/]*$/i.test(dir))
      continue;
    const file = join(dir, windows ? name + ".exe" : name);
    if (!existsSync(file)) continue;
    if (realpathSync(dir) === cwd) continue;
    const target = realpathSync(file);
    if (dirname(target) === cwd) continue;
    const info = statSync(target);
    if (info.isFile() && (windows || info.mode & 0o111)) return target;
  }
}

export async function compiler(allowDownload: boolean) {
  const platform = process.platform + "-" + process.arch;
  const bin = join(
    homedir(),
    ".rezzy",
    "bin",
    "tectonic-" + version + "-" + platform,
  );
  const cached = join(bin, exe);
  const entry = lstatSync(cached, { throwIfNoEntry: false });
  if (entry) {
    if (
      !entry.isFile() ||
      (!windows && !(entry.mode & 0o111)) ||
      lstatSync(bin).isSymbolicLink()
    )
      throw Error(
        "Expected a regular private Tectonic executable at " + cached,
      );
    return cached;
  }
  const installed = findTool("tectonic");
  if (installed) return installed;
  if (!allowDownload)
    throw Error(
      "Tectonic missing. Use --setup only after approving the download.",
    );
  const release = releases[platform];
  if (!release) throw Error("No bundled compiler for " + platform);
  const tar = findTool("tar");
  if (!tar)
    throw Error("Install a trusted tar executable before running --setup.");
  const [target, sha] = release;
  const archive =
    "tectonic-" + version + "-" + target + (windows ? ".zip" : ".tar.gz");
  const response = await fetch(
    "https://github.com/tectonic-typesetting/tectonic/releases/download/tectonic%40" +
      version +
      "/" +
      archive,
    { signal: AbortSignal.timeout(120000) },
  );
  if (!response.ok) throw Error("Tectonic download failed: " + response.status);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (createHash("sha256").update(bytes).digest("hex") !== sha)
    throw Error("Tectonic checksum mismatch");
  mkdirSync(join(bin, ".."), { recursive: true, mode: 0o700 });
  const tmp = mkdtempSync(bin + "-");
  try {
    writeFileSync(join(tmp, archive), bytes);
    execFileSync(tar, ["-xf", archive], { cwd: tmp, timeout: 30000 });
    rmSync(join(tmp, archive));
    chmodSync(join(tmp, exe), 0o700);
    execFileSync(join(tmp, exe), ["--version"], {
      stdio: "ignore",
      timeout: 5000,
    });
    if (!existsSync(cached)) renameSync(tmp, bin);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  return cached;
}
