"""Read-only public edition checks. Run with python3 -B scripts/check_package.py."""
import math
import re
import struct
import xml.etree.ElementTree as ET
from zipfile import ZipFile
from build_case import CASE,ROOT,read_summary,render

if not __debug__:
    raise RuntimeError('Enable Python assertions when checking this package.')

def check_text(text,where):
    # Scope these patterns to publication files. Generated data and tests have different roles.
    for pattern in (
        r'file:[/]{3}|/(?:Users|home|private/var|var/folders)/|[A-Z]:[\\/]Users[\\/]',
        r'[\w.+-]{1,64}@[\w-]+(?:\.[a-z]{2,})+|[A-Z0-9]{0,4}\(\d{3}\)\s*\d{3}-\d{4}',
        r'\bB0[A-Z0-9]{8}\b|/gp/customer-reviews/|/gp/profile/|/dp/|/ref=|m\.media-amazon\.com',
        r'data:image/|[?&](?:token|signature|session-id|qid|tag)=|https?://[^/ "\n]+@',
        r'BEGIN [A-Z ]*PRIVATE KEY|(?:sk-proj-|ghp_|github_pat_)[A-Za-z0-9_-]{12,}',
    ):
        assert not re.search(pattern,text,re.I),where

a=read_summary()
assert a['format']=='aggregate-only-v1' and len(a['sites'])==9
assert set(p.name for p in CASE.iterdir())=={'analysis.json','data.xlsx','report.html','preview.png','workbook-preview.png'}
assert not any(p.is_symlink() for p in CASE.iterdir())
assert sum(r['pairs'] for r in a['sites'])==1760
assert sum(r['rows'] for r in a['sites'])==1761
assert sum(r['details'] for r in a['sites'])==1005
us=a['US']
for k in ('listings','labelled'):
    assert us['below50'][k]+us['atLeast50'][k]==us['all'][k]==sum(r[k] for r in us['bands'])
assert us['all']==dict(listings=67,labelled=39,medianUSD=66.99)
for doc in (ROOT/'README.md',ROOT/'examples/README.md'):
    text=doc.read_text(encoding='utf8')
    check_text(text,doc.name)
    assert '/releases/download/' not in text
    links={doc.parent/x for x in re.findall(r'\]\((?!https?:)([^)#]+)',text)}
    assert all(p.is_file() for p in links),doc.name
    assert {CASE/'report.html',CASE/'data.xlsx'}<=links
report=(CASE/'report.html').read_text(encoding='utf8')
assert report==render(a)==(ROOT/'index.html').read_text(encoding='utf8')
assert report.count('href="data.xlsx"')==2 and report.count('<svg ')==3
assert all(x in report for x in ('20/42','19/25','28.4 percentage points','1,760','1,005','Skydive 浏览器观察（2026-12-20）'))
assert not re.search(r'<(?:img|iframe|object|embed|link)\b|https?://|url\(',report,re.I)
check_text(report,'HTML')
check_text((CASE/'analysis.json').read_text(),'aggregates')
for png in CASE.glob('*.png'):
    data=png.read_bytes()
    assert data[:8]==b'\x89PNG\r\n\x1a\n'
    pos=8
    while pos<len(data):
        size=struct.unpack('>I',data[pos:pos+4])[0]
        kind=data[pos+4:pos+8]
        assert kind in (b'IHDR',b'IDAT',b'IEND',b'pHYs',b'sRGB',b'sBIT',b'gAMA',b'cHRM',b'PLTE',b'tRNS'),png.name
        pos+=size+12
    assert pos==len(data) and kind==b'IEND'

with ZipFile(CASE/'data.xlsx') as z:
    assert z.testzip() is None and not z.comment
    assert len(z.namelist())==len(set(z.namelist()))
    assert len([n for n in z.namelist() if '/charts/chart' in n])==3
    for part in z.infolist():
        n=part.filename
        assert not part.comment and not part.extra
        assert n.endswith(('.xml','.rels')) and not n.startswith(('/', 'docProps/','customXml/')) and '..' not in n.split('/')
        assert not re.search('externalLinks|comments|connections|vbaProject|embeddings|/media/|persons',n,re.I)
        txt=z.read(n).decode('utf-8-sig')
        check_text(txt,n)
        tree=ET.fromstring(txt)
        assert 'TargetMode="External"' not in txt and 't="e"' not in txt and '#REF!' not in txt
        assert not any(x.get('hidden') in ('1','true') for x in tree.iter())
        if '/charts/chart' in n:assert len(tree.findall('.//{*}f'))>=2
    sheets=ET.fromstring(z.read('xl/workbook.xml')).findall('.//{*}sheet')
    assert [s.get('name') for s in sheets]==['Decision','Prices','Coverage','Evidence']
    assert all(s.get('state','visible')=='visible' for s in sheets)
    expected=[{}, {}, {}, {}]
    def ratio(item):return item['labelled']/item['listings']
    expected[0].update(B8=67,C8=39,D6=20/42,D7=19/25,D8=39/67,B10=(19/25-20/42)*100)
    for i,r in enumerate(us['bands'],6):
        expected[1][f'D{i}']=r['listings']/67
        expected[1][f'F{i}']=ratio(r)
    for i,key in enumerate(['detailOK','withoutTwoAmbiguous','withoutDealBadge'],11):
        expected[1][f'D{i}']=ratio(us[key])
        expected[1][f'F{i}']=us[key]['medianUSD']-us['all']['medianUSD']
    expected[1].update(D25=30,F25=3)
    for i,r in enumerate(a['sites'],6):
        expected[2][f'D{i}']=r['details']/r['pairs']
        expected[2][f'F{i}']=r['rows']-r['pairs']
    expected[2].update(B15=1760,C15=1005,D15=1005/1760,E15=1761,F15=1)
    expected[3].update(F6=184+181-76,F7=123+91-51,D9=714/3268)
    for i,targets in enumerate(expected,1):
        sheet=ET.fromstring(z.read(f'xl/worksheets/sheet{i}.xml'))
        assert sheet.find('.//{*}pane') is not None
        formulas={c.get('r'):c for c in sheet.findall('.//{*}c') if c.find('{*}f') is not None}
        assert formulas.keys()==targets.keys()
        for addr,c in formulas.items():
            assert re.fullmatch(r'[\w!:()+*/.\-]+',c.findtext('{*}f'))
            assert math.isclose(float(c.findtext('{*}v')),targets[addr],abs_tol=1e-9),(i,addr)
print('Public aggregate checks passed. Four sheets, three charts and 46 formula results verified.')
