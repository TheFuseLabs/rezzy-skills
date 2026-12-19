# What we kept when we turned Rezzy into a skill

A student says they worked on a team calendar. One sentence later you learn they wrote the database transaction that handles a cancelled seat. Another question reveals they also built keyboard navigation. The useful decision is which fact a reviewer should see first.

The [original product](https://www.linkedin.com/posts/aryank1511_rezzy-was-never-the-perfect-idea-if-you-activity-7484240898000879617-9CIV) focused on co-ops and early engineering careers. Its [generation pipeline](https://www.linkedin.com/pulse/architecture-behind-rezzys-resume-tailoring-ai-agent-rezzy-dev-gihdc) separated strategy from writing. [Tailr](https://www.linkedin.com/posts/aryank1511_we-built-cursor-for-resumes-even-though-activity-7458180106532933632-hES5) let the applicant review individual changes. Those decisions carry into the skill.

| Hosted product | Independent release |
| --- | --- |
| Import and saved profile | User-provided facts in local files. No account sync |
| Job analysis and profile depth | Agent selects evidence, with guidance for sparse profiles |
| Generating and refining bullets | Grounded draft and targeted questions about ownership |
| PDF compilation service | Original standalone LaTeX template and local Tectonic compilation |
| Page repair loop | Script rejects failed layouts, agent revises and retries |
| Conversational edit proposals | Before and after text or the host's own diff |
| Numeric scoring | Independent qualitative review with specific fixes |
| Cover letter generation | Editable text using the same approved evidence |

We left out the hosted queue, model routing, credits and analytics. The agent handles dialogue and wording. The renderer controls the fixed fields and checks the compiled document. It cannot prove someone personally led a project. That's a question for the applicant.

One example of a deliberate change is line wrapping. Character counts were a shortcut for a specific template. This release catches overfull boxes in TeX, but a short dangling line may still need visual review. A PDF that fits can still be a weak application.

[Compare both examples](../examples/jobs.md) or [try the evaluation cases](../evals/README.md).
