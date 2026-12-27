[![Install Rezzy — a free, open-source résumé skill for engineers, built on insights from 50+ recruiters and hiring managers](docs/marketing/launch/github-social.png)](#install)

<p align="center">
  <a href="#install">Install</a> ·
  <a href="#before-and-after">Before and after</a> ·
  <a href="#how-rezzy-works">How it works</a> ·
  <a href="#your-files-and-privacy">Privacy</a> ·
  <a href="CONTRIBUTING.md">Contribute</a>
</p>

**Rezzy helps your AI agent write and review engineering résumés and cover letters.** Give it a job posting and your résumé or project notes. It [selects relevant experience and checks claims](#how-rezzy-works) against your notes, then [saves a PDF and editable LaTeX](#your-files-and-privacy).

## Install

With Node.js installed, run this command and choose your agent. Select a global install to use Rezzy across projects, or a project install to keep it in the current folder.

```sh
npx skills add TheFuseLabs/rezzy-skills
```

[Try your first application →](#first-application)

<details>
<summary>Update or uninstall Rezzy with the skills CLI</summary>

For a project install, run the command from the project folder. For a global install, add `-g` to either command.

| Action    | Command                   |
| --------- | ------------------------- |
| Update    | `npx skills update rezzy` |
| Uninstall | `npx skills remove rezzy` |

Uninstalling the skill leaves your [career notes and applications](#your-files-and-privacy) in place.

</details>

<details>
<summary>Install as a plugin for Claude Code, Codex or Cursor</summary>

**Claude Code** — Run inside Claude Code.

```text
/plugin marketplace add TheFuseLabs/rezzy-skills
/plugin install rezzy@thefuselabs
```

**Codex** — Run in your terminal.

```sh
codex plugin marketplace add TheFuseLabs/rezzy-skills
codex plugin add rezzy@thefuselabs
```

**Cursor** — Run in your terminal, then reload Cursor.

```sh
git clone https://github.com/TheFuseLabs/rezzy-skills.git ~/.cursor/plugins/local/rezzy
```

Keep this checkout free of personal files and developer dependencies.

</details>

## Before and after

Rezzy tailored this fictionalized résumé for [RBC’s Senior Software Developer role](https://jobs.rbc.com/ca/en/job/R-0000194993/Senior-Software-Developer). It brought the skills back onto the first page and kept all three roles.

|                              [Before · 2 pages](docs/marketing/comparison/before.pdf)                              |                                           [After · 1 page](docs/marketing/comparison/resume.pdf)                                            |
| :----------------------------------------------------------------------------------------------------------------: | :-----------------------------------------------------------------------------------------------------------------------------------------: |
| [![First page of the original résumé](docs/marketing/comparison/before.png)](docs/marketing/comparison/before.pdf) | [![Tailored résumé with all six skills categories on page one](docs/marketing/comparison/resume.png)](docs/marketing/comparison/resume.pdf) |

[View the editable LaTeX](docs/marketing/comparison/resume.tex)

## First application

Start a fresh session, attach the job posting and your résumé or project notes, then try this prompt.

> Use Rezzy to tailor my résumé and write a cover letter for this role. Explain which project you chose to lead with.

Or start smaller.

- “Use Rezzy to draft my first résumé from these projects.”
- “Use Rezzy to review my résumé against this posting. What should I fix first?”

Full documents default to one page. Your agent needs permission to run commands to [build the PDF](skills/rezzy/references/rendering.md). Rezzy asks before installing missing tools privately (Node.js and Tectonic). Compilation can download TeX packages and fonts. Ask for an offline build to use cached resources only, or text only to skip compilation.

## How Rezzy works

1. **Find the strongest match.** Rezzy identifies the two or three responsibilities that matter most in the posting and looks for examples in your work, coursework and projects.
2. **Check what you contributed.** If your notes say “our team built a drone,” Rezzy can ask which part you designed or tested. It checks numbers, dates and claims of ownership against your source material.
3. **Write each document for its purpose.** The résumé leads with the most relevant work. The cover letter explains one decision behind it. Rezzy compiles each PDF and checks page count and extracted text.

### Sample application

See how the two documents work together in this fictional application for Maya Chen.

| [Résumé (PDF)](docs/marketing/terminal/pages/resume.pdf)                                                                                     | [Cover letter (PDF)](docs/marketing/terminal/pages/cover-letter.pdf)                                                                                                            |
| -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [![Maya Chen’s résumé showing her transit routing work](docs/marketing/terminal/pages/resume.png)](docs/marketing/terminal/pages/resume.pdf) | [![Maya’s letter about keeping route results accurate during station closures](docs/marketing/terminal/pages/cover-letter.png)](docs/marketing/terminal/pages/cover-letter.pdf) |

## Your files and privacy

Rezzy saves PDFs and editable LaTeX under `~/rezzy/applications/` on the machine running your agent. Earlier versions stay in `history/`.

For your next application, Rezzy can reuse confirmed details from Markdown notes in `~/rezzy/profile/` without copying your original uploads. To change the workspace folder, set `workspace = "~/Documents/rezzy"` in `~/.rezzy/config.toml`. Say “don’t save career memory” for a one-off request. Reviews are read-only by default. [Manage your files and workspace](docs/workspace.md).

If your agent runs remotely, your files stay on that remote machine. Your model provider may process your content and charge for usage. Rezzy requires no separate account or API key and never submits applications.

## About Rezzy

We started Rezzy in 2025 to help engineering students explain their work. [More than 2,500 people signed up for the hosted product](https://www.linkedin.com/posts/aryank1511_i-built-an-ai-powered-app-and-scaled-it-to-activity-7507802563648471040-pcrg). Hosted accounts and data remain separate.

## Contributing

<p>
  <a href="https://github.com/TheFuseLabs/rezzy-skills/releases/latest"><img src="https://img.shields.io/github/v/release/TheFuseLabs/rezzy-skills?style=flat&amp;labelColor=142b26&amp;color=68edbd" alt="Latest release"></a>
  <a href="https://github.com/TheFuseLabs/rezzy-skills/stargazers"><img src="https://img.shields.io/github/stars/TheFuseLabs/rezzy-skills?style=flat&amp;labelColor=142b26&amp;color=68edbd" alt="GitHub stars"></a>
  <a href="https://github.com/TheFuseLabs/rezzy-skills/commits/main"><img src="https://img.shields.io/github/last-commit/TheFuseLabs/rezzy-skills?style=flat&amp;labelColor=142b26&amp;color=68edbd" alt="Latest commit on main"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/TheFuseLabs/rezzy-skills?style=flat&amp;labelColor=142b26&amp;color=68edbd" alt="MIT license"></a>
</p>

Read the [contributing guide](CONTRIBUTING.md) and [code of conduct](CODE_OF_CONDUCT.md). Please [report security concerns privately](SECURITY.md).

Released under the [MIT license](LICENSE).
