#!/usr/bin/env python3
"""Check publishable source and packaged skill for private paths and missing files."""
from pathlib import Path
import re
import subprocess
import sys
from zipfile import ZipFile

root=Path(__file__).resolve().parents[1]
for name in ['SKILL.md','README.md','LICENSE','mcp/package.json','mcp/src/mcp.mjs','mcp/src/public-report.mjs','mcp/reports/workbook.py']:
    assert (root/name).is_file(), name
for file in root.rglob('*'):
    if not file.is_file() or any(x in file.parts for x in ('node_modules','dist','.git','__pycache__')):
        continue
    if file.suffix not in ('.md','.mjs','.py','.json','.yaml','.toml','.txt'):
        continue
    data=file.read_text(errors='ignore')
    private_home='/Users/'+'cl'
    assert private_home not in data and '/home/'+'cl' not in data and not re.search('sk-'+'proj-[A-Za-z0-9]|gho_'+'[A-Za-z0-9]',data),str(file)
subprocess.run([sys.executable,str(root/'scripts'/'package_skill.py')],check=True)
with ZipFile(root/'dist'/'amazon-product-opportunity-analyst-workbuddy.zip') as z:
    assert z.testzip() is None
    assert any(n.endswith('/SKILL.md') for n in z.namelist())
print('Public package checks passed')
