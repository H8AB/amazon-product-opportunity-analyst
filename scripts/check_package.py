#!/usr/bin/env python3
"""Check publishable source and packaged skill for private paths and missing files."""
from pathlib import Path
import json
import re
import subprocess
import sys
from zipfile import ZipFile
import xml.etree.ElementTree as ET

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
case=root/'examples'/'ai-glasses-case'
analysis=json.loads((case/'analysis.json').read_text())
assert len(analysis['rows'])==1761 and len(analysis['marketSummaries'])==9
assert len(analysis['details'])==1020 and len(analysis['audit'])==1258
assert len(analysis['seller']['competition'])==45 and len(analysis['seller']['keywordRows'])==45
assert len(analysis['seller']['reviewInsights']['records'])==3268
assert len(analysis['seller']['rankComparison'])==17
report=(case/'report.html').read_text()
assert report.count('src="data:image/')>=90 and 'Six-layer seller analysis' in report
assert 'Product evidence with main images' in report and 'Download full Excel' in report
assert report.count('<svg ')==5 and 'The proposed product experience' in report
assert 'Product blueprint' in report and report.count('<details ')>=6
assert (root/'references'/'report-experience.md').exists()
assert (root/'index.html').read_bytes()==(case/'report.html').read_bytes()
with ZipFile(case/'data.xlsx') as workbook:
    assert workbook.testzip() is None
    media=[n for n in workbook.namelist() if n.startswith('xl/media/')]
    assert len(media)==1761, f'Embedded images missing: {len(media)}'
    charts=[n for n in workbook.namelist() if re.fullmatch(r'xl/(?:drawings/)?charts/chart\d+\.xml',n)]
    tables=[n for n in workbook.namelist() if re.fullmatch(r'xl/tables/table\d+\.xml',n)]
    assert len(charts)==4 and len(tables)==22, 'Designed workbook charts/tables missing'
    ns={'s':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
    sheets=ET.fromstring(workbook.read('xl/workbook.xml')).findall('s:sheets/s:sheet',ns)
    names=[sheet.attrib['name'] for sheet in sheets]
    assert len(names)==23 and names[0]=='Decision dashboard'
    assert 'Opportunity score' in names and 'SKU and entry plan' in names
    expected={'Product samples':1761,'Detail fields':1020,'Bullet evidence':5046,'Review evidence':3268,'Acquisition log':1258,'Rank sources':17}
    for sheet_name,count in expected.items():
        index=names.index(sheet_name)+1
        xml=ET.fromstring(workbook.read(f'xl/worksheets/sheet{index}.xml'))
        data_rows=xml.findall('s:sheetData/s:row',ns)
        assert max(int(row.attrib['r']) for row in data_rows)==count+7, sheet_name
        assert xml.find('s:sheetViews/s:sheetView/s:pane',ns) is not None, sheet_name
    xml_names=[n for n in workbook.namelist() if n.endswith('.xml')]
    for name in xml_names:
        data=workbook.read(name)
        assert b'/Users/' + b'cl' not in data and b'sk-' + b'proj-' not in data
subprocess.run([sys.executable,str(root/'scripts'/'package_skill.py')],check=True)
with ZipFile(root/'dist'/'amazon-product-opportunity-analyst-workbuddy.zip') as z:
    assert z.testzip() is None
    assert any(n.endswith('/SKILL.md') for n in z.namelist())
print('Public package checks passed')
