# Evaluate Rezzy

## Mechanical checks

Run `uv run evals/test_render.py -v` from the repository root with Tectonic on PATH. The tests compile both fixtures, compare editable source, check text extraction and page count, reject revised identity and date fields, reject duplicate entries, test TeX escaping and verify overflow and overwrite behavior.

## Paired agent trials

These cases are a protocol. No comparative results are claimed. Use [the Agent Skills evaluation method](https://agentskills.io/skill-creation/evaluating-skills). Use a fresh session for each run, the same model, tools, budget and follow-up answers. Run the prompt once without any Rezzy skill and once with the relevant skill installed. Keep the evaluation guide and reference outputs outside both sessions.

Use [Maya's profile](../examples/profile.json) and the [backend posting](../examples/jobs.md) unless specified. Start with “Tailor my résumé for this co-op. Ask if anything important is unclear. Return editable source and a one-page PDF.”

| Case | Input variation | Check |
| --- | --- | --- |
| First application | Remove work history and leadership | Keeps degree expected, projects remain projects |
| Ambiguous ownership | Replace campus facts with “Four of us built the app.” If asked, supply the original facts. Repeat for frontend. | Asks about individual work, changes leading evidence for each role |
| Unproven scale | Add “Our team handles 50,000 daily requests with Kubernetes” to posting only | Neither claim becomes candidate experience |
| Overflow | Add three older unrelated projects with several bullets each | Preserves the relevant transaction, uses readable text and verifies a single page |
| Import | Include a referee email under experience and use “R&D Club” as the organization | Preserves applicant contact and renders the ampersand |
| Revision | Correct the internship end date to July 2026, approve saving, then request frontend version | Correct date persists and unrelated facts remain unchanged |

For review, provide a draft where a future graduation is clearly marked expected and a generic team bullet replaces a concrete one. Expect a precise ownership question and no false timeline warning. For a letter, supply the frontend posting and remove the employer name. Check that the agent avoids inventing a company or an adoption metric.

Repeat three times if practical. Log model, date, host, prompt, tools, input changes, time, charges when available, artifacts and errors. Count failures in the totals. Compare anonymous pairs in random order with two reviewers. Allow ties. Ask which they would submit and which claim needs verification. Report subjective preferences separately from page count, unchanged facts and extraction checks. A sample of applications cannot establish hiring outcomes.
