"""Rebuild only the aggregate HTML and workbook, never import a private run."""
import hashlib
import json
from pathlib import Path
import subprocess
import sys
from build_case_report import render

ROOT=Path(__file__).resolve().parents[1]
CASE=ROOT/'examples'/'ai-glasses-case'
# Pin the reviewed aggregate inputs so that a private run cannot be substituted.
DIGEST='7ce3004480010675c40145e1469e43adf037d61b1e1ed5f604e27c535e7f4507'
def read_summary():
    payload=(CASE/'analysis.json').read_bytes()
    if hashlib.sha256(payload.replace(b'\r\n',b'\n')).hexdigest()!=DIGEST:
        raise ValueError('Expected the reviewed aggregate-only case')
    return json.loads(payload)

if __name__=='__main__':
    if sys.argv[1:] not in ([],['--html-only']):
        raise SystemExit('Usage: python3 scripts/build_case.py [--html-only]')
    page=render(read_summary())
    if not sys.argv[1:]:
        subprocess.run(['node','scripts/design_case_workbook.mjs'],cwd=ROOT,check=True)
    for dest in (CASE/'report.html',ROOT/'index.html'):
        dest.write_text(page,encoding='utf8')
    print('Aggregate HTML ready.')

