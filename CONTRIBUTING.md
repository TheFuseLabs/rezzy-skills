# Contributing

Thanks for helping improve Rezzy! We welcome bug reports, documentation
updates, new examples and code changes. If you're making your first
contribution, clarifying a confusing instruction is a great place to start.

Please follow our [code of conduct](CODE_OF_CONDUCT.md) and
[report security concerns privately](SECURITY.md).

## Report a bug

[Open an issue](https://github.com/TheFuseLabs/rezzy-skills/issues) with the
smallest fictional example that reproduces the bug. Tell us what you expected
and what happened instead. Leave out real résumés, credentials and private
transcripts.

## Set up your development environment

You'll need Git, [Node.js](https://nodejs.org/) 24 or later and
[pnpm](https://pnpm.io/installation). The repo pins the pnpm version in
[package.json](package.json).

1. **Clone your fork.** [Fork the repository](https://github.com/TheFuseLabs/rezzy-skills/fork),
   then replace `YOUR-USERNAME` with your GitHub username. Run the remaining
   commands from the repository root.

   ```sh
   git clone https://github.com/YOUR-USERNAME/rezzy-skills.git
   cd rezzy-skills
   ```

2. **Install dependencies and build the skill.** The build checks the TypeScript
   and generates the files that ship with Rezzy.

   ```sh
   pnpm install --frozen-lockfile
   pnpm build
   ```

3. **Set up PDF rendering.** This command downloads Tectonic, the TeX compiler,
   if needed. The first render also downloads TeX resources, so stay online
   through the first test run.

   ```sh
   node skills/rezzy/scripts/build.mjs --setup
   ```

4. **Run the tests.** A passing run means you're ready to make changes.
   The suite checks reproducible builds, cleanup of stale files and isolated
   installs using the local `skills` CLI or `npx skills@1.10.1`.

   ```sh
   pnpm test
   ```

## Where to make changes

| What you're changing                                           | Where to edit   |
| -------------------------------------------------------------- | --------------- |
| Skill instructions, references, templates and shell installers | `skills/rezzy/` |
| Specialist prompts                                             | `agents/`       |
| TypeScript runtime                                             | `src/`          |

Direct `npx skills add` and plugin installs read `skills/` without running a
build and skip external symlinks. After editing `src/` or `agents/`, run
`pnpm build` and commit any changes it generates in these files. CI checks
for modified or untracked files under `skills/` and changes to the generated
manifest at `tools/build-manifest.json`.

- `skills/rezzy/scripts/build.mjs`
- `skills/rezzy/scripts/pdf.worker.mjs`
- `skills/rezzy/scripts/THIRD-PARTY.txt`
- `skills/rezzy/references/specialists.md`

Avoid editing generated files by hand. Keep local development skills out of
the distribution.

The runtime keeps readable source labels so you can trace bundled code to
`src/` or a dependency. The worker is copied directly from
`pdfjs-dist/legacy/build/pdf.worker.mjs`. To verify provenance, install from
the frozen lockfile, rebuild and compare `skills/` with the committed tree.
For a separate build root, install its dependencies in that root first.

## Check your changes

- For behaviour changes, add or update tests in `tests/` and run `pnpm test`.
  For bug fixes, include a test that reproduces the bug.
- For layout changes, inspect both the generated TeX and the compiled PDF.

## Send a pull request

Open your pull request against `main`. Explain what changed, why and how you
checked it. Contributions use the [MIT license](LICENSE).

AI-assisted contributions are welcome. We've included project instructions
and automated checks to help coding agents work in this repo.
