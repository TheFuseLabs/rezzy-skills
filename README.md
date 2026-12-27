[![Install Rezzy Skills — Hiring insights from 50+ recruiters, now in your AI agent. Works with Claude Code, Codex, Gemini CLI, OpenCode, Antigravity and more.](docs/marketing/launch/readme.png)](#getting-started)

<p align="center">
  <a href="#getting-started">GET STARTED</a> ·
  <a href="#our-story">OUR STORY</a> ·
  <a href="#before-and-after">BEFORE AND AFTER</a> ·
  <a href="#features">FEATURES</a>
</p>

**Rezzy is a free, open-source AI skill that helps engineers create ATS-friendly LaTeX résumés and cover letters tailored to the jobs they’re applying for.**

<!-- Product demo goes here. Show the job posting, the prompt and the finished PDFs. -->

## Getting started

**Check the source before installing.** Rezzy’s official repository is [TheFuseLabs/rezzy-skills](https://github.com/TheFuseLabs/rezzy-skills). Anyone can reuse the skill name. Check the owner and repository in the install command and review [what Rezzy reads, saves and downloads](SECURITY.md).

### Ask your agent to install Rezzy

Copy this prompt into your coding agent.

```text
Install Rezzy globally for this agent so I can use it across projects.
Run npx skills add TheFuseLabs/rezzy-skills --global and select only this agent.
If Node.js is missing, ask me before installing it.
Verify that the skill is installed and tell me if I need to start a new session.
```

### Install from your terminal

With [Node.js](https://nodejs.org/en/download) installed, run **one** of these commands and choose your agent.

```sh
# Global (recommended) — use Rezzy across all your projects
npx skills add TheFuseLabs/rezzy-skills --global
```

```sh
# Project only — run this from the folder where you want to use Rezzy
npx skills add TheFuseLabs/rezzy-skills --project
```

<details>
<summary>Install a specific commit</summary>

Choose a [release](https://github.com/TheFuseLabs/rezzy-skills/releases), open its commit and review the skill and scripts. Replace FULL_COMMIT_SHA below with the full 40-character commit ID.

```sh
npx skills@1.10.1 add TheFuseLabs/rezzy-skills@FULL_COMMIT_SHA --skill rezzy --global
```

This pins both the installer version and Rezzy revision. Review a newer commit and repeat the command to upgrade.

</details>

### Your first application

Starting from scratch? Give your agent the job description and try this prompt.

```text
Use Rezzy to create a résumé for this role.
```

Already have a résumé or a Rezzy profile JSON export? Attach it with the job description and try this instead.

```text
Use Rezzy to tailor my résumé to this job.
```

Rezzy can use details you’ve already shared with your agent or saved in Rezzy’s career memory. If it needs more, it’ll ask about your work, projects or coursework. Rough notes are fine.

A few more prompts to try

- “I need a résumé for my first internship.”
- “How’s my résumé?”
- “Can you write a cover letter too?”
- “Can you fit this on one page?”

## Our story

If you’re an engineer looking for a job, a lot has changed over the past few years. Candidates are using AI to tailor their résumés, recruiters are using AI to screen them, and figuring out what actually works has become increasingly difficult.

We’re engineers who’ve been on both sides of the hiring process. Between our own experiences applying for roles and the hundreds of students we’ve spoken to, we’ve seen the same questions come up time and time again. What should you include on your résumé? How should you structure it? What are recruiters actually looking for?

To answer those questions, we had coffee chats with **50+ recruiters across Big Tech, mid-sized companies and early-stage startups.**

We’re also professionally trained to review résumés, review them daily and hire engineers at the companies we work for. We’ve presented what we’ve learned at universities and hackathons across Canada and the US.

We brought all of those insights together to build [Rezzy](https://www.rezzy.dev/), a paid SaaS platform that grew to [**over 2,500 users**](https://www.linkedin.com/posts/aryank1511_i-built-an-ai-powered-app-and-scaled-it-to-activity-7507802563648471040-pcrg). We started getting DMs from people telling us they’d landed jobs using Rezzy, and eventually we thought, _“You know what? Let’s just make it free.”_

So we open-sourced it. Everything we learned from those conversations, our experience hiring engineers and building a product used by thousands of people is now available directly inside your favourite AI agent, for free.

## Before and after

We gave Rezzy a fictional two-page résumé and [Anthropic’s job posting for Product Engineer, Finetuning](https://job-boards.greenhouse.io/anthropic/jobs/5503755008). Rezzy put Sam’s work on testing API failures first and fit all three roles and six skill categories on one page.

![Before and after Rezzy. Sam’s original résumé ran to two pages. The tailored version fits all three roles and six skill categories on one page.](docs/marketing/launch/comparison.png)

[Original PDF](docs/marketing/comparison/before.pdf) · [Tailored PDF](docs/marketing/comparison/resume.pdf) · [Editable LaTeX](docs/marketing/comparison/resume.tex)

## Features

- **New or tailored résumés.** Rezzy picks the experience that best matches the job, [plans your sections](skills/rezzy/references/orchestration.md) and writes or revises your bullets.
- **Résumé reviews.** Get up to three specific fixes without changing your file.
- **Cover letters.** Rezzy draws on a project or decision from your experience to show how you’d approach the role.
- **PDF and editable LaTeX.** Rezzy uses an ATS-friendly layout, checks the page count and reads the text back from the PDF.
- **Career memory.** Rezzy remembers confirmed details across applications. Say “don’t save career memory” for a one-off request.
- **[Files and version history](docs/workspace.md).** Open your documents in `~/rezzy/applications/` on the machine running your agent, or ask it to bring back an earlier version without losing the latest one.

Rezzy requires no separate account or API key and never submits applications. Your model provider may process your content and charge for usage. Accounts and data from the original hosted product remain separate.

<details>
<summary>A note on PDF generation</summary>

Rezzy defaults to one page per document. Your agent needs permission to run commands to [build the PDF](skills/rezzy/references/rendering.md). Rezzy asks before installing a private copy of Node.js or Tectonic if either is missing.

The build may download TeX packages and fonts. Ask for an offline build to use only cached files, or ask for text only to skip the build.

</details>

## Contributing

If Rezzy helps you with your next application, we’d really appreciate a star on GitHub. And if you have a friend looking for an internship or a full-time role, send them the [install command](#getting-started).

We’d especially love to hear where you disagree with Rezzy. Did it cut the project you most wanted to talk about in an interview? [Open an issue](https://github.com/TheFuseLabs/rezzy-skills/issues/new) and tell us what you’d have kept and why. Please use a fictional example so your personal information stays private. Pull requests are welcome too.

Read the [contributing guide](CONTRIBUTING.md) and [code of conduct](CODE_OF_CONDUCT.md). Please [report security concerns privately](SECURITY.md).

Released under the [MIT license](LICENSE).
