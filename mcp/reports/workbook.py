#!/usr/bin/env python3
"""Portable workbook export for the public MCP; requires openpyxl and Pillow."""
import base64
import io
import json
import sys
from urllib.parse import urlparse
from pathlib import Path
from openpyxl import Workbook
from openpyxl.drawing.image import Image
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

source, destination = map(Path, sys.argv[1:3])
a = json.loads(source.read_text())
try:
    manifest = json.loads((source.parent / 'assets' / 'sample-images.json').read_text())
except FileNotFoundError:
    manifest = {'images': {}, 'samples': [], 'products': {}}
wb = Workbook()
wb.remove(wb.active)

def add_sheet(name, headers, rows, widths=None):
    ws = wb.create_sheet(name)
    ws.append(headers)
    for row in rows:
        values=[]
        for v in row:
            value=json.dumps(v, ensure_ascii=False) if isinstance(v, (dict, list)) else v
            if isinstance(value,str) and value.startswith(('=','+','-','@')):
                value="'"+value
            values.append(value)
        ws.append(values)
    ws.freeze_panes = 'A2'
    ws.auto_filter.ref = ws.dimensions
    for cell in ws[1]:
        cell.fill = PatternFill('solid', fgColor='24485B')
        cell.font = Font(color='FFFFFF', bold=True)
        cell.alignment = Alignment(vertical='center', wrap_text=True)
    ws.row_dimensions[1].height = 35
    for j, width in enumerate(widths or [22] * len(headers), 1):
        ws.column_dimensions[get_column_letter(j)].width = width
    return ws

summary = a.get('marketSummaries') or []
completion = {x['market']: x for x in a.get('detailCompletion') or []}
add_sheet('Overview', ['Marketplace','Currency','Raw cards','Unique products','Local prices','Detail success','Detail coverage','Delivery','Currency check'],
    [[m.get('market'),m.get('currency'),m.get('rawCount'),m.get('uniqueCount'),m.get('eligiblePriced'),m.get('detailsSucceeded'),completion.get(m.get('market'),{}).get('status','sampled'),m.get('delivery'),m.get('currencyStatus')] for m in summary],
    [16,14,15,19,16,17,21,22,22])
s = a.get('seller') or {}
add_sheet('Conclusions',['Module','Judgment','Evidence'],[[x.get('module'),x.get('judgment'),x.get('evidence')] for x in s.get('conclusions') or []],[22,85,110])
add_sheet('Opportunities',['Priority','Opportunity','Audience','Gap','Suggested price','Difficulty','Risk','Grade','Evidence'],
    [[x.get('order'),x.get('name'),x.get('audience'),x.get('gap'),x.get('price'),x.get('difficulty'),x.get('risk'),x.get('level'),x.get('evidence')] for x in s.get('opportunities') or []],
    [12,38,48,75,35,35,34,20,100])
add_sheet('Product definition',['Module','Definition','Business reason'],[[x.get('module'),x.get('definition'),x.get('reason')] for x in s.get('definition') or []],[22,100,100])
add_sheet('Competition',['Site','Product type','Sample','Currency','Local prices','Q1','Median','Q3','Reviews median','Under 50 reviews','Purchase labels'],
    [[x.get('market'),x.get('cluster'),x.get('sample'),x.get('currency'),x.get('prices'),x.get('q1'),x.get('median'),x.get('q3'),x.get('reviewMedian'),x.get('under50'),x.get('purchaseLabels')] for x in s.get('competition') or []],
    [12,42,14,15,18,14,14,14,19,22,21])
add_sheet('Search terms',['Site','Keyword','Exposures','Distinct ASIN','Relevant products','Overlap','Unique to term','Sponsored','Median local price','Currency'],
    [[x.get('market'),x.get('keyword'),x.get('exposures'),x.get('unique'),x.get('relevant'),x.get('overlap'),x.get('exclusive'),x.get('sponsored'),x.get('medianPrice'),x.get('currency')] for x in s.get('keywordRows') or []],
    [12,45,17,20,22,15,21,17,23,16])
add_sheet('Review themes',['Theme','Low-star mentions','Low-star denominator','ASIN count','Action'],
    [[x.get('theme'),x.get('count'),x.get('denominator'),x.get('productCount'),x.get('action')] for x in (s.get('reviewInsights') or {}).get('summary') or []],
    [35,22,25,17,90])
