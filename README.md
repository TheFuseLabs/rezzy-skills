# Rezzy

Build an engineering résumé you can explain in an interview. Bring a job posting and the work you actually did. Rezzy helps your agent choose what deserves a line, show you what changed and produce a checked one-page PDF.

[![One engineer, two jobs. Preview of the role switcher.](docs/demo.png)](index.html)

**See the difference** · [Backend PDF](examples/backend/resume.pdf) · [Frontend PDF](examples/frontend/resume.pdf) · [Original facts](examples/profile.json) · [Job descriptions](examples/jobs.md)

Open [index.html](index.html) locally after cloning to switch between roles. Both drafts are authored examples for the same fictional applicant. The renderer generated the PDFs. No uploads or server needed for the demo.

## Install

Use a shell with Node.js and access to this repository. While the repository is private, authenticate with GitHub first.

```sh
npx skills add TheFuseLabs/rezzy-skills --skill rezzy
```

Choose your agent and install location. Start a fresh session in a private folder with your résumé and the posting. Try this request.

> Use Rezzy to tailor my résumé for this backend internship. Ask me about anything you need to verify. Show me which project you would lead with, then give me the one-page PDF and editable source.

| Skill | When to use it |
| --- | --- |
| [rezzy](skills/rezzy/SKILL.md) | Tailoring, targeted edits, an editable draft and a one-page LaTeX PDF |
| [rezzy-review](skills/rezzy-review/SKILL.md) | An independent critique with up to three prioritized fixes |
| [rezzy-cover-letter](skills/rezzy-cover-letter/SKILL.md) | A role-specific letter in editable text |

Replace the skill name in the command to install either companion, or omit the flag to choose from all three. Each folder is self-contained and can also be copied into a compatible agent's skills directory.

## Get a PDF

Text drafting works without a renderer. For PDF output your agent needs permission to run local commands, [uv](https://docs.astral.sh/uv/getting-started/installation/) and [Tectonic](https://tectonic-typesetting.github.io/). On macOS with Homebrew, run `brew install uv tectonic` if both are missing. Initial use downloads Python dependencies, TeX packages and fonts.

From a clone, try a sample without calling a model.

```sh
uv run skills/rezzy/scripts/render.py examples/profile.json examples/backend.json private/first-run
```

Open `private/first-run/resume.pdf`. Edit a copy of the draft and choose a fresh output directory to preserve the original. [See the file format](skills/rezzy/references/rendering.md).

The renderer takes name, contact, entry headings and dates from the profile, escapes plain text and compiles locally. It rejects multiple pages, reported overflow, missing glyph warnings and unreadable contact text. A human still needs to check factual accuracy and appearance. This template targets English-language, US Letter résumés. It does not predict ATS rankings.

## What stays yours

No Rezzy account, credits or hosted API are required. Your chosen agent may send material to its provider and incur charges. Keep personal files outside public repositories. Review every draft before sending it. The skills never need your production credentials.

## Why we built it

We started Rezzy in 2025 for engineering students trying to explain their work. [More than 2,500 people signed up for the hosted product](https://www.linkedin.com/posts/aryank1511_i-built-an-ai-powered-app-and-scaled-it-to-activity-7507802563648471040-pcrg). This repository adapts its editing approach to agents and includes a new standalone renderer. The hosted app, accounts, billing and user data are separate.

[How the workflow changed](docs/design.md) · [Evaluation cases](evals/README.md) · [Contributing](CONTRIBUTING.md) · [MIT license](LICENSE)
