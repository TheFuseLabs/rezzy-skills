# /// script
# requires-python = ">=3.10"
# dependencies = ["pypdf==7.4.1"]
# ///
"""Render a role-specific selection using the candidate's confirmed headings."""
import argparse
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import unicodedata

from pypdf import PdfReader

TEMPLATE = Path(__file__).resolve().parents[1] / "assets" / "resume.tex"
ESCAPES = {char: "\\" + char for char in "#$%&_{}"}
ESCAPES.update({"\\": r"\textbackslash{}", "^": r"\textasciicircum{}", "~": r"\textasciitilde{}"})


def tex(value):
    if not isinstance(value, str) or not value.strip():
        raise ValueError("Expected nonempty plain text")
    return " ".join(value.split()).translate(str.maketrans(ESCAPES))


def compose(profile, draft):
    if set(draft) != {"sections"} or not draft["sections"]:
        raise ValueError("A draft must contain only a nonempty sections list")
    lines = [r"\begin{center}", r"{\huge\bfseries " + tex(profile["name"]) + r"}\\[5pt]",
             tex(profile["contact"]), r"\end{center}"]
    seen = set()
    for section in draft["sections"]:
        if not section["items"]:
            raise ValueError("Remove empty sections")
        lines.append(r"\heading{" + tex(section["title"]) + "}")
        for item in section["items"]:
            if set(item) != {"id", "bullets"} or not isinstance(item["bullets"], list):
                raise ValueError("Each item takes only id and a bullets list")
            key = item["id"]
            if key in seen:
                raise ValueError(f"Repeated entry: {key}")
            seen.add(key)
            entry = profile["entries"][key]
            date = tex(entry["date"]) if entry.get("date") else ""
            lines.append(r"\entry{" + tex(entry["title"]) + "}{" + date + "}")
            if item["bullets"]:
                lines.append(r"\begin{itemize}")
                lines.extend(r"\item " + tex(b) for b in item["bullets"])
                lines.append(r"\end{itemize}")
    return TEMPLATE.read_text(encoding="utf-8").replace("%CONTENT%", "\n".join(lines))


def compact(value):
    return "".join(unicodedata.normalize("NFKC", value).split())


def render(profile, draft, destination):
    source = compose(profile, draft)
    if destination.exists():
        raise ValueError("Choose a new output directory to preserve previous drafts")
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        (root / "resume.tex").write_text(source, encoding="utf-8")
        subprocess.run(["tectonic", "--untrusted", "--keep-logs", "resume.tex"],
                       cwd=root, check=True, timeout=180)
        log = (root / "resume.log").read_text(encoding="utf-8", errors="replace")
        if "Overfull " in log or "Missing character:" in log:
            raise ValueError("Overflow or missing glyph in TeX log. Check long strings and font coverage.")
        pdf = PdfReader(root / "resume.pdf")
        if len(pdf.pages) != 1:
            raise ValueError(f"Expected one page, got {len(pdf.pages)}. Trim the draft and retry.")
        text = compact(pdf.pages[0].extract_text())
        for field in ("name", "contact"):
            if compact(profile[field]) not in text:
                raise ValueError(f"Could not recover {field} from PDF text")
        destination.mkdir(parents=True)
        for filename in ("resume.tex", "resume.pdf"):
            shutil.copyfile(root / filename, destination / filename)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for arg in ("profile", "draft", "destination"):
        parser.add_argument(arg, type=Path)
    args = parser.parse_args()
    try:
        render(json.loads(args.profile.read_text(encoding="utf-8")),
               json.loads(args.draft.read_text(encoding="utf-8")), args.destination)
    except (ValueError, KeyError, TypeError, OSError, subprocess.SubprocessError) as error:
        parser.error(str(error))
    print(f"{args.destination}/resume.pdf — 1 page, name and contact text recovered")
