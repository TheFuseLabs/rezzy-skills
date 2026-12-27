# Security and privacy

Rezzy runs with your agent’s permissions. Review the [installed instructions](skills/rezzy/SKILL.md) and [scripts](skills/rezzy/scripts) before granting command or network access. Install from [TheFuseLabs/rezzy-skills](https://github.com/TheFuseLabs/rezzy-skills). The [installation guide](README.md#getting-started) includes a pinned option.

- **Applicant data.** Your agent reads supplied documents and relevant career notes. Your model provider may process that content. The PDF helper works locally and does not upload applications. It receives names, contact details and other PDF checks through standard input. Agent logs may still record inputs, file paths and errors.
- **Local files.** By default, Rezzy saves confirmed details in `~/rezzy/profile/` and editable documents, PDFs and revision history in `~/rezzy/applications/`. Keep the [workspace](docs/workspace.md) private. Saying “don’t save career memory” skips profile updates. Saved applications and their history remain separate.
- **Network access.** Your agent may retrieve a supplied posting and research the employer. Ask it to skip research and paste the posting to avoid browsing. PDF builds can fetch TeX packages and fonts. Ask for an offline build to use cached resources only, or text only to skip compilation.
- **Executable downloads.** If tools are missing, Rezzy’s instructions require your approval before each download. The [shell](skills/rezzy/scripts/node.sh) and [PowerShell](skills/rezzy/scripts/node.ps1) installers fetch Node.js from nodejs.org. The [compiler setup](src/compiler.ts) fetches Tectonic from its official GitHub releases. Each checks the archive against a pinned SHA-256 digest before extraction and execution. Private tools live under `~/.rezzy/bin/`. These checks rely on trusting the installed skill itself.

## Reporting a security vulnerability

If Rezzy exposes an application, reads another person’s profile or runs an unexpected command, email [admin@thefuselabs.com](mailto:admin@thefuselabs.com) privately with “Rezzy Skills security” in the subject. Keep suspected vulnerabilities out of issues and pull requests.

Include the skill or plugin, version or commit if known, agent, operating system, steps to reproduce and potential impact. Use a fictional applicant and a made-up posting in a fresh workspace. If you can’t reproduce the problem safely, describe what you observed.

Never send real applications, career notes, document history, credentials or private agent transcripts. Check logs, paths, screenshots and PDF metadata for identifying details before sharing.

For ordinary bugs, see [Contributing](CONTRIBUTING.md).
