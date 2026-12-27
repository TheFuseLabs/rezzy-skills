import { isDeepStrictEqual } from "node:util";

export const minimumCharacters = 2650;
type Action = "expand" | "repair" | "trim";
export type FitOptions = {
  actions?: Action[];
  candidates?: string[];
  noMoreEvidence?: boolean;
  focusedEdit?: boolean;
};

type Draft = {
  source: string;
  input: Buffer;
  fixed?: unknown;
  pages: number;
  characters: number;
  fillPercent: number;
  wrapCandidates: number[];
};

// Replay ordered scratch drafts so checks and publication make the same
// decisions without trusting a saved score or keeping private drafts on disk.
export async function fitResume<T extends Draft>(
  initial: T,
  { candidates = [], noMoreEvidence, actions }: FitOptions,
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
  function expectAction(action: Action, count = 1) {
    if (!actions) return;
    for (let i = index; i < index + count; i++) {
      if (actions[i] !== action)
        throw Error("Expected " + action + " at revisions[" + i + "]");
    }
  }
  const structured = initial.fixed !== undefined;
  const minimum = () =>
    structured
      ? minimumCharacters
      : Math.max(
          minimumCharacters,
          Math.ceil(
            (selected.characters * 90) / Math.max(1, selected.fillPercent),
          ),
        );
  const attempts = new Set([initial.input.toString("utf8")]);
  async function nextDraft() {
    const draft = await render(candidates[index++]);
    if (!isDeepStrictEqual(initial.fixed, draft.fixed))
      throw Error(
        "Keep header, education, section order and job and project details unchanged during fitting",
      );
    const source = draft.input.toString("utf8");
    if (!actions && attempts.has(source))
      throw Error("Supply a distinct revision for each --candidate");
    attempts.add(source);
    return draft;
  }
  async function tryCandidate() {
    const file = candidates[index];
    try {
      return await nextDraft();
    } catch (error) {
      warnings.push(
        (actions ? "Revision " + index : file) +
          ": " +
          (error instanceof Error ? error.message : String(error)),
      );
    }
  }
  const result = (action: Action | "ready" | "overflow") => ({
    selected,
    action,
    trims,
    repairs,
    expanded,
    warnings,
    ...(action === "expand" && {
      addCharacters: minimum() - selected.characters,
    }),
  });
  while (true) {
    const expand =
      !expanded && !noMoreEvidence && selected.characters < minimum();
    if (selected.pages > 1 && !(structured && expand)) {
      if (trims === 15) {
        const warning =
          "Still over one page after 15 trims. Review the content or agree on a longer target.";
        if (!actions || index !== candidates.length) throw Error(warning);
        warnings.push(warning);
        return result("overflow");
      }
      if (index === candidates.length) return result("trim");
      expectAction("trim");
      selected = await nextDraft();
      trims++;
      continue;
    }
    if (expand) {
      if (index === candidates.length) return result("expand");
      if (index + 2 > candidates.length)
        throw Error("Supply two independent expansion drafts with --candidate");
      expectAction("expand", 2);
      const alternatives: T[] = [];
      for (let attempt = 0; attempt < 2; attempt++) {
        const draft = await tryCandidate();
        if (draft && draft.characters > selected.characters)
          alternatives.push(draft);
      }
      if (!structured && warnings.length === 2)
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
      expectAction("repair");
      const candidate = structured ? await tryCandidate() : await nextDraft();
      repairs++;
      if (!candidate) continue;
      if (
        !structured ||
        (candidate.characters >= minimumCharacters &&
          candidate.wrapCandidates.length < selected.wrapCandidates.length)
      )
        selected = candidate;
      else
        warnings.push(
          "Repair skipped. Keep at least 2,650 characters and reduce flagged bullets.",
        );
      continue;
    }
    if (index !== candidates.length)
      throw Error(
        "Unexpected --candidate after fitting completed. Check the draft order.",
      );
    if (selected.wrapCandidates.length)
      warnings.push("Review remaining bullet wraps after two repairs.");
    if (selected.characters < minimumCharacters || selected.fillPercent < 90)
      warnings.push("Sparse resume. Report any remaining evidence gaps.");
    return result("ready");
  }
}
