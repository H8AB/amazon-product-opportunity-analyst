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
tables_only = '--tables-only' in sys.argv[3:]
table_values = []
a = json.loads(source.read_text())
try:
    manifest = json.loads((source.parent / 'assets' / 'sample-images.json').read_text())
except FileNotFoundError:
    manifest = {'images': {}, 'samples': [], 'products': {}}
wb = Workbook()
wb.remove(wb.active)

def add_sheet(name, headers, rows, widths=None):
    table_values.append({"name": name, "rows": [headers, *rows]})
    if tables_only:
        return None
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
    for j, header in enumerate(headers,1):
        if header not in ('Product URL','Source page','Image URL','Review URL','Source URL','URL'):
            continue
        for i in range(2,ws.max_row+1):
            cell=ws.cell(i,j)
            value=cell.value
            if not isinstance(value,str):
                continue
            u=urlparse(value)
            if u.scheme=='https' and u.hostname and (u.hostname.startswith('www.amazon.') or u.hostname=='m.media-amazon.com'):
                cell.hyperlink=value
                cell.style='Hyperlink'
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
add_sheet('Overview', ['Marketplace','Currency','Raw cards','Unique products','Local prices','Detail targets','Detail success','Detail coverage','Delivery','Currency check','Purchase labels','Stop reason'],
    [[m.get('market'),m.get('currency'),m.get('rawCount'),m.get('uniqueCount'),m.get('eligiblePriced'),m.get('detailsRequested'),m.get('detailsSucceeded'),completion.get(m.get('market'),{}).get('status','sampled'),m.get('delivery'),m.get('currencyStatus'),m.get('purchaseLabelsObserved'),m.get('stopReason')] for m in summary],
    [16,14,15,19,16,17,17,21,22,22,18,32])
s = a.get('seller') or {}
add_sheet('Conclusions',['Module','Judgment','Evidence'],[[x.get('module'),x.get('judgment'),x.get('evidence')] for x in s.get('conclusions') or []],[22,85,110])
add_sheet('Opportunities',['Priority','Opportunity','Audience','Gap','Suggested price','Difficulty','Risk','Grade','Evidence'],
    [[x.get('order'),x.get('name'),x.get('audience'),x.get('gap'),x.get('price'),x.get('difficulty'),x.get('risk'),x.get('level'),x.get('evidence')] for x in s.get('opportunities') or []],
    [12,38,48,75,35,35,34,20,100])
add_sheet('Market signals',['Rank','Site','Currency','Camera sample','Under 50 reviews','Low-review with label','Share of low-review','Q1 local price','Median local price','Q3 local price','Median reviews','Detail count'],
    [[i,x.get('market'),x.get('currency'),x.get('sample'),x.get('low'),x.get('signal'),x.get('rate'),(x.get('price') or {}).get('q1'),(x.get('price') or {}).get('median'),(x.get('price') or {}).get('q3'),(x.get('price') or {}).get('reviewMedian'),(x.get('price') or {}).get('detailCount')] for i,x in enumerate(s.get('marketCandidates') or [],1)],
    [10,12,14,17,23,23,22,19,22,19,19,17])
add_sheet('Product definition',['Module','Definition','Business reason'],[[x.get('module'),x.get('definition'),x.get('reason')] for x in s.get('definition') or []],[22,100,100])
add_sheet('Competition',['Site','Product type','Sample','Currency','Local prices','Q1','Median','Q3','Reviews median','Under 50 reviews','Purchase labels'],
    [[x.get('market'),x.get('cluster'),x.get('sample'),x.get('currency'),x.get('prices'),x.get('q1'),x.get('median'),x.get('q3'),x.get('reviewMedian'),x.get('under50'),x.get('purchaseLabels')] for x in s.get('competition') or []],
    [12,42,14,15,18,14,14,14,19,22,21])
