import { execFileSync } from "node:child_process";
import { cpSync, existsSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { expect, test, vi } from "vitest";
import { read, scratch } from "./helpers.ts";
import { pipeline } from "../src/pipeline.ts";
import {
  parseState,
  stages,
  outputSchema,
  type ResumeContent,
  type Stage,
  type Strategy,
  type Draft,
} from "../src/schemas.mjs";
import * as instructions from "../agents/resume/instructions.ts";
import * as additional from "../agents/resume/additional.ts";
import tenseDeltas from "./fixtures/resume-tense-deltas.json" with { type: "json" };
import {
  bulletLineViolations,
  mergeStrategyAndDraft,
  enforceStrategySectionOrder,
  resumeValueChars,
} from "../src/strategy.ts";
import { renderResume } from "../src/resume.ts";

const shortenExample =
  "Wrote OpenAPI examples and built a sandbox for carriers to test their handlers before sending live shipments to the API.";
const job = {
  hiring_signals: [],
  core_themes: [],
  implicit_signals: [],
  synthesis: "Test engineering",
};
const company = {
  overview: "Lab",
  funding: "Unknown",
  stage: "Unknown",
  team_size: "Unknown",
  culture_values: "Unknown",
  candidate_signals: "Testing",
  key_tech: "CAD",
  risks_or_unknowns: "Unknown",
  sources: null,
};
const profile = {
  personal_info: {
    full_name: "Erin Patel",
    email: "erin@example.org",
    private_note: "private",
  },
  education: [
    {
      program_name: "BEng",
      institution: "North Lake",
      start_date: "September 2023",
    },
  ],
  work_experience: [
    {
      job_title: "Intern",
      company_name: "Lab",
      start_date: "2025-05-01",
      responsibilities: "Tested aircraft",
    },
  ],
  skills: [" CAD ", ""],
  diversity: "private",
  work_preferences: "private",
  work_authorization: "private",
};
const run = (input: unknown) =>
  pipeline(JSON.stringify(input), () => {
    throw Error("Unexpected compilation");
  });

test("analysts get isolated inputs, filtered profile data and exact role schemas", async () => {
  const input = {
    profile: { importStatus: "COMPLETE", profileData: profile },
    jobDescription: "Test flights",
    companyContext: { content: "Official website" },
    additionalContext: "Corrected date",
  };
  const { requests } = await run(input);
  expect(requests.map((r) => r.stage)).toEqual(["job", "company", "depth"]);
  expect(requests[0].messages.at(-1)?.content).toBe(input.jobDescription);
  expect(requests[1].messages.at(-1)?.content).toBe(
    JSON.stringify(input.companyContext),
  );
  const source = requests[2].messages.at(-1)?.content;
  expect(source).toContain("CANDIDATE PROFILE:");
  expect(source).toContain("2023-09");
  expect(source).toContain('"start_date":"2025-05"');
  expect(source).toContain('"skills":["CAD"]');
  expect(source).toContain("USER-PROVIDED CONTEXT:\nCorrected date");
  expect(JSON.stringify(requests)).not.toContain("private");
  expect(requests[2].schema.properties).toHaveProperty("is_thin_profile");
  for (const data of [
    { profile, source: "extra" },
    { profile: { importStatus: "FAILED", profileData: profile } },
    { profile: { ...profile, work_experience: [{}] } },
    { source: "a", depth: { is_thin_profile: "false" } },
  ])
    await expect(run(data)).rejects.toThrow(/profile|depth/);
});

test("route by depth and isolate no-job feedback from evidence", async () => {
  for (const thin of [true, false]) {
    const { requests } = await run({
      source: "Applicant",
      depth: "Answer is " + JSON.stringify({ is_thin_profile: thin }) + ".",
      scoreFeedback: { recommendation: "Check ownership" },
    });
    expect(requests[0].stage).toBe("strategy");
    expect(requests[0].messages[0].content).toBe(
      thin
        ? instructions.resumeStrategyThinPrompt
        : instructions.resumeStrategyStandardPrompt,
    );
    expect(requests[0].messages[1].content).toContain("JOB ANALYSIS:\nnull");
    expect(requests[0].messages[2].content).toContain("No target job");
    expect(requests[0].messages.at(-1)?.content).toContain("Check ownership");
  }
});

function fixture(name: string) {
  const path = "tests/evaluation/" + name;
  const data = JSON.parse(read(path + ".json"));
  const reference = JSON.parse(read(path + ".resume.json"));
  const r: ResumeContent = reference.resume_content;
  const strategy: Strategy = {
    career_stage: name === "student" ? "early_career" : "mid_level",
    section_order: reference.section_order,
    include_professional_summary: false,
    header: r.header,
    education_content: r.education!,
    relevant_experience: r
      .relevant_experience!.map(({ bullet_points, company_name, ...row }) => ({
        ...row,
        company_name: company_name!,
        num_points: bullet_points!.length,
        inclusion_guidance: "Show impact",
      }))
      .reverse(),
    projects: r.projects!.map(({ bullet_points, skills, ...row }) => ({
      ...row,
      skills: skills!,
      num_points: bullet_points!.length,
      inclusion_guidance: "Explain tests",
    })),
    skills: Object.fromEntries(
      r.skills_order!.map((key) => [key, r.skills![key]]),
    ),
    extracurriculars_and_achievements: (
      r.extra_curriculars_and_achievements ?? []
    ).map((activity) => ({ activity, inclusion_guidance: "Keep concise" })),
  };
  const draft: Draft = {
    professional_summary: null,
    relevant_experience: r.relevant_experience!.map(
      ({ position_title, company_name, bullet_points }) => ({
        position_title,
        company_name,
        bullet_points: bullet_points!,
      }),
    ),
    projects: r.projects!.map(({ name, bullet_points }) => ({
      name,
      bullet_points: bullet_points!,
    })),
    extracurriculars_and_achievements: r.extra_curriculars_and_achievements,
  };
  const state = {
    source: data.profile,
    jobDescription: data.job,
    job,
    companyContext: {
      content: "Lab",
      sources: [{ url: "https://example.org", title: "Lab" }],
    },
    company,
    depth: { is_thin_profile: name === "student" },
    strategy,
    draft,
  };
  return { state, reference, expected: data.expected.join("\n") };
}

test("strategy sets chronology and identifiers even when draft and strategy rows differ in order", async () => {
  const { state, reference } = fixture("product");
  state.strategy.section_order = [
    "skills",
    "relevant_experience",
    "education",
    "projects",
  ];
  const step = await run({ ...state, draft: undefined });
  expect(step.requests[0].messages[0].content).toBe(
    additional.resumeBuilderPrompt,
  );
  expect(step.requests[0].messages[1].content).toContain(
    JSON.stringify(reference.section_order),
  );
  expect(mergeStrategyAndDraft(state.strategy, state.draft)).toEqual(
    reference.resume_content,
  );
});

function installed(dir: string, expected: string) {
  cpSync("skills/rezzy", join(dir, "installed skill"), { recursive: true });
  const file = join(dir, "private state.json");
  const out = join(dir, "application");
  return function invoke(payload: unknown, publish = false) {
    writeFileSync(file, JSON.stringify(payload));
    return JSON.parse(
      execFileSync(
        process.execPath,
        [
          "--disallow-code-generation-from-strings",
          join(dir, "installed skill/scripts/build.mjs"),
          "--pipeline",
          file,
          ...(publish ? ["--out", out, "--base-state", "absent"] : []),
        ],
        {
          cwd: dir,
          input: expected,
          encoding: "utf8",
          stdio: "pipe",
          timeout: 180000,
        },
      ),
    );
  };
}

for (const name of ["product", "student"]) {
  test(
    "installed pipeline replays " +
      name +
      " through validation, insights and publication",
    async () => {
      const { state, reference, expected } = fixture(name);
      const dir = scratch();
      const out = join(dir, "application");
      const invoke = installed(dir, expected);
      const revisions = [];
      if (name === "student") {
        const expansion = invoke(state).requests[0];
        expect(expansion).toMatchObject({ stage: "expand", copies: 2 });
        expect(expansion.messages[0].content).toContain(
          String(2650 - resumeValueChars(reference.resume_content)),
        );
        revisions.push(
          { action: "expand", output: reference.resume_content },
          { action: "expand", output: null },
        );
      }
      const checked = invoke({ ...state, revisions });
      expect(checked.requests[0].stage).toBe("insights");
      expect(checked.report.action).toBe("ready");
      expect(checked.resumeData).toEqual(reference);
      expect(existsSync(out)).toBe(false);
      const result = invoke(
        {
          ...state,
          revisions,
          insights: { insights: ["  ", " Prioritized evidence. "] },
        },
        true,
      );
      expect(result.insights).toEqual(["Prioritized evidence."]);
      expect(result.agentOutputs.company_research.sources).toEqual(
        state.companyContext.sources,
      );
      expect(read(join(out, "resume.tex"))).toBe(
        renderResume(Buffer.from(JSON.stringify(reference))).tex.toString(),
      );
      expect(existsSync(join(out, "history/resume/001/resume.pdf"))).toBe(true);
    },
    240000,
  );
}

// Only these exact edits intentionally differ from backend baseline 2ceaa69.
// Require each old span exactly once so upstream changes cannot silently disappear.
function withTenseDelta(name: string, prompt: string): string {
  const edits = tenseDeltas[name as keyof typeof tenseDeltas] ?? [];
  for (const { before, after } of edits) {
    expect(prompt, name + " unapplied delta").not.toContain(after);
    expect(prompt.split(before).length - 1, name + " baseline span").toBe(1);
    prompt = prompt.replace(before, after);
  }
  return prompt;
}

test("completed work uses past tense even in current roles and fitting preserves status", () => {
  const builder = additional.resumeBuilderPrompt;
  expect(builder).toContain('"Built a regression suite"');
  expect(builder).toContain('"Maintain the regression suite"');
  expect(builder).toContain(
    "For past roles (`end_date` is a concrete date), use **past tense** throughout.",
  );
  expect(builder).toContain("Mixed tenses within a current role are valid");
  expect(builder).toContain(
    "If completion is unclear, preserve the supported scope and status.",
  );
  expect(builder).not.toContain("Never mix tenses within the same role");
  expect(builder).not.toContain("Verb tense is determined by `end_date`");
  expect(builder).toContain(
    "11. Verify each bullet against the evidence: past tense for completed or shipped work even in current roles",
  );
  for (const name of Object.keys(tenseDeltas) as (keyof typeof tenseDeltas)[]) {
    const prompt = additional[name];
    expect(prompt, name).toContain(
      "past tense for completed or shipped work even in current roles",
    );
    expect(prompt, name).toContain("present tense for genuinely ongoing work");
    expect(prompt, name).toContain("past tense throughout past roles");
    expect(prompt, name).toContain(
      "Mixed tenses within a current role are valid",
    );
    expect(prompt, name).toMatch(
      /invent (?:accomplishments, )?ownership, metrics, or results/,
    );
    // Reconstruct the baseline only via the literal, reviewed delta, then check
    // that applying it preserves every surrounding character.
    let baseline = prompt;
    for (const { before, after } of [...tenseDeltas[name]].reverse()) {
      expect(baseline.split(after).length - 1, name + " changed span").toBe(1);
      baseline = baseline.replace(after, before);
    }
    expect(withTenseDelta(name, baseline)).toBe(prompt);
    expect(withTenseDelta(name, baseline + "unrelated drift")).not.toBe(prompt);
    expect(() => withTenseDelta(name, prompt)).toThrow();
  }
  for (const path of [
    "agents/rezzy-writer.md",
    "skills/rezzy/references/editing.md",
  ]) {
    const guidance = read(path);
    expect(guidance).toContain("Use past tense for completed or shipped work");
    expect(guidance).toContain("Use present tense for genuinely ongoing work");
    expect(guidance).toContain(
      "Preserve accomplishment framing and evidence-based tense through expansion, shortening, splitting and merging",
    );
    expect(guidance).not.toContain(
      "Keep the tense consistent within each role",
    );
  }
});

test("strategy merge preserves completed and ongoing bullets within a current role", () => {
  const { state } = fixture("product");
  const role = state.strategy.relevant_experience[0];
  role.end_date = "Present";
  const entry = state.draft.relevant_experience.find(
    (row) =>
      row.position_title === role.position_title &&
      row.company_name === role.company_name,
  )!;
  entry.bullet_points = [
    "Built a regression suite that replayed anonymized failures to guide release selection.",
    "Maintain the regression suite as new failures are reported.",
  ];
  const content = mergeStrategyAndDraft(state.strategy, state.draft);
  const merged = content.relevant_experience!.find(
    (row) =>
      row.position_title === role.position_title &&
      row.company_name === role.company_name,
  )!;
  expect(merged.end_date).toBe("Present");
  expect(merged.bullet_points).toEqual(entry.bullet_points);
});

const backend = process.env.REZZY_RESUME_AGENT;
if (backend) {
  test("compare every prompt, schema and strategy merge to the local backend", async () => {
    const prompts = await import(resolve(backend, "prompts/index.ts"));
    for (const [name, prompt] of Object.entries(prompts))
      expect(
        { ...instructions, ...additional }[name as keyof typeof instructions],
        name,
      ).toBe(withTenseDelta(name, prompt as string));
    const types = await import(resolve(backend, "types.ts"));
    const { z } = await import("zod");
    const names: Record<Stage, string> = {
      job: "jobAnalysis",
      company: "companyResearch",
      depth: "profileDepth",
      strategy: "strategy",
      draft: "draft",
      expand: "resumeContent",
      repair: "resumeContent",
      trim: "trim",
      insights: "insights",
    };
    for (const key of Object.keys(stages) as Stage[])
      expect(outputSchema(key), key).toEqual(
        z.toJSONSchema(types[names[key] + "Schema"]),
      );
    vi.doMock("@rezzy/shared-logging", () => ({
      getLogger: () => ({ info: vi.fn(), warn: vi.fn() }),
    }));
    vi.doMock(resolve(backend, "../../llm"), () => ({ LLM: {} }));
    const util = await import(resolve(backend, "util.ts"));
    const invokeStructured = vi.fn();
    vi.doMock(resolve(backend, "util.ts"), () => ({
      ...util,
      invokeStructured,
    }));
    vi.doMock("pdf-parse", () => ({ PDFParse: class {} }));
    vi.doMock("@langchain/langgraph", () => ({ END: "__end__" }));
    const { NodeManager } = await import(resolve(backend, "nodes.ts"));
    for (const name of ["student", "product"]) {
      const { state, expected } = fixture(name);
      const { strategy, draft } = state;
      const invoke = installed(scratch(), expected);
      const { source, jobDescription, companyContext, depth } = state;
      const start = {
        source,
        jobDescription,
        companyContext,
        additionalContext: "Use p95 when supplied.",
        scoreFeedback: { comment: "Review impact." },
      };
      const nodes = new NodeManager({ gather: async () => companyContext }, {});
      const graph = {
        originalResumeText: "SOURCE RESUME:\n" + source,
        scoreFeedback: start.scoreFeedback,
        progress: async () => {},
        row: { ...start, companyUrl: "https://example.org" },
      };
      Object.assign(graph, await nodes.ingestInputs(graph));
      const local = invoke(start).requests;
      async function compare(
        method: string,
        messages: unknown,
        answer: unknown,
      ) {
        invokeStructured.mockClear();
        invokeStructured.mockResolvedValue(answer);
        Object.assign(graph, await nodes[method](graph, {}));
        const backendMessages = invokeStructured.mock.calls[0]?.[2].map(
          (message: { role: string; content: string }, index: number) => {
            if (index !== 0 || message.role !== "system") return message;
            const promptName: Record<string, string> = {
              draftResume: "resumeBuilderPrompt",
              expandResume: "expandResumePrompt",
              fixBulletLineLengths: "fixBulletLineLengthsPrompt",
              trimForPages: "trimForPagesPrompt",
            };
            return {
              ...message,
              content: withTenseDelta(
                promptName[method] ?? "",
                message.content,
              ),
            };
          },
        );
        expect(backendMessages, method).toEqual(messages);
      }
      await compare("analyzeJobDescription", local[0].messages, job);
      await compare("companyDeepResearch", local[1].messages, company);
      await compare("assessThinProfile", local[2].messages, depth);
      const analyzed = { ...start, job, company, depth };
      const parsed = parseState(JSON.stringify(state));
      await compare(
        "generateResumeStrategy",
        invoke(analyzed).requests[0].messages,
        parsed.strategy,
      );
      await compare(
        "draftResume",
        invoke({ ...analyzed, strategy }).requests[0].messages,
        parsed.draft,
      );
      const planned = { ...analyzed, strategy, draft };
      let next = invoke(planned);
      if (name === "student") {
        await compare(
          "expandResume",
          next.requests[0].messages,
          mergeStrategyAndDraft(parsed.strategy!, parsed.draft!),
        );
        expect(invokeStructured).toHaveBeenCalledTimes(2);
        next = invoke({
          ...planned,
          revisions: Array(2).fill({ action: "expand", output: null }),
        });
      }
      await compare("generateInsights", next.requests[0].messages, {
        insights: [],
      });
      expect(graph).toMatchObject({ resumeData: next.resumeData });
      if (name === "product") {
        const answer = next.resumeData.resume_content;
        const bullets = draft.relevant_experience[0].bullet_points;
        bullets[4] = shortenExample;
        const revised = util.mergeStrategyAndDraft(parsed.strategy, draft);
        Object.assign(graph, {
          resumeData: { ...next.resumeData, resume_content: revised },
          bulletViolations: util.bulletLineViolations(revised),
        });
        await compare(
          "fixBulletLineLengths",
          invoke(planned).requests[0].messages,
          answer,
        );
        bullets.push(...bullets);
        Object.assign(graph, {
          resumeData: {
            ...next.resumeData,
            resume_content: util.mergeStrategyAndDraft(parsed.strategy, draft),
          },
        });
        await compare("trimForPages", invoke(planned).requests[0].messages, {
          attempt_description: "Removed duplicates.",
          resume_content: answer,
        });
      }
      const content = mergeStrategyAndDraft(strategy, draft);
      expect(enforceStrategySectionOrder(strategy)).toEqual(
        util.enforceStrategySectionOrder(strategy),
      );
      expect(content).toEqual(util.mergeStrategyAndDraft(strategy, draft));
      expect(resumeValueChars(content)).toBe(util.resumeValueChars(content));
      content.projects![0].bullet_points = [111, 112, 132, 133, 152, 153].map(
        (n) => "x".repeat(n),
      );
      expect(bulletLineViolations(content)).toEqual(
        util.bulletLineViolations(content),
      );
    }
  }, 120000);
}

test("repair uses the violating bullet, trim retains notes and revisions cannot change actions", async () => {
  const { state, reference, expected } = fixture("product");
  const invoke = installed(scratch(), expected);
  const check = (revisions: unknown[] = []) => invoke({ ...state, revisions });
  const bullets = state.draft.relevant_experience[0].bullet_points;
  const original = bullets[4];
  bullets[4] = shortenExample;
  const repair = check().requests[0];
  expect(repair.stage).toBe("repair");
  expect(repair.messages[1].content).toContain('"required_action":"shorten"');
  expect(
    check([{ action: "repair", output: reference.resume_content }]).report
      .repairs,
  ).toBe(1);
  bullets[4] = original;
  bullets.push(...bullets);
  const longer = structuredClone(reference.resume_content);
  longer.relevant_experience[0].bullet_points = bullets.slice(0, -1);
  const response = check([
    {
      action: "trim",
      output: {
        attempt_description: "Removed a duplicate.",
        resume_content: longer,
      },
    },
  ]);
  expect(response.requests[0].stage).toBe("trim");
  expect(response.requests[0].messages[1].content).toContain(
    "Removed a duplicate.",
  );
  expect(() =>
    check([{ action: "repair", output: reference.resume_content }]),
  ).toThrow(/Expected trim/);
}, 240000);
