import { z } from "zod";

const text = z.string().nullable();

export const resumeContentSchema = z.object({
  header: z.object({
    name: z.string(),
    location: text,
    phone: text,
    email: text,
    links: z
      .array(z.object({ display_name: z.string(), url: z.string() }))
      .nullable(),
  }),
  professional_summary: text,
  education: z
    .array(
      z.object({
        program_name: z.string(),
        institution: z.string(),
        location: text,
        start_date: text,
        end_date: text,
        gpa: text,
        relevant_coursework: z.array(z.string()).nullable(),
      }),
    )
    .nullable(),
  relevant_experience: z
    .array(
      z.object({
        position_title: z.string(),
        company_name: text,
        start_date: text,
        end_date: text,
        bullet_points: z.array(z.string()).nullable(),
      }),
    )
    .nullable(),
  projects: z
    .array(
      z.object({
        name: z.string(),
        link: text,
        skills: z.array(z.string()).nullable(),
        bullet_points: z.array(z.string()).nullable(),
      }),
    )
    .nullable(),
  skills: z.record(z.string(), z.array(z.string())).nullable(),
  skills_order: z.array(z.string()).nullable(),
  extra_curriculars_and_achievements: z.array(z.string()).nullable(),
});

export const jobAnalysisSchema = z.object({
  hiring_signals: z.array(
    z.object({
      criticality: z.enum(["critical", "high", "medium", "low"]),
      title: z.string(),
      explanation: z.string(),
      proof: z.string(),
      keywords: z.array(z.string()),
    }),
  ),
  core_themes: z.array(
    z.object({ title: z.string(), explanation: z.string() }),
  ),
  implicit_signals: z.array(
    z.object({ title: z.string(), explanation: z.string() }),
  ),
  synthesis: z.string(),
});

export const companyResearchSchema = z.object({
  overview: z.string(),
  funding: z.string(),
  stage: z.string(),
  team_size: z.string(),
  culture_values: z.string(),
  candidate_signals: z.string(),
  key_tech: z.string(),
  risks_or_unknowns: z.string(),
  sources: z.array(z.object({ url: z.string(), title: z.string() })).nullable(),
});

export const profileDepthSchema = z.object({ is_thin_profile: z.boolean() });

export const strategySchema = z.object({
  section_order: z.array(
    z.enum([
      "professional_summary",
      "education",
      "relevant_experience",
      "projects",
      "skills",
      "extracurriculars_and_achievements",
    ]),
  ),
  career_stage: z.enum(["early_career", "mid_level", "senior"]),
  include_professional_summary: z.boolean(),
  header: resumeContentSchema.shape.header,
  education_content: z.array(
    z.object({
      program_name: z.string(),
      institution: z.string(),
      location: text,
      start_date: text,
      end_date: text,
      gpa: text,
      relevant_coursework: z.array(z.string()).nullable(),
    }),
  ),
  relevant_experience: z.array(
    z.object({
      position_title: z.string(),
      company_name: z.string(),
      start_date: text,
      end_date: text,
      num_points: z.number().int(),
      inclusion_guidance: z.string(),
    }),
  ),
  projects: z.array(
    z.object({
      name: z.string(),
      skills: z.array(z.string()),
      link: text,
      num_points: z.number().int(),
      inclusion_guidance: z.string(),
    }),
  ),
  skills: z.record(z.string(), z.array(z.string())),
  extracurriculars_and_achievements: z.array(
    z.object({
      activity: z.string(),
      inclusion_guidance: z.string(),
    }),
  ),
});

export const draftSchema = z.object({
  professional_summary: text,
  relevant_experience: z.array(
    z.object({
      position_title: z.string(),
      company_name: text,
      bullet_points: z.array(z.string()),
    }),
  ),
  projects: z
    .array(z.object({ name: z.string(), bullet_points: z.array(z.string()) }))
    .nullable(),
  extracurriculars_and_achievements: z.array(z.string()).nullable(),
});

export const trimSchema = z.object({
  resume_content: resumeContentSchema,
  attempt_description: z.string(),
});

export const insightsSchema = z.object({ insights: z.array(z.string()) });

export type ResumeContent = z.infer<typeof resumeContentSchema>;
export type JobAnalysis = z.infer<typeof jobAnalysisSchema>;
export type CompanyResearch = z.infer<typeof companyResearchSchema>;
export type ProfileDepth = z.infer<typeof profileDepthSchema>;
export type Strategy = z.infer<typeof strategySchema>;
export type Draft = z.infer<typeof draftSchema>;
export type TrimOutput = z.infer<typeof trimSchema>;
export type Insights = z.infer<typeof insightsSchema>;

export type BulletViolation = {
  section: string;
  entry_index: number;
  entry_name: unknown;
  bullet_index: number;
  bullet_text: string;
  char_count: number;
  required_action: "shorten" | "lengthen";
};

function normalizedYearMonth(value: string): string {
  const iso = /^(\d{4})-(\d{1,2})(?:-\d{2})?$/.exec(value.trim());
  const written = /^([A-Za-z]+)\s+(\d{4})$/.exec(value.trim());
  const monthNames = [
    "january",
    "february",
    "march",
    "april",
    "may",
    "june",
    "july",
    "august",
    "september",
    "october",
    "november",
    "december",
  ];
  const year = Number(iso?.[1] ?? written?.[2]);
  const month = iso
    ? Number(iso[2])
    : written
      ? monthNames.findIndex(
          (name) =>
            name === written[1].toLowerCase() ||
            name.slice(0, 3) === written[1].toLowerCase(),
        ) + 1
      : 0;
  return Number.isInteger(year) &&
    year >= 1900 &&
    year <= 2100 &&
    month >= 1 &&
    month <= 12
    ? `${year}-${String(month).padStart(2, "0")}`
    : value;
}