add_sheet('Price bands',['Site','Currency','Local price band','Products','Comparable price denominator','Purchase labels','Median reviews','Leading type'],
    [[x.get('market'),x.get('currency'),x.get('band'),x.get('count'),x.get('denominator'),x.get('purchaseLabels'),x.get('medianReviews'),x.get('leadingType')] for x in s.get('priceBands') or []],
    [12,14,22,15,29,19,19,45])
add_sheet('Search terms',['Site','Keyword','Exposures','Distinct ASIN','Relevant products','Overlap','Unique to term','Sponsored','Median local price','Currency'],
    [[x.get('market'),x.get('keyword'),x.get('exposures'),x.get('unique'),x.get('relevant'),x.get('overlap'),x.get('exclusive'),x.get('sponsored'),x.get('medianPrice'),x.get('currency')] for x in s.get('keywordRows') or []],
    [12,45,17,20,22,15,21,17,23,16])
add_sheet('Feature claims',['Site','Feature','Listing claims','Listing sample','Detail claims','Detail sample','Status'],
    [[x.get('market'),x.get('feature'),x.get('claims'),x.get('sample'),x.get('detailClaims'),x.get('detailSample'),x.get('status')] for x in s.get('features') or []],
    [12,28,19,19,19,19,28])
add_sheet('Review themes',['Theme','Low-star mentions','Low-star denominator','ASIN count','Action'],
    [[x.get('theme'),x.get('count'),x.get('denominator'),x.get('productCount'),x.get('action')] for x in (s.get('reviewInsights') or {}).get('summary') or []],
    [35,22,25,17,90])
add_sheet('Review evidence',['Site','ASIN','Review ID','Rating','Date text','Verified purchase','Product type','Themes','Low star','Review URL','Artifact ID'],
    [[x.get('market'),x.get('asin'),x.get('id'),x.get('rating'),x.get('dateRaw'),x.get('verifiedPurchase'),x.get('cluster'),x.get('themes'),x.get('lowStar'),x.get('url'),x.get('artifactId')] for x in (s.get('reviewInsights') or {}).get('records') or []],
    [12,19,22,12,42,21,42,55,15,82,42])
add_sheet('Rank sources',['Site','Operation','Status','Observed items','Overlap','Source URL','Artifact ID','Scope'],
    [[x.get('market'),x.get('operation'),x.get('status'),x.get('count'),x.get('overlap'),x.get('url'),x.get('artifactId'),x.get('scope')] for x in s.get('rankComparison') or []],
    [12,27,20,21,17,82,42,50])
add_sheet('Risks',['Risk','Level','Evidence','Action','Owner','Status'],
    [[x.get('risk'),x.get('level'),x.get('evidence'),x.get('mitigation'),x.get('owner'),x.get('status')] for x in s.get('risks') or []],
    [32,15,95,95,25,25])
add_sheet('Go No-Go',['Gate','Decision','Basis'],[[x.get('gate'),x.get('decision'),x.get('basis')] for x in s.get('gates') or []],[26,100,110])
rows = a.get('rows') or []
top = [r for r in rows if r.get('market')=='US' and r.get('cluster')=='Camera / AI camera glasses' and isinstance(r.get('purchaseLowerBound'),(int,float))]
top.sort(key=lambda r:(-r['purchaseLowerBound'],r.get('reviewCount') if isinstance(r.get('reviewCount'),int) else 10**9))
add_sheet('Demand and barriers',['Site','ASIN','Product title','Purchase lower bound','Purchase label','Reviews','Local price','Currency','Product URL'],
    [[r.get('market'),r.get('asin'),r.get('title'),r.get('purchaseLowerBound'),r.get('purchaseRaw'),r.get('reviewCount'),r.get('price'),r.get('currency'),r.get('url')] for r in top[:30]],
    [12,19,90,25,38,14,18,15,80])
