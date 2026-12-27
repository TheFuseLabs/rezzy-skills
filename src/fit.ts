export type FitOptions = {
  candidates?: string[];
  noMoreEvidence?: boolean;
  focusedEdit?: boolean;
};

type Draft = {
  source: string;
  input: Buffer;
  pages: number;
  characters: number;
  fillPercent: number;
  wrapCandidates: number[];
};

// Replay ordered scratch drafts so checks and publication make the same
// decisions without trusting a saved score or keeping private drafts on disk.
export async function fitResume<T extends Draft>(
  initial: T,
  { candidates = [], noMoreEvidence }: FitOptions,
  render: (file: string) => Promise<T>,
) {
  if (candidates.length > 19 || candidates.some((file) => !file))
    throw Error("Supply at most 19 nonempty --candidate paths");
  let selected = initial;
  let index = 0;
  let expanded = false;
  let trims = 0;
  let repairs = 0;
  const warnings: string[] = [];
  const sparse = () => selected.characters < 2650 || selected.fillPercent < 90;
  const attempts = new Set([initial.input.toString("utf8")]);
  async function nextDraft() {
    const draft = await render(candidates[index++]);
    const tex = draft.input.toString("utf8");
    if (attempts.has(tex))
      throw Error("Supply a distinct revision for each --candidate");
    attempts.add(tex);
    return draft;
  }
  const result = (action: "expand" | "trim" | "repair" | "ready") => ({
    selected,
    action,
    trims,
    repairs,
    expanded,
    warnings,
    ...(action === "expand" && {
      addCharacters:
        Math.max(
          2650,
          Math.ceil(
            (selected.characters * 90) / Math.max(1, selected.fillPercent),
          ),
        ) - selected.characters,
    }),
  });
  while (true) {
    if (selected.pages > 1) {
      if (trims === 15)
        throw Error(
          "Still over one page after 15 trims. Review the content or agree on a longer target.",
        );
      if (index === candidates.length) return result("trim");
      selected = await nextDraft();
      trims++;
      continue;
    }
    if (!expanded && !noMoreEvidence && sparse()) {
      if (index === candidates.length) return result("expand");
      if (index + 2 > candidates.length)
        throw Error("Supply two independent expansion drafts with --candidate");
      const alternatives: T[] = [];
      for (const file of candidates.slice(index, index + 2)) {
        try {
          const draft = await nextDraft();
          if (draft.characters > selected.characters) alternatives.push(draft);
        } catch (error) {
          warnings.push(
            file +
              ": " +
              (error instanceof Error ? error.message : String(error)),
          );
        }
      }
      if (warnings.length === 2)
        throw Error("Both expansion drafts failed. " + warnings.join("\n"));
      expanded = true;
      alternatives.sort(
        (a, b) =>
          Number(a.pages > 1) - Number(b.pages > 1) ||
          b.characters - a.characters,
      );
      selected = alternatives[0] ?? selected;
      continue;
    }
    if (selected.wrapCandidates.length && repairs < 2) {
      if (index === candidates.length) return result("repair");
      selected = await nextDraft();
      repairs++;
      continue;
    }
    if (index !== candidates.length)
      throw Error(
        "Unexpected --candidate after fitting completed. Check the draft order.",
      );
    if (selected.wrapCandidates.length)
      warnings.push("Review remaining bullet wraps after two repairs.");
    if (sparse())
      warnings.push("Sparse resume. Report any remaining evidence gaps.");
    return result("ready");
  }
}
