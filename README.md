[![Install Rezzy — a free, open-source résumé skill for engineers, built on insights from 50+ recruiters and hiring managers](docs/marketing/launch/github-social.png)](#install)

<p align="center">
  <a href="#install"><strong>Install</strong></a> ·
  <a href="#first-application">First application</a> ·
  <a href="#your-files-and-privacy">Privacy</a> ·
  <a href="CONTRIBUTING.md">Contribute</a>
</p>

**Rezzy helps you write and review engineering résumés and cover letters with your AI agent.** Share a job posting and your project notes to get a tailored draft, editable LaTeX and a checked PDF.

## Install

With Node.js installed, run this command and choose your agent. Select a global install to use Rezzy across projects, or a project install to keep it in the current folder.

```sh
npx skills add TheFuseLabs/rezzy-skills
```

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

**Cursor** — Clone the repository into a fresh `~/.cursor/plugins/local/rezzy` directory and reload Cursor. Use a clean checkout without personal files or developer dependencies.

</details>

## First application

Start a fresh session, attach the job posting and your résumé or project notes, then try this prompt.

> Use Rezzy to tailor my résumé and write a cover letter for this role. Explain which project you chose to lead with.

Or start smaller.

- “Use Rezzy to draft my first résumé from these projects.”
- “Use Rezzy to review my résumé against this posting. What should I fix first?”

See a fictional application for Maya Chen. [Résumé (PDF)](docs/marketing/terminal/pages/resume.pdf) · [Cover letter (PDF)](docs/marketing/terminal/pages/cover-letter.pdf)

### Example bullet rewrite (fictional)

> Use Rezzy to rewrite “Improved search performance.” I added a Redis cache. The same benchmark went from 400 ms to 120 ms.

| Before                       | After                                                             |
| ---------------------------- | ----------------------------------------------------------------- |
| Improved search performance. | Cut search latency from 400 ms to 120 ms by adding a Redis cache. |

Only include numbers you measured.

Full documents default to one page. Your agent needs permission to run commands to [build the PDF](skills/rezzy/references/rendering.md). Rezzy asks before installing missing tools privately (Node.js and Tectonic). Compilation can download TeX packages and fonts. Ask for an offline build to use cached resources only, or text only to skip compilation.

## Your files and privacy

Every finished résumé and cover letter is saved directly on your device under `~/rezzy/applications/` as a ready-to-upload PDF (`resume.pdf`, `cover-letter.pdf`) alongside its editable LaTeX source (`.tex`) and prior revisions in `history/`, so you can open, download, edit or delete them anytime.

Career notes stay as lightweight Markdown files in `~/rezzy/profile/` without duplicating your original uploads. To change the workspace folder, set `workspace = "~/Documents/rezzy"` in `~/.rezzy/config.toml`. Say “don’t save career memory” for a one-off request. Reviews are read-only by default. [Manage your files and workspace](docs/workspace.md).

Files live wherever your agent runs, which may be remote. Your model provider may process your content and charge for usage. Rezzy requires no separate account or API key and never submits applications.

## About Rezzy

We started Rezzy in 2025 to help engineering students explain their work. [More than 2,500 people signed up for the hosted product](https://www.linkedin.com/posts/aryank1511_i-built-an-ai-powered-app-and-scaled-it-to-activity-7507802563648471040-pcrg). Hosted accounts and data remain separate.

## Contributing

Read the [contributing guide](CONTRIBUTING.md) and [code of conduct](CODE_OF_CONDUCT.md). Please [report security concerns privately](SECURITY.md).

Released under the [MIT license](LICENSE).
