# Contributing

Please follow our [code of conduct](CODE_OF_CONDUCT.md). Report [security concerns privately](SECURITY.md).

For ordinary bugs, open an [issue](https://github.com/TheFuseLabs/rezzy-skills/issues). Start with the smallest fictional case that demonstrates the issue, the observed result and the expected behavior. Never include real résumés, credentials or private transcripts.

Open pull requests against `main`. Explain what changed, why and how you checked it.

## Develop locally

Use Node 24+ and pnpm. Run `pnpm install --frozen-lockfile`, `pnpm build`, `node skills/rezzy/scripts/build.mjs --setup` and `pnpm test`. The setup step may download Tectonic. TeX resources are fetched on first use.

Edit common guidance, runtime installers and the letter template under `shared/`. Edit specialist roles under `agents/` and TypeScript under `src/`. The résumé template and résumé-only editing guidance live in `skills/rezzy/`. Run the build and commit the regenerated files so each skill works when copied alone. Do not edit generated bundles directly.

For editorial changes, run the relevant [paired evaluations](evals/README.md) and report the model and limitations. For layout changes inspect both source and compiled pages. Check all three skills in isolation and keep local development skills out of distributions. Contributions use the [MIT license](LICENSE).
