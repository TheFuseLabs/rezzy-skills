# /// script
# requires-python = ">=3.10"
# dependencies = ["pypdf==7.4.1"]
# ///
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest

from pypdf import PdfReader

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "skills/rezzy/scripts"))
from render import compose, render, tex


def sample(name):
    return json.loads((ROOT / "examples" / f"{name}.json").read_text(encoding="utf-8"))


class ResumeTests(unittest.TestCase):
    def setUp(self):
        self.profile = sample("profile")
        self.draft = sample("backend")
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.out = Path(temp.name) / "application"

    def test_both_examples_regenerate(self):
        for role, evidence in [("backend", "waitlist"), ("frontend", "VoiceOver")]:
            dest = self.out / role
            render(self.profile, sample(role), dest)
            expected = ROOT / "examples" / role
            self.assertEqual((dest / "resume.tex").read_bytes(), (expected / "resume.tex").read_bytes())
            for folder in (dest, expected):
                pages = PdfReader(folder / "resume.pdf").pages
                self.assertEqual(len(pages), 1)
                text = pages[0].extract_text()
                for value in [evidence, "Maya Chen", "Expected May 2027", "maya@example.org"]:
                    self.assertIn(value, text)

    def test_identity_cannot_be_replaced_by_draft(self):
        self.draft["name"] = "Other Person"
        with self.assertRaises(ValueError):
            compose(self.profile, self.draft)

    def test_entry_date_cannot_be_changed(self):
        self.draft["sections"][0]["items"][0]["date"] = "2024"
        with self.assertRaises(ValueError):
            compose(self.profile, self.draft)

    def test_duplicate_experience(self):
        self.draft["sections"].append(self.draft["sections"][0])
        with self.assertRaisesRegex(ValueError, "Repeated entry"):
            compose(self.profile, self.draft)

    def test_plain_text(self):
        self.assertEqual(tex(r"R&D 50% C# a_b \input{x}"), r"R\&D 50\% C\# a\_b \textbackslash{}input\{x\}")

    def test_overflow_never_creates_a_successful_output(self):
        self.draft["sections"][1]["items"][0]["bullets"] *= 10
        with self.assertRaisesRegex(ValueError, "Expected one page"):
            render(self.profile, self.draft, self.out)
        self.assertFalse(self.out.exists())

    def test_preserve_previous_file(self):
        self.out.mkdir()
        prior = self.out / "resume.pdf"
        prior.write_bytes(b"prior version")
        with self.assertRaisesRegex(ValueError, "new output directory"):
            render(self.profile, self.draft, self.out)
        self.assertEqual(prior.read_bytes(), b"prior version")


if __name__ == "__main__":
    unittest.main()
