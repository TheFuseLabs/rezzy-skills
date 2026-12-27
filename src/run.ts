import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { pipeline } from "./pipeline.ts";
import { build } from "./document.ts";
import { compiler } from "./compiler.ts";
import { assertSourceState, sourceState } from "./history.ts";
import { application, createProfileNote, workspace } from "./workspace.ts";

async function run() {
  const { values: a } = parseArgs({
    options: {
      pipeline: { type: "string" },
      setup: { type: "boolean" },
      compiler: { type: "boolean" },
      "only-cached": { type: "boolean" },
      workspace: { type: "boolean" },
      "create-note": { type: "string" },
      company: { type: "string" },
      role: { type: "string" },
      id: { type: "string" },
      state: { type: "string" },
      source: { type: "string" },
      candidate: { type: "string", multiple: true },
      "no-more-evidence": { type: "boolean" },
      "focused-edit": { type: "boolean" },
      kind: { type: "string" },
      pages: { type: "string" },
      out: { type: "string" },
      "base-state": { type: "string" },
      check: { type: "boolean" },
    },
  });
  if (a.pipeline !== undefined) {
    if (
      !a.pipeline ||
      Object.keys(a).some(
        (key) =>
          !["pipeline", "out", "base-state", "only-cached"].includes(key),
      ) ||
      (a.out !== undefined && !a.out) ||
      Boolean(a.out) !== (a["base-state"] !== undefined)
    )
      throw Error(
        "Use --pipeline FILE [--only-cached] [--out DIR --base-state STATE]",
      );
    if (a.out) assertSourceState(a["base-state"]);
    return JSON.stringify(
      await pipeline(
        readFileSync(a.pipeline, "utf8"),
        readExpected,
        a["only-cached"],
        a.out,
        a["base-state"],
      ),
    );
  }
  if (
    (a.candidate || a["no-more-evidence"] || a["focused-edit"]) &&
    (!a.source ||
      a.kind !== "resume" ||
      Number(a.pages ?? 1) !== 1 ||
      (a["focused-edit"] && (a.candidate || a["no-more-evidence"])))
  )
    throw Error(
      "Use fitting options only on a one-page resume. Use --focused-edit alone for a targeted edit.",
    );
  if (a.setup || a.compiler) {
    if (Object.keys(a).length !== 1)
      throw Error("Run --compiler or --setup separately from other options.");
    return compiler(Boolean(a.setup));
  }
  if (a["create-note"] !== undefined) {
    if (Object.keys(a).length !== 1 || process.stdin.isTTY)
      throw Error("Run --create-note NAME.md alone with Markdown on stdin.");
    return createProfileNote(
      workspace(),
      a["create-note"],
      readFileSync(0, "utf8"),
    );
  }
  if (a.workspace) return workspace();
  if (a.company && a.role)
    return application(workspace(), a.company, a.role, a.id);
  if (a.state !== undefined) {
    if (
      !a.state ||
      (a.kind !== "resume" && a.kind !== "cover-letter") ||
      a.source !== undefined ||
      a.out !== undefined ||
      a.check ||
      a["base-state"] !== undefined
    )
      throw Error("Supply --state DIR --kind resume|cover-letter");
    return sourceState(a.state, a.kind);
  }
  if (
    !a.source ||
    (a.kind !== "resume" && a.kind !== "cover-letter") ||
    (a.out !== undefined && !a.out) ||
    Boolean(a.out) === Boolean(a.check)
  )
    throw Error(
      "Supply --source FILE --kind resume|cover-letter [--pages N] and either --check or --out DIR --base-state STATE",
    );
  if (a.check && a["base-state"] !== undefined)
    throw Error("Use --base-state with --out, not --check");
  if (a.out) assertSourceState(a["base-state"]);
  const expected = readExpected();
  return build(
    await compiler(false),
    a.source,
    a.kind,
    Number(a.pages ?? 1),
    expected,
    a.out,
    a["base-state"],
    a["only-cached"],
    {
      candidates: a.candidate,
      noMoreEvidence: a["no-more-evidence"],
      focusedEdit: a["focused-edit"],
    },
  );
}
run()
  .then((result) => console.log(result))
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  });

function readExpected() {
  const expected = process.stdin.isTTY
    ? []
    : readFileSync(0, "utf8").trimEnd().split(/\r?\n/);
  if (expected.length < 2 || expected.some((value) => !value.trim()))
    throw Error(
      "Pass name, contact and any other expected text on stdin, one non-empty value per line.",
    );
  return expected;
}
