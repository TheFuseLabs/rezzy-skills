# Compare résumé pipelines

Each case has two inputs and one reference draft. Use the same fictional
`profile` and `job` from [product](product.json) or [student](student.json)
for both writers. Keep `expected` and the adjacent `.resume.json` out of
the writer’s context.

## Writing comparison

1. Start a fresh skill session per case. Request a one-page résumé from the
   fixed profile and posting only. Disable memory, repository lookup and
   company research. Keep the selected JSON in private scratch space for
   this evaluation.
2. In a local backend evaluation, set `originalResumeText` to the same
   profile and `jobDescription` to the same posting. Use empty additional
   context and no company research or prior score feedback. Capture
   `resumeData` after fitting. The account-backed MCP always selects the
   saved profile, so it cannot substitute these fixtures.
3. Review each output against the source. For product, look for p95 latency,
   retry safety, customer tooling and documentation. Penalize claims about
   average latency. For student, distinguish the applicant’s landing gear
   from the team’s drone. Reject invented measurements. Allow whitespace
   when the evidence runs out.
4. Pass each selected draft to the installed helper with `--kind resume
   --source FILE.json --check` and the case's `expected` values on stdin,
   one per line. Compare missing facts, section order, bullet counts,
   skills categories, structured characters, normalized PDF characters,
   page count, fill and flagged wraps. Record both revisions and models.
   Inspect the actual PDFs before drawing conclusions about readability.

## Renderer regression

Run `pnpm build` and `pnpm test tests/resume.test.ts tests/pipeline.test.ts` to compile both
checked-in drafts with the distributed helper. To also validate both
drafts against a trusted backend checkout with its dependencies installed
and compare the full prompts, model schemas, deterministic strategy merge,
character counts, bullet boundaries and generated TeX bodies, set `REZZY_RESUME_AGENT` to the
backend's resume-agent directory. For example, from this repository in a
POSIX shell run

```sh
REZZY_RESUME_AGENT=../rezzy/apps/backend-service/src/ai/agents/resume-agent pnpm test tests/resume.test.ts tests/pipeline.test.ts
```

The regression compares identical drafts and requires no account, model
or network service after TeX resources are cached. It isolates rendering
from writing quality. Tectonic and pdfLaTeX can break lines differently.

The pipeline tests replay fictional host answers for each source and job.
The comparison uses the local backend files from revision `2ceaa69` as its
initial reference. Logging and model clients are stubbed. The tests never
contact a provider. Keep any live model evaluation separate from the
repeatable checks.
