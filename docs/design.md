# From the hosted product to local skills

The reference implementation is the original Rezzy backend under `apps/backend-service/src/ai/agents`. This port uses its prompts and decision rules as the baseline for engineering applicants. The original [product story](https://www.linkedin.com/posts/aryank1511_rezzy-was-never-the-perfect-idea-if-you-activity-7484240898000879617-9CIV) and [generation pipeline](https://www.linkedin.com/pulse/architecture-behind-rezzys-resume-tailoring-ai-agent-rezzy-dev-gihdc) explain the split between strategy and writing.

## Parity audit

| Hosted behavior | Skill implementation |
| --- | --- |
| Profile-import graph maps applicant evidence into structured fields | Coordinator merges verified facts and durable corrections into human-editable career memory |
| Résumé graph ingests inputs, then runs JD analysis, company research and profile depth in parallel | Three read-only analysts return hiring signals, public context with sources and evidence with ownership gaps. Public employer research can proceed without an explicit company URL. |
| Job, company and profile schemas feed a strategy schema | Coordinator selects career stage, section order, entries, allocations and guidance. Fewer than two jobs selects the sparse-history strategy. |
| Strategy, structured draft, chronological merge and section-order enforcement | Writer receives fixed facts separately. Coordinator checks them and writes standalone source. Experience precedes Projects whenever both appear. |
| Jake templates and the compilation service | Original 11pt article and extarticle geometry and macros, with pdfTeX-specific Unicode mapping guarded for XeTeX. Tectonic runs locally in untrusted mode. |
| Character count, page checks and bullet repair | Use 2,650 characters as an expansion hint, 112–152 as the bullet review range, and the original caps of two expansion, fifteen trim and two line-repair passes. Extracted text counts approximate the old field-based counts. The coordinator owns retries. |
| Insights stage | Explain consequential decisions and unresolved gaps. Never label an invalid build successful when retries are exhausted. |
| Cover-letter research and draft graph | Share research for combined requests, then expand on the tailored résumé. Preserve separate histories. |
| Scoring schemas and improvement feedback | Keep the six criteria per document. Return one ranked list of up to three fixes across documents, without numerical scores. |
| Tailr conversational tools propose edits and append profile information | Scoped before/after edits, user-owned source, automatic profile updates for the applicant and independent snapshots |
| Queue worker uploads final PDFs and source | Local per-opening directories, verified working pairs and recoverable snapshots |

## Intentional boundaries

One page is the default. Respect informed overrides and explicit application constraints. Reconsider standing editorial preferences for each opening. Preserve the team's design unless the user insists on a focused adjustment. Custom template imports are outside this release.

An agent controls the interview, research, delegation and writing. When named agents are unavailable, a skill can pass the bundled prompts to generic subagents or execute those roles sequentially. No model router, hosted queue, credits, analytics or account sync. A human remains the authority on ownership. Extracting a date from a PDF cannot prove the date belongs to the right role.

See the [glossary](../knowledge/glossary.md), [architecture decision](../knowledge/adr/0001-standalone-source.md) and [evaluation protocol](../evals/README.md).
