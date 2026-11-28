#!/usr/bin/env python3
"""Build a WorkBuddy-compatible SKILL.md package; MCP remains a separate local service."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

root=Path(__file__).resolve().parents[1]
out=root/'dist'/'amazon-product-opportunity-analyst-workbuddy.zip'
out.parent.mkdir(exist_ok=True)
files=[root/'SKILL.md',*sorted((root/'references').glob('*.md')),*sorted((root/'examples').glob('*.md'))]
with ZipFile(out,'w',ZIP_DEFLATED) as z:
    for file in files:
        z.write(file,Path('amazon-product-opportunity-analyst')/file.relative_to(root))
with ZipFile(out) as z:
    assert z.testzip() is None
print(out)
