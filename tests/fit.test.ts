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
  expect(
    await fitResume(
      draft("over", 3300, 2),
      {
        candidates: overflow.map((d) => d.source),
        actions: overflow.map(() => "trim"),
      },
      async (file) => overflow[Number(file)],
    ),
  ).toMatchObject({ action: "overflow", trims: 15 });
  await expect(fit(draft("done"), thin)).rejects.toThrow(/Unexpected/);
});

test("structured drafts prioritize content length and retain the original if expansions fail", async () => {
  const fixed = { title: "Engineer" };
  const low = { ...draft("short page", 2650, 1, 70), fixed };
  expect(await fit(low)).toMatchObject({
    action: "ready",
    warnings: [expect.stringMatching(/Sparse/)],
  });
  const short = { ...draft("short content", 2649, 2, 70), fixed };
  expect(await fit(short)).toMatchObject({
    action: "expand",
    addCharacters: 1,
  });
  const changed = { ...low, fixed: { title: "Lead" } };
  expect(await fit(short, changed, draft("bad"))).toMatchObject({
    selected: short,
    action: "trim",
    warnings: [expect.any(String), expect.any(String)],
  });
  await expect(fit({ ...low, pages: 2 }, changed)).rejects.toThrow(/header/);
});

test("structured repair requires fewer violations and the content floor", async () => {
  const make = (id: string, n: number, flags: number[]) => ({
    ...draft(id, n, 1, 92, flags),
    fixed: {},
  });
  const base = make("base", 2800, [1, 2]);
  const good = make("good", 2650, []);
  expect(
    (await fit(base, make("same", 3000, [2, 3]), make("short", 2649, [])))
      .selected,
  ).toBe(base);
  expect(await fit(base, draft("invalid"), good)).toMatchObject({
    selected: good,
    repairs: 2,
    warnings: [expect.stringMatching(/header/)],
  });
  expect(await fit(base, good)).toMatchObject({
    selected: good,
    repairs: 1,
    action: "ready",
  });
});
