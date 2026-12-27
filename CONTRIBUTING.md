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

## Branching and releases

Start your work from `dev` and open pull requests against `dev`. The default
branch, `main`, is the stable version users install.

Maintainers merge `dev` into `main` for each release and choose a version bump
using semantic versioning.

- **Patch** for backward-compatible bug fixes.
- **Minor** for new backward-compatible features.
- **Major** for breaking changes.

### Publish a release

1. For the first release, use the existing `0.1.0` version and go straight to
   step 2. For later releases, open **Actions → Release → Run workflow** on
   `main` and choose **patch**, **minor** or **major**. The workflow commits
   the new version to `dev` in `package.json` and all three plugin manifests.
2. [Open a pull request from dev to main](https://github.com/TheFuseLabs/rezzy-skills/compare/main...dev?expand=1).
   Open the **Release dry run** check and download the preview from the
   workflow run’s **Artifacts** section. It contains all four ZIPs and
   `SHA256SUMS` for seven days. The dry run does not create a tag or release.
   Wait for the dry run and the Linux and Windows checks to pass
   before merging. Choose **Create a merge commit** to keep both branches'
   shared history.
3. The merge updates direct installs immediately. The Release workflow
   verifies the version and archives at the merge commit, then publishes the tag,
   GitHub release notes, standalone skill ZIP, Claude, Codex and Cursor plugin
   ZIPs, and `SHA256SUMS`.

If a check fails, inspect the failed job before preparing another version.
For a transient failure, rerun the failed jobs. If an upload stopped partway,
check GitHub Releases for a draft before retrying. A published tag is never
reused.

## Set up your development environment

You'll need Git, [Node.js](https://nodejs.org/) 24 or later and
[pnpm](https://pnpm.io/installation). The repo pins the pnpm version in
[package.json](package.json).

1. **Clone your fork and create a branch.** [Fork the repository](https://github.com/TheFuseLabs/rezzy-skills/fork),
   then replace `YOUR-USERNAME` with your GitHub username and `my-change` with
   a name for your branch. Fetching `dev` from the original repository works
   even if your fork only contains `main`.

   ```sh
   git clone https://github.com/YOUR-USERNAME/rezzy-skills.git
   cd rezzy-skills
   git remote add upstream https://github.com/TheFuseLabs/rezzy-skills.git
   git fetch upstream dev
   git switch --no-track -c my-change upstream/dev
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

## What CI checks

Open feature PRs against `dev`. Each update cancels older checks for that PR.
CI checks local Markdown file links on every PR. Documentation and marketing
changes stop there. Skill guidance changes also check the build and references.
Template changes add PDF rendering. Document and PDF runtime changes run the
full Linux suite. Platform-sensitive and unclassified changes run the full
suite on Linux, macOS and Windows.

GitHub requires each PR to `main` to be up to date and pass the CI plan,
Linux, Windows and the release dry run. macOS runs as an advisory check
while GitHub has limited ARM64 runner capacity. The dry run verifies the
archives on every PR to `main`. For releases from this repository's `dev`
branch, it also checks the proposed tag. Only those releases publish after
merge, without repeating the platform tests.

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
- `skills/rezzy/scripts/schemas.mjs`
- `skills/rezzy/scripts/pdf.mjs`
- `skills/rezzy/scripts/pdf.worker.mjs`
- `skills/rezzy/scripts/THIRD-PARTY.txt`
- `skills/rezzy/references/specialists.md`

Avoid editing generated files by hand. Keep local development skills out of
the distribution.

The one-page résumé pipeline uses the full stage prompts in `agents/resume/` and
validates responses with the Zod schemas in `src/schemas.mts`. The generated
schema bundle loads only for pipeline requests.

The runtime keeps readable source labels so you can trace bundled code to
`src/` or a dependency. The worker is copied directly from
`pdfjs-dist/legacy/build/pdf.worker.mjs`. To verify provenance, install from
the frozen lockfile, rebuild and compare `skills/` with the committed tree.
For a separate build root, install its dependencies in that root first.

## Check your changes

- For behaviour changes, add or update tests in `tests/` and run `pnpm test`.
  For bug fixes, include a test that reproduces the bug.
- For layout changes, inspect both the generated TeX and the compiled PDF.
  Use the [fictional evaluation cases](tests/evaluation/README.md) to compare
  résumé writing and rendering with the local backend.

## Send a pull request

Push your branch to your fork with `git push -u origin HEAD`. On GitHub,
select `TheFuseLabs/rezzy-skills` as the base repository and **`dev`** as the
base branch. Explain what changed, why and how you checked it. Contributions
use the [MIT license](LICENSE).

AI-assisted contributions are welcome. We've included project instructions
and automated checks to help coding agents work in this repo.
