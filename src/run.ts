import { parseArgs } from "node:util";
import { compiler } from "./compiler.ts";
import { application, workspace } from "./workspace.ts";

async function run() {
  const { values: a } = parseArgs({
    options: {
      setup: { type: "boolean" },
      workspace: { type: "boolean" },
      company: { type: "string" },
      role: { type: "string" },
      id: { type: "string" },
      source: { type: "string" },
      kind: { type: "string" },
      pages: { type: "string" },
      expect: { type: "string", multiple: true },
      out: { type: "string" },
      check: { type: "boolean" },
    },
  });
  if (a.workspace) return workspace();
  if (a.company && a.role)
    return application(workspace(), a.company, a.role, a.id);
  if (a.setup) return compiler(true);
  if (
    !a.source ||
    (a.kind !== "resume" && a.kind !== "cover-letter") ||
    Boolean(a.out) === Boolean(a.check)
  )
    throw Error(
      "Supply --source FILE --kind resume|cover-letter --expect NAME --expect CONTACT [--pages N] and either --check or --out DIR",
    );
  const { build } = await import("./document.ts");
  return build(
    await compiler(false),
    a.source,
    a.kind,
    Number(a.pages ?? 1),
    a.expect ?? [],
    a.out,
  );
}
run()
  .then((result) => console.log(result))
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  });
