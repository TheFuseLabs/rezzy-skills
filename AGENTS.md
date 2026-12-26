# Coding Agent guidelines

See [CONTRIBUTING.md](CONTRIBUTING.md#set-up-your-development-environment)
for instructions on setting up the development environment.

## Implementation

- Use strict TypeScript and ES modules for runtime code. Validate external
  inputs at the boundary and give users actionable error messages.
- Support Linux, macOS and Windows. Use `node:path` for filesystem paths and
  pass arguments to subprocesses separately so paths with spaces work.
- Use fictional applicant data in tests, examples and issue reports. Run
  filesystem tests in temporary directories to protect real workspaces.
- Follow the repository's Oxfmt configuration. Keep unrelated formatting
  changes out of the diff.

## Distributed skill

Installers read `skills/rezzy/` directly. Edit skill guidance, templates and
shell installers directly in `skills/rezzy/`, runtime code in `src/`, and
specialist prompts in `agents/`.

Run `pnpm build` after changing `src/` or `agents/`. Review and commit the
regenerated runtime bundle and `skills/rezzy/references/specialists.md`
alongside the source changes. Never hand-edit generated bundles or compiled
prompts. Keep local development skills out of distributions.

## Verification

- For behaviour changes, add or update Vitest coverage in `tests/` and run
  `pnpm test`. For bug fixes, include a case that reproduces the failure.
- For layout changes, inspect both the generated TeX and the compiled PDF.