sample = add_sheet('Product samples',['Site','ASIN','Image','Title','Type','Search keyword','Page','Position','Price','Price raw','Currency','Local context','Rating','Reviews','Purchase label','Purchase lower bound','Coupon','Sponsored','Brand','Availability','Detail status','Captured UTC','Product URL','Source page','Image URL','Search artifact ID'],
    [[r.get('market'),r.get('asin'),None,r.get('title'),r.get('cluster'),r.get('keyword'),r.get('pageNumber'),r.get('indexInPage'),r.get('price'),r.get('priceRaw'),r.get('currency'),r.get('contextEligible'),r.get('rating'),r.get('reviewCount'),r.get('purchaseRaw'),r.get('purchaseLowerBound'),r.get('coupon'),r.get('sponsored'),r.get('brand'),r.get('availability'),r.get('detailStatus'),r.get('capturedAt'),r.get('url'),r.get('sourceUrl'),r.get('imageUrl'),r.get('artifactId')] for r in rows],
    [12,19,18,85,42,42,12,12,15,18,15,17,14,17,37,23,30,16,30,25,20,30,60,70,70,42])
sample_count = 0
for i, r in enumerate([] if tables_only else rows, 2):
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
    if r.get('url'):
        sample.cell(i,23).hyperlink = r.get('url')
        sample.cell(i,23).style = 'Hyperlink'
add_sheet('Detail fields',['Site','ASIN','Status','Title','Brand','Availability','Bullets','Seller','BSR','Captured UTC','Source artifact ID'],
    [[d.get('market'),d.get('asin'),d.get('status'),(d.get('product') or {}).get('title'),(d.get('product') or {}).get('brand'),(d.get('product') or {}).get('availability'),(d.get('product') or {}).get('bullets'),(d.get('product') or {}).get('seller'),(d.get('product') or {}).get('bestSellerRank'),(d.get('source') or {}).get('capturedAt'),d.get('artifactId')] for d in a.get('details') or []],
    [12,20,18,90,35,30,110,60,60,30,42])
bullet_rows=[]
for d in a.get('details') or []:
    for i,bullet in enumerate((d.get('product') or {}).get('bullets') or [],1):
        bullet_rows.append([d.get('market'),d.get('asin'),i,bullet,(d.get('source') or {}).get('url'),(d.get('source') or {}).get('capturedAt')])
add_sheet('Bullet evidence',['Site','ASIN','Bullet number','Seller claim / bullet','Product URL','Captured UTC'],bullet_rows,[12,19,18,120,75,30])
add_sheet('Acquisition log',['Site','Operation','Status','Products','Captured UTC','URL','Artifact ID'],
    [[x.get('market'),x.get('operation'),x.get('status'),x.get('products'),x.get('capturedAt'),x.get('url'),x.get('artifactId')] for x in a.get('audit') or []],
    [12,20,22,17,30,95,45])
add_sheet('Method',['Item','Definition'],[
    ['Source','Observed Amazon public page snapshots; source artifact IDs identify local capture records, not downloadable raw pages.'],
    ['Capture interval UTC',str(a.get('captureStartedAt'))+' to '+str(a.get('captureFinishedAt'))],
    ['Comparable price','Only a matching marketplace, delivery context and local currency.'],
    ['Purchase label','Visible monthly purchase lower-bound label, not official sales.'],
    ['Reviews','Cumulative visible reviews, not launch date or sales.'],
    ['Coverage','Bounded pages and successful details; check log and stop reasons.'],
    ['Analysis','Seller claims, calculations and analyst judgments must remain distinct.'],
    ['Profit','Excluded from the AI-glasses case at user request.'],
    ['Images','Captured main images are embedded where available; image URLs are also retained in Product samples.'],
], [30,120])
destination.parent.mkdir(parents=True,exist_ok=True)
if tables_only:
    destination.write_text(json.dumps(table_values, ensure_ascii=False))
    print(json.dumps({"tables": len(table_values), "output": str(destination)}))
    sys.exit(0)
wb.save(destination)
print(json.dumps({'xlsx':str(destination),'sheets':len(wb.sheetnames),'sampleImages':sample_count,'records':len(rows),'bulletRows':len(bullet_rows)}))
