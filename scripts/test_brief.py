"""Regression tests for the portable first-use summary."""
import json
import sys
import re
import unittest
from package_zh import skill, files

sys.path.insert(0, str(skill / "scripts"))
from brief import render, DEMO


class Brief(unittest.TestCase):
    def test_demo(self):
        text = render(DEMO)
        for label in ("20/30", "6 / 7", "13 款中，8 款", "2026-11-22", "暂缓打样"):
            self.assertIn(label, text)
        self.assertEqual(text.count("<summary>"), 3)
        self.assertLess(len(text.encode()), 10000)
        self.assertNotRegex(text, r"<script|<img|https?://|data:image")

    def test_bad_counts(self):
        for row in [[1, 2, 1, 1], [5, 4, 4, 1], [0, 0, 0, 0], [2, 1, 1, -1],
                    [1, True, 1, 1], [2, 1, 1, 2]]:
            with self.assertRaises(ValueError):
                render(dict(DEMO, bands=[["A", *row]]))

    def test_input_escaping(self):
        self.assertIn("&lt;img", render(dict(DEMO, title="<img>")))
        with self.assertRaises(ValueError):
            render(dict(DEMO, bands=DEMO["bands"] * 2))

    def test_example(self):
        example = json.loads((skill / "references/quick.md").read_text().split("```json")[1].split("```")[0])
        text = render(example)
        self.assertIn("1/2", text)
        self.assertNotIn("眼镜", text)

    def test_decision_instructions(self):
        md = (skill / "SKILL.md").read_text()
        for phrase in ("款数少不能说明竞争小", "不能从中推算转化率", "小批试卖", "待验证假设"):
            self.assertIn(phrase, md)

    def test_starters_and_links(self):
        md = (skill / "SKILL.md").read_text()
        starters = md.split("examples_zh:")[1].split("examples_en:")[0].strip().splitlines()
        self.assertEqual(len(starters), 3)
        for line in starters:
            self.assertIn("美国站", line)
            self.assertIn("30", line)
        for name in files:
            if name.endswith(".md"):
                doc = skill / name
                for path in re.findall(r"\]\((?!https?://)([^)]+)\)", doc.read_text()):
                    self.assertIn(str((doc.parent / path).resolve().relative_to(skill)), files)


if __name__ == "__main__":
    unittest.main()
