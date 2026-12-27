import { expect, test } from "vitest";
import { fitResume } from "../src/fit.ts";

function draft(
  source: string,
  characters = 2650,
  pages = 1,
  fillPercent = 90,
  wrapCandidates: number[] = [],
) {
  return {
    source,
    input: Buffer.from(source),
    characters,
    pages,
    fillPercent,
    wrapCandidates,
  };
}
const thin = draft("first", 1900);
function fit(
  initial: ReturnType<typeof draft>,
  ...files: ReturnType<typeof draft>[]
) {
  return fitResume(
    initial,
    { candidates: files.map((f) => f.source) },
    async (file) => files.find((f) => f.source === file)!,
  );
}

test("either short content or a low last baseline triggers expansion once", async () => {
  expect(await fit(thin)).toMatchObject({
    action: "expand",
    addCharacters: 750,
  });
  expect(await fit(draft("short page", 3000, 1, 75))).toMatchObject({
    action: "expand",
    addCharacters: 600,
  });
  expect(await fit(draft("boundary"))).toMatchObject({ action: "ready" });
  await expect(fit(thin, draft("only one"))).rejects.toThrow(/two independent/);
  expect(
    await fit(thin, draft("shorter", 1700), draft("same", 1900)),
  ).toMatchObject({ action: "ready", selected: thin, expanded: true });
});

test("rank by one-page fit then by growth and revalidate the winner", async () => {
  const longer = draft("longer", 3200);
  const over = draft("overflow", 3400, 2);
  expect((await fit(thin, longer, draft("other"))).selected).toBe(longer);
  expect((await fit(thin, over, longer)).selected).toBe(longer);
  const extra = draft("extra", 3600, 2);
  expect(await fit(thin, over, extra)).toMatchObject({
    action: "trim",
    selected: extra,
  });
  const wrap = draft("cut", 3100, 1, 93, [2]);
  expect(await fit(thin, over, extra, wrap)).toMatchObject({
    action: "repair",
    trims: 1,
  });
  expect(await fit(thin, over, extra, wrap, longer)).toMatchObject({
    action: "ready",
    selected: longer,
    trims: 1,
    repairs: 1,
  });
});

test("a failed candidate cannot replace a valid draft", async () => {
  const good = draft("good");
  const render = async (file: string) => {
    if (file !== "good") throw Error("Missing expected text");
    return good;
  };
  expect(
    await fitResume(thin, { candidates: ["bad", "good"] }, render),
  ).toMatchObject({ selected: good, warnings: ["bad: Missing expected text"] });
  await expect(
    fitResume(thin, { candidates: ["bad", "bad"] }, render),
  ).rejects.toThrow(/Both expansion drafts failed/);
});

test("bound retries, reject repeated inputs and never accept overflow", async () => {
  const wrap = (id: string) => draft(id, 3000, 1, 92, [1]);
  await expect(fit(wrap("base"), wrap("base"))).rejects.toThrow(/distinct/);
  const capped = await fit(wrap("base"), wrap("a"), wrap("b"));
  expect(capped.action).toBe("ready");
  expect(capped.warnings[0]).toMatch(/two repairs/);
  const overflow = Array.from({ length: 15 }, (_, i) =>
    draft(String(i), 3200, 2),
  );
  await expect(fit(draft("over", 3300, 2), ...overflow)).rejects.toThrow(
    /15 trims/,
  );
  await expect(fit(draft("done"), thin)).rejects.toThrow(/Unexpected/);
});
