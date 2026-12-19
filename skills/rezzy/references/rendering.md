# One-page PDF

Use separate UTF-8 JSON files. The profile supplies fixed fields. Facts are evidence for the writer. The renderer does not establish that a bullet is true. Replace the fictional data below.

profile.json

```json
{
  "name": "Maya Chen",
  "contact": "Toronto, ON | maya@example.org",
  "entries": {
    "campus": {"title": "Campus Calendar", "date": "2026", "facts": ["I built keyboard navigation for event signup."]}
  }
}
```

draft.json

```json
{"sections":[{"title":"Projects","items":[{"id":"campus","bullets":["Built keyboard navigation for event signup."]}]}]}
```

Each ID may appear once. Omit date if absent. Use an empty bullets array for a standalone line. Keep everything plain text, including URLs. Confirm header values before rendering. Never insert TeX commands.

Resolve the script path relative to this skill folder. Run from the user's chosen workspace with a **new** destination for every attempt.

```sh
uv run "/path/to/rezzy/scripts/render.py" profile.json draft.json run-01
```

Requires [uv](https://docs.astral.sh/uv/) and [Tectonic](https://tectonic-typesetting.github.io/). First use downloads Python dependencies, TeX packages and fonts. Respect the host's software-install and network permissions. The script compiles locally with Tectonic in untrusted mode, checks the TeX log, requires one page, and looks for the name and contact in extracted text.

On overflow, trim using the editorial guidance and retry up to three times. For a missing glyph, preserve the spelling and report the font limitation. For an extraction failure, check the original contact against the draft and inspect wrapping. Never change facts merely to pass validation. If blocked, return a readable draft with an explicit explanation. On success, provide resume.pdf and resume.tex and retain the editable JSON with the user's work.
