[![Install Rezzy Skills — Claude Code, Codex, Gemini CLI, OpenCode and Antigravity logos beside three sample LaTeX résumés](docs/assets/rezzy.png)](#install)

<p align="center">
  <a href="#install"><strong>Install</strong></a> ·
  <a href="#first-application">First application</a> ·
  <a href="#your-files-and-privacy">Privacy</a> ·
  <a href="CONTRIBUTING.md">Contribute</a>
</p>

**Rezzy helps you write and review engineering résumés and cover letters with your AI agent.** Give it a job posting and your project notes. It helps you pick the work that fits the role, explain what you did and turn the draft into editable LaTeX and a checked PDF.

## Install

With Node.js installed, run this command and choose your agent and install location.

```sh
npx skills add TheFuseLabs/rezzy-skills --skill rezzy
```

| Skill                                                    | What to ask for                                                            |
| -------------------------------------------------------- | -------------------------------------------------------------------------- |
| [rezzy](skills/rezzy/SKILL.md)                           | A full application, a first résumé from projects, or an edit to one bullet |
| [rezzy-cover-letter](skills/rezzy-cover-letter/SKILL.md) | A standalone letter, even without a résumé build                           |
| [rezzy-review](skills/rezzy-review/SKILL.md)             | Up to three fixes ranked across a résumé, letter or both                   |

To install a different skill, replace `rezzy` in the command with its name. You can also copy any folder under `skills/` on its own.

### Install all three as a plugin

Choose the instructions for your agent if you prefer the full set.

**Claude Code** — Run these commands inside Claude Code.

```text
/plugin marketplace add TheFuseLabs/rezzy-skills
/plugin install rezzy@thefuselabs
```

**Codex** — Add the repository as a marketplace and install the plugin.

```sh
codex plugin marketplace add TheFuseLabs/rezzy-skills
codex plugin add rezzy@thefuselabs
```

**Cursor** — For a local install, clone the repository into a fresh `~/.cursor/plugins/local/rezzy` directory and reload Cursor. The plugin includes the skills and four specialist roles. Use a clean checkout without personal files or developer dependencies.

## First application

Start a fresh session with your résumé or project notes and the posting. Try asking your agent this.

> Use Rezzy to tailor my résumé and write a cover letter for this role. Explain which project you chose to lead with.

For a single bullet, give your agent the facts behind the change. Here’s the fictional example from the banner.

> Rewrite “Improved search performance.” I added a Redis cache. In the same benchmark, search latency went from 400 ms to 120 ms.

If you didn’t measure the result, describe what changed and leave the numbers out.

### Getting a PDF

Complete documents default to a one-page PDF and editable, standalone LaTeX. Rezzy uses its own layouts. You can edit the source directly or take it to Overleaf. Ask for text only to skip compilation. For focused edits, ask explicitly to rebuild the PDF if you want an updated copy.

The writing skills include the JavaScript helpers and PDF.js. No npm install is needed inside a skill. PDF generation requires permission to run commands in the agent's environment. Rezzy uses Node.js 24+ and Tectonic. It can offer a private Node install and fetch a verified Tectonic build on macOS or Linux (arm64/x64) and Windows (x64). First compilation may download TeX resources. If setup is blocked you still get editable source, and possibly a clearly labeled preview. See [rendering and recovery](skills/rezzy/references/rendering.md).

## Your files and privacy

Writing skills automatically maintain career notes in `~/rezzy/profile/`. Say “don't save career memory” for a one-off request.

Review is read-only by default. An application for a friend stays separate from your career memory.

Each opening gets its own folder under `~/rezzy/applications/`. Look for `resume.tex`, `resume.pdf`, `cover-letter.tex` and `cover-letter.pdf`. Successful builds save independent pairs under `history/`.

To change the workspace, put `workspace = "~/Documents/rezzy"` in `~/.rezzy/config.toml`. This affects future lookups and does not move existing files. Edit or delete your profile notes directly. Removing a profile leaves previously saved applications and their history intact. Remove those separately if desired.

No Rezzy account, backend or API key is required. Files live where the agent runs, which may be remote. Your chosen model provider may process supplied content and charge for usage. Public employer research uses official sources when allowed. Rezzy does not submit applications. Confirm the facts and inspect the page before sending it.

## Project

We started Rezzy in 2025 for engineering students explaining their work. [More than 2,500 people signed up for the hosted product](https://www.linkedin.com/posts/aryank1511_i-built-an-ai-powered-app-and-scaled-it-to-activity-7507802563648471040-pcrg). These skills bring that workflow to your agent. Hosted accounts and data remain separate.

Read the [design notes](docs/design.md) or see [how we evaluate the skills](evals/README.md).

## Contributing

We welcome small fixes and fictional examples. See the [contributing guide](CONTRIBUTING.md) and [code of conduct](CODE_OF_CONDUCT.md). Please [report security concerns privately](SECURITY.md).

Rezzy Skills is available under the [MIT license](LICENSE).