add_sheet('Risks',['Risk','Level','Evidence','Action','Owner','Status'],
    [[x.get('risk'),x.get('level'),x.get('evidence'),x.get('mitigation'),x.get('owner'),x.get('status')] for x in s.get('risks') or []],
    [32,15,95,95,25,25])
add_sheet('Go No-Go',['Gate','Decision','Basis'],[[x.get('gate'),x.get('decision'),x.get('basis')] for x in s.get('gates') or []],[26,100,110])
rows = a.get('rows') or []
sample = add_sheet('Product samples',['Site','ASIN','Image','Title','Type','Price','Currency','Rating','Reviews','Purchase label','Coupon','Sponsored','Detail status','Search captured UTC','Product URL','Source artifact ID'],
    [[r.get('market'),r.get('asin'),None,r.get('title'),r.get('cluster'),r.get('price'),r.get('currency'),r.get('rating'),r.get('reviewCount'),r.get('purchaseRaw'),r.get('coupon'),r.get('sponsored'),r.get('detailStatus'),r.get('capturedAt'),r.get('url'),r.get('artifactId')] for r in rows],
    [12,19,18,85,35,15,15,14,17,37,30,16,20,30,90,42])
sample_count = 0
for i, r in enumerate(rows, 2):
    image_id = (manifest.get('samples') or [])[i-2] if i-2 < len(manifest.get('samples') or []) else manifest.get('products',{}).get(f"{r.get('market')}:{r.get('asin')}")
    item = manifest.get('images',{}).get(image_id)
    if item:
        try:
            raw = base64.b64decode(item['data'].split(',',1)[1])
            im = Image(io.BytesIO(raw))
            ratio = min(95/max(im.width,1),75/max(im.height,1),1)
            im.width, im.height = int(im.width*ratio), int(im.height*ratio)
            sample.add_image(im, f'C{i}')
            sample_count += 1
        except Exception:
            sample.cell(i,3,'Image unavailable')
    else:
        image_url=r.get('imageUrl')
        parsed=urlparse(image_url or '')
        if parsed.scheme=='https' and parsed.hostname=='m.media-amazon.com' and '"' not in image_url:
            sample.cell(i,3,f'=IMAGE("{image_url}")')
        else:
            sample.cell(i,3,'Image unavailable')
    sample.row_dimensions[i].height = 62
    sample.cell(i,15).hyperlink = r.get('url')
    sample.cell(i,15).style = 'Hyperlink'
add_sheet('Detail fields',['Site','ASIN','Status','Title','Brand','Availability','Bullets','Seller','BSR','Captured UTC','Source artifact ID'],
    [[d.get('market'),d.get('asin'),d.get('status'),(d.get('product') or {}).get('title'),(d.get('product') or {}).get('brand'),(d.get('product') or {}).get('availability'),(d.get('product') or {}).get('bullets'),(d.get('product') or {}).get('seller'),(d.get('product') or {}).get('bestSellerRank'),(d.get('source') or {}).get('capturedAt'),d.get('artifactId')] for d in a.get('details') or []],
    [12,20,18,90,35,30,110,60,60,30,42])
add_sheet('Acquisition log',['Site','Operation','Status','Products','Captured UTC','URL','Artifact ID'],
    [[x.get('market'),x.get('operation'),x.get('status'),x.get('products'),x.get('capturedAt'),x.get('url'),x.get('artifactId')] for x in a.get('audit') or []],
    [12,20,22,17,30,95,45])
add_sheet('Method',['Item','Definition'],[
    ['Source','Observed Amazon public page snapshots; original artifact IDs retained locally.'],
    ['Capture interval UTC',str(a.get('captureStartedAt'))+' to '+str(a.get('captureFinishedAt'))],
    ['Comparable price','Only a matching marketplace, delivery context and local currency.'],
    ['Purchase label','Visible monthly purchase lower-bound label, not official sales.'],
    ['Reviews','Cumulative visible reviews, not launch date or sales.'],
    ['Coverage','Bounded pages and successful details; check log and stop reasons.'],
    ['Analysis','Seller claims, calculations and analyst judgments must remain distinct.'],
], [30,120])
destination.parent.mkdir(parents=True,exist_ok=True)
wb.save(destination)
print(json.dumps({'xlsx':str(destination),'sheets':len(wb.sheetnames),'sampleImages':sample_count,'records':len(rows)}))
