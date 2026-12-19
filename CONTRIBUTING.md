# Contributing

Start with a case where the output went wrong. Give the smallest fictional source, what the agent did and what a better response would do. Never attach real résumés, chat logs or credentials. Report sensitive issues privately to the maintainers.

Keep each skill installable by itself. Put editorial rules in instructions and deterministic checks in code. For rendering changes, run the following with uv and Tectonic installed.

```sh
uv run evals/test_render.py -v
```

If layout changes intentionally, regenerate both examples into new folders, compare the pages visually and update their source, PDF and preview together. Open index.html on desktop and mobile. For editorial changes, include one comparison from the [evaluation guide](evals/README.md) with the model and limitations disclosed.

Contributions are under the [MIT license](LICENSE).