// Match the profile DTO allowlist before sending any fields to a model.
const required = z.string().refine((value) => !!value.trim());
const date = required
  .transform(normalizedYearMonth)
  .pipe(z.string().regex(/^(?:(?:19|20)\d{2}|2100)-(?:0[1-9]|1[0-2])$/));
const employment = {
  location: text.optional(),
  start_date: date,
  end_date: date.nullish(),
  responsibilities: required,
};
const profile = z.object({
  personal_info: z.object({
    full_name: required,
    email: required,
    phone: text.optional(),
    location: text.optional(),
    links: z.array(z.object({ name: required, url: required })).nullish(),
  }),
  professional_summary: text.optional(),
  education: z
    .array(
      z.object({
        program_name: required,
        institution: required,
        start_date: date,
        location: text.optional(),
        end_date: date.nullish(),
        gpa: text.optional(),
        relevant_coursework: z.array(z.string()).nullish(),
        degree: text.optional(),
      }),
    )
    .nullish(),
  work_experience: z
    .array(
      z.object({ job_title: required, company_name: required, ...employment }),
    )
    .nullish(),
  volunteer_experience: z
    .array(
      z.object({ role: required, organization_name: required, ...employment }),
    )
    .nullish(),
  projects: z
    .array(
      z.object({
        title: required,
        description: required,
        date: date.nullish(),
        tech_stack: z.array(z.string()).nullish(),
        url: text.optional().transform((v) => (v?.trim() === "" ? null : v)),
      }),
    )
    .nullish(),
  achievements_and_extra_curriculars: z
    .array(z.object({ description: required, date: date.nullish() }))
    .min(1)
    .nullish(),
  skills: z
    .array(z.string().trim())
    .transform((values) => values.filter(Boolean))
    .pipe(z.array(z.string()).min(1))
    .nullish(),
  additional_knowledge: text.optional(),
});
const candidate = z.union([
  z
    .object({ importStatus: z.literal("COMPLETE"), profileData: profile })
    .transform((row) => row.profileData),
  profile,
]);
export const stages = {
  job: jobAnalysisSchema,
  company: companyResearchSchema,
  depth: profileDepthSchema,
  strategy: strategySchema,
  draft: draftSchema,
  expand: resumeContentSchema,
  repair: resumeContentSchema,
  trim: trimSchema,
  insights: insightsSchema,
};
export type Stage = keyof typeof stages;
export function outputSchema(key: Stage) {
  return z.toJSONSchema(stages[key]);
}
// Last attempt may be wrapped in Markdown or short explanatory prose.
function rawResponse(value: unknown): unknown {
  if (typeof value !== "string") return value;
  const raw = value.trim();
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)\s*```/i)?.[1];
  const text = fenced ?? raw;
  try {
    return JSON.parse(text);
  } catch {
    // Providers occasionally wrap valid JSON in a short explanation.
  }
  for (let start = 0; start < text.length; start++) {
    if (text[start] !== "{" && text[start] !== "[") continue;
    let depth = 0;
    let quoted = false;
    let escaped = false;
    for (let end = start; end < text.length; end++) {
      const char = text[end];
      if (quoted) {
        if (escaped) escaped = false;
        else if (char === "\\") escaped = true;
        else if (char === '"') quoted = false;
        continue;
      }
      if (char === '"') quoted = true;
      else if (char === "{" || char === "[") depth++;
      else if (char === "}" || char === "]") depth--;
      if (depth !== 0) continue;
      try {
        return JSON.parse(text.slice(start, end + 1));
      } catch {
        break;
      }
    }
  }
  return value;
}

const input = z.strictObject({
  profile: candidate.optional(),
  source: required.optional(),
  additionalContext: text.optional(),
  jobDescription: text.optional(),
  companyContext: z
    .object({
      content: z.string(),
      sources: z
        .array(z.object({ url: z.string(), title: z.string() }))
        .optional(),
    })
    .nullish(),
  scoreFeedback: z.unknown().optional(),
  job: z.preprocess(rawResponse, jobAnalysisSchema).optional(),
  company: z.preprocess(rawResponse, companyResearchSchema).optional(),
  depth: z.preprocess(rawResponse, profileDepthSchema).optional(),
  strategy: z.preprocess(rawResponse, strategySchema).optional(),
  draft: z.preprocess(rawResponse, draftSchema).optional(),
  revisions: z
    .array(
      z.discriminatedUnion("action", [
        z.object({
          action: z.literal("trim"),
          output: z.preprocess(rawResponse, trimSchema),
        }),
        z.object({
          action: z.enum(["expand", "repair"]),
          output: z.preprocess(rawResponse, resumeContentSchema.nullable()),
        }),
      ]),
    )
    .max(19)
    .default([]),
  insights: z.preprocess(rawResponse, insightsSchema).optional(),
});
export function parseState(raw: string) {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw Error("Invalid pipeline JSON. Supply one object.");
  }
  const result = input.safeParse(data);
  if (!result.success)
    throw Error(
      "Invalid pipeline field(s): " +
        result.error.issues
          .slice(0, 5)
          .map((issue) => issue.path.join(".") + " (" + issue.code + ")")
          .join(", "),
    );
  const state = result.data;
  if (!!state.source === !!state.profile)
    throw Error("Supply exactly one source or completed profile");
  return state;
}
