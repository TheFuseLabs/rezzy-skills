import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { compiler } from "./compiler.ts";
import { build } from "./document.ts";
import { minimumCharacters } from "./fit.ts";
import type { Stage, ResumeContent } from "./schemas.mjs";
import {
  bulletLineViolations,
  enforceStrategySectionOrder,
  mergeStrategyAndDraft,
  removeControlCharacters,
  resolveResumeSectionOrder,
  resumeImprovementMessages,
  resumeSourceText,
  resumeValueChars,
  type Message,
} from "./strategy.ts";
import {
  jobAnalysisPrompt,
  jobAnalysisKeys,
  thinExperiencePrompt,
  resumeStrategyStandardPrompt,
  resumeStrategyThinPrompt,
} from "../agents/resume/instructions.ts";
import {
  companyResearchPrompt,
  resumeBuilderPrompt,
  expandResumePrompt,
  fixBulletLineLengthsPrompt,
  trimForPagesPrompt,
  resumeInsightsPrompt,
} from "../agents/resume/additional.ts";

const system = (content: string): Message => ({ role: "system", content });
const user = (content: string): Message => ({ role: "user", content });
const json = JSON.stringify;

// Replay the host's answers. Never take a file path, tool call or system message from a model.
export async function pipeline(
  raw: string,
  expected: () => string[],
  onlyCached = false,
  out?: string,
  baseState?: string,
) {
  const { parseState, outputSchema } = await import("./schemas.mjs");
  const state = parseState(raw);
  const source = removeControlCharacters(
    resumeSourceText(
      state.profile
        ? "CANDIDATE PROFILE:\n" + json(state.profile)
        : "SOURCE RESUME:\n" + state.source,
      state.additionalContext,
    ),
  );
  const job = state.jobDescription ?? "";
  const research = state.companyContext;
  const feedback = resumeImprovementMessages(state.scoreFeedback, job);
  function request(stage: Stage, messages: Message[], copies = 1) {
    if (out) throw Error("Finish the " + stage + " stage before publishing");
    return { stage, messages, copies, schema: outputSchema(stage) };
  }
  const requests = [];
  if (job.trim() && !state.job)
    requests.push(
      request("job", [
        system(jobAnalysisPrompt),
        system(jobAnalysisKeys),
        user(job),
      ]),
    );
  if (research?.content && !state.company)
    requests.push(
      request("company", [system(companyResearchPrompt), user(json(research))]),
    );
  if (!state.depth)
    requests.push(
      request("depth", [
        system(thinExperiencePrompt),
        user("Here is the candidate's resume:\n" + source),
      ]),
    );
  if (requests.length) return { requests };
  const analysis = job.trim() ? state.job : null;
  const company = research?.content ? state.company : null;
  const context =
    source +
    "\nJOB DESCRIPTION:\n" +
    job +
    "\nJOB ANALYSIS:\n" +
    json(analysis);
  if (!state.strategy)
    return {
      requests: [
        request("strategy", [
          system(
            state.depth?.is_thin_profile
              ? resumeStrategyThinPrompt
              : resumeStrategyStandardPrompt,
          ),
          user(context + "\nCOMPANY RESEARCH:\n" + json(company)),
          ...feedback,
        ]),
      ],
    };
  const strategy = {
    ...state.strategy,
    section_order: enforceStrategySectionOrder(state.strategy),
  };
  if (!state.draft)
    return {
      requests: [
        request("draft", [
          system(resumeBuilderPrompt),
          user(context + "\nRESUME STRATEGY:\n" + json(strategy)),
          ...feedback,
        ]),
      ],
    };
  const initial = mergeStrategyAndDraft(strategy, state.draft);
  if (
    [...(initial.relevant_experience ?? []), ...(initial.projects ?? [])].some(
      (row) => !row.bullet_points?.length,
    )
  )
    throw Error(
      "Match each planned job and project in draft by exact identity and supply its bullets.",
    );
  const section_order = resolveResumeSectionOrder(
    initial,
    strategy.section_order,
  );
  const notes: string[] = [];
  function revision(action: string, current: ResumeContent) {
    const content = "CURRENT RESUME:\n" + json(current);
    const original = "\nORIGINAL RESUME:\n" + source;
    const signals = "JOB ANALYSIS:\n" + json(analysis);
    if (action === "expand") {
      const gain = minimumCharacters - resumeValueChars(current);
      return request(
        "expand",
        [
          system(
            expandResumePrompt.replaceAll(
              "{TARGET_ADDITION_CHARS}",
              String(gain),
            ),
          ),
          user(
            content +
              "\nTARGET ADDITION CHARACTERS:\n" +
              gain +
              "\n" +
              signals +
              "\nRESUME STRATEGY:\n" +
              json(strategy) +
              original,
          ),
          ...feedback,
        ],
        2,
      );
    }
    if (action === "trim")
      return request("trim", [
        system(trimForPagesPrompt),
        user(
          signals +
            "\n" +
            content +
            "\nPREVIOUS ATTEMPTS:\n" +
            json(notes) +
            original,
        ),
      ]);
    return request("repair", [
      system(
        fixBulletLineLengthsPrompt
          .replaceAll("{BULLET_DEAD_ZONE_START}", "111")
          .replaceAll("{BULLET_DEAD_ZONE_END}", "153"),
      ),
      user(
        content +
          "\nVIOLATING BULLETS:\n" +
          json(bulletLineViolations(current)) +
          "\n" +
          signals +
          original,
      ),
    ]);
  }
  if (!state.revisions.length && resumeValueChars(initial) < minimumCharacters)
    return { requests: [revision("expand", initial)] };
  const drafts = [
    initial,
    ...state.revisions.map((r) => {
      if (r.action !== "trim") return r.output;
      if (!r.output.attempt_description.trim())
        throw Error("Describe each trim in attempt_description");
      notes.push(r.output.attempt_description.trim());
      return r.output.resume_content;
    }),
  ];
  if (out && !state.insights)
    throw Error("Run the insights stage before publishing");
  const dir = mkdtempSync(join(tmpdir(), "rezzy-pipeline-"));
  try {
    const paths = drafts.map((resume_content, i) => {
      const file = join(dir, i + ".json");
      writeFileSync(file, json({ resume_content, section_order }), {
        mode: 0o600,
      });
      return file;
    });
    const { selected, ...report } = await build(
      await compiler(false),
      paths[0],
      "resume",
      1,
      expected(),
      out,
      baseState,
      onlyCached,
      {
        candidates: paths.slice(1),
        actions: state.revisions.map((r) => r.action),
      },
    );
    const current = drafts[paths.indexOf(selected)];
    if (!current) throw Error("Missing selected resume");
    if (report.action !== "ready" && report.action !== "overflow")
      return { report, requests: [revision(report.action, current)] };
    const resumeData = { resume_content: current, section_order };
    if (!state.insights)
      return {
        report,
        resumeData,
        requests: [
          request("insights", [
            system(resumeInsightsPrompt),
            ...feedback,
            user(
              "ORIGINAL RESUME:\n" +
                source +
                "\nFINAL RESUME JSON:\n" +
                json(current) +
                "\nJOB ANALYSIS:\n" +
                json(analysis) +
                "\nCOMPANY RESEARCH:\n" +
                json(company),
            ),
          ]),
        ],
      };
    return {
      report,
      resumeData,
      agentOutputs: {
        jd_analysis: analysis,
        company_research: company
          ? { ...company, sources: research?.sources ?? [] }
          : null,
      },
      insights: state.insights.insights.map((s) => s.trim()).filter(Boolean),
      requests: [],
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
