#!/usr/bin/env python3
"""Build the complete English AI-glasses case from the private 2026 snapshot.

The public JSON contains normalized observations, not raw page bodies or sessions.
"""
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path
from urllib.parse import parse_qs, urlencode, urlparse, urlunparse

ROOT = Path(__file__).resolve().parents[1]
if not os.environ.get('ARTIFACT_WORKSPACE'):
    raise SystemExit('Set ARTIFACT_WORKSPACE to the host-provided artifact-tool workspace before rebuilding this designed case workbook. See examples/README.md.')
PRIVATE = Path(sys.argv[1]).resolve()
RAW = json.loads(PRIVATE.read_text())
OUT = ROOT / 'examples' / 'ai-glasses-case'
OUT.mkdir(parents=True, exist_ok=True)
DOMAIN = {'US':'com','CA':'ca','UK':'co.uk','DE':'de','FR':'fr','IT':'it','ES':'es','JP':'co.jp','AU':'com.au'}
CLUSTER = {'拍摄或AI拍摄眼镜':'Camera / AI camera glasses','AR显示眼镜':'AR display glasses','AI助手或翻译眼镜':'AI assistant / translation glasses','Meta/Ray-Ban/Oakley 品牌词眼镜':'Meta / Ray-Ban / Oakley brand-term listings','其他或待分类':'Other / unclassified','音频眼镜':'Audio glasses','配件':'Accessories'}
FEATURE = {'AI助手':'AI assistant','开放式音频':'Open-ear audio','拍摄':'Camera / recording','显示':'Display','翻译':'Translation','防水':'Water resistance'}
THEMES = [
    ('Recording and files','Test actual video parameters, stability and export success'),
    ('Connection and app','Test pairing, account, permissions, subscriptions and export flow'),
    ('Audio and calls','Test sound leakage, wind noise and intelligibility'),
    ('Support and durability','Test battery cycling, hinge reliability and support response'),
    ('Fit and structure','Test nose bridge, temples, head sizes and extended wear'),
    ('Display and compatibility','Test clarity and supported phone/device models'),
    ('Battery and charging','Measure real use duration, charge cycles and low-battery behavior'),
    ('Translation and language','Test language pairs and latency in controlled noise scenes'),
]

def canonical(market, asin):
    return f'https://www.amazon.{DOMAIN[market]}/dp/{asin}'

def public_url(value):
    """Retain source route and search term, dropping tracking and private parameters."""
    try:
        u = urlparse(value or '')
        if u.scheme != 'https' or not u.hostname or not u.hostname.startswith('www.amazon.'):
            return None
        if '/dp/' in u.path:
            asin = u.path.split('/dp/',1)[1].split('/')[0]
            return canonical(next(k for k,v in DOMAIN.items() if u.hostname == 'www.amazon.'+v), asin)
        if u.path == '/s':
            q = parse_qs(u.query)
            safe = {k:q[k][0] for k in ('k','page') if k in q}
            return urlunparse(('https',u.hostname,'/s','',urlencode(safe),'',))
        return urlunparse(('https',u.hostname,u.path,'','',''))
    except (ValueError, StopIteration):
        return None

rows=[]
for r in RAW['rows']:
    market, asin = r['market'], r['asin']
    rows.append({
        'market':market,'asin':asin,'title':r.get('title'),'cluster':CLUSTER.get(r.get('cluster'),r.get('cluster')),
        'classificationBasis':r.get('classificationBasis'),'keyword':r.get('keyword'),'pageNumber':r.get('pageNumber'),
        'indexInPage':r.get('indexInPage'),'price':r.get('price'),'priceRaw':r.get('priceRaw'),
        'currency':r.get('currency'),'contextEligible':r.get('contextEligible'),'postal':r.get('postal'),
        'delivery':r.get('delivery'),'rating':r.get('rating'),'reviewCount':r.get('reviewCount'),
        'purchaseRaw':r.get('purchaseRaw'),'purchaseLowerBound':r.get('purchaseLowerBound'),
        'sponsored':r.get('sponsored'),'coupon':r.get('coupon'),'badges':r.get('badges'),
        'brand':r.get('brand'),'availability':r.get('availability'),'bsr':r.get('bsr'),
        'seller':r.get('seller'),'shipping':r.get('shipping'),'features':r.get('features'),
        'detailStatus':r.get('detailStatus'),'capturedAt':r.get('capturedAt'),
        'detailCapturedAt':r.get('detailCapturedAt'),'url':canonical(market,asin),
        'sourceUrl':public_url(r.get('sourceUrl')),'artifactId':r.get('artifactId'),
        'detailArtifactId':r.get('detailArtifactId'),
        'imageUrl':(r.get('image') or {}).get('url'),
    })

details=[]
for d in RAW['details']:
    p=d.get('product') or {}
    src=d.get('source') or {}
    details.append({
        'market':d.get('market'),'asin':d.get('asin'),'status':d.get('status'),
        'artifactId':d.get('artifactId'),
        'source':{'url':public_url(src.get('url')),'capturedAt':src.get('capturedAt'),
                  'contextEligible':(src.get('contextValidation') or {}).get('eligibleForLocalComparison')},
        'product':{k:p.get(k) for k in ('title','brand','availability','bullets','bestSellerRank','seller','shipping','coupon','rating','ratingCountRaw','boughtRecentlyRaw','specifications')},
    })

def market_candidate(x):
    p=x.get('price') or {}
    return {k:x.get(k) for k in ('market','sample','low','signal','rate','currency')} | {
        'price':{k:p.get(k) for k in ('q1','median','q3','reviewMedian','under50','purchaseLabels','detailCount')}}

competition=[]
for x in RAW['seller']['competition']:
    competition.append({k:x.get(k) for k in ('market','sample','prices','currency','q1','median','q3','reviewKnown','reviewMedian','under50','over1000','ratingMedian','purchaseLabels','detailCount')} | {'cluster':CLUSTER.get(x.get('cluster'),x.get('cluster'))})
keywords=[]
for x in RAW['seller']['keywordRows']:
    keywords.append({k:x.get(k) for k in ('market','keyword','exposures','unique','relevant','overlap','exclusive','sponsored','priced','medianPrice','currency','purchaseLabels')} | {'leadingType':CLUSTER.get(x.get('leadingType'),x.get('leadingType'))})
bands=[]
for x in RAW['seller']['priceBands']:
    band=(x.get('band') or '').replace('–以上','+')
    bands.append({k:x.get(k) for k in ('market','currency','count','denominator','purchaseLabels','medianReviews')} | {'band':band,'leadingType':CLUSTER.get(x.get('leadingType'),x.get('leadingType'))})
features=[]
for x in RAW['seller']['features']:
    features.append({k:x.get(k) for k in ('market','claims','sample','detailClaims','detailSample','status')} | {'feature':FEATURE.get(x.get('feature'),x.get('feature'))})
review_summary=[]
for x,(theme,action) in zip(RAW['seller']['reviewInsights']['summary'],THEMES):
    review_summary.append({'theme':theme,'count':x['count'],'denominator':x['denominator'],'productCount':x['productCount'],'action':action})
review_theme_map={x['theme']:english for x,(english,_) in zip(RAW['seller']['reviewInsights']['summary'],THEMES)}
review_records=[]
for r in RAW['seller']['reviewInsights']['records']:
    review_records.append({k:r.get(k) for k in ('id','market','asin','rating','dateRaw','verifiedPurchase','variationRaw','artifactId','scope','lowStar')} | {
        'cluster':CLUSTER.get(r.get('cluster'),r.get('cluster')),
        'themes':[review_theme_map.get(x,x) for x in r.get('themes') or []],
        'url':public_url(r.get('url')),
    })
rank_comparison=[]
for r in RAW['seller']['rankComparison']:
    rank_comparison.append({k:r.get(k) for k in ('market','operation','status','count','overlap','artifactId','scope')} | {'url':public_url(r.get('url'))})

us_camera=next(x for x in competition if x['market']=='US' and x['cluster']=='Camera / AI camera glasses')
us_band=[x for x in bands if x['market']=='US' and x['band']=='60–<100']
us_band_count=us_band[0]['count'] if us_band else None
seller={
 'executive':'Prioritize one US everyday camera-glasses concept at a proposed USD 69.99, then assess UK extension and a localized Japan version.',
 'marketCandidates':[market_candidate(x) for x in RAW['seller']['marketCandidates']],
 'conclusions':[
  {'module':'Lead opportunity','judgment':'US everyday recording and phone export is the clearest first product direction.','evidence':f"US camera-glasses sample: {us_camera['sample']} products, median USD {us_camera['median']:.2f}; {us_camera['purchaseLabels']} have a visible purchase label."},
  {'module':'Entry window','judgment':'Position the offer around a clear capture-to-phone experience.','evidence':f"{us_camera['under50']} of {us_camera['sample']} US camera-glasses listings have under 50 reviews; 20 of those show a purchase label. Reviews are cumulative, not listing age."},
  {'module':'Price structure','judgment':'Use USD 69.99 as a planning price within the observed US middle band.','evidence':f"The comparable US camera-glasses median is USD {us_camera['median']:.2f}; {us_band_count} relevant listings fall in the USD 60–<100 band."},
  {'module':'Buyer friction','judgment':'Demonstrate recording and phone export as one complete journey.','evidence':'Among 714 unique low-star reviews, 184 mention recording/files and 181 mention connection/app topics; mentions are themes, not proven causal defects.'},
  {'module':'Second market','judgment':'Evaluate a UK version after the core product journey is stable.','evidence':'UK camera-glasses sample: 67 listings; local median GBP 61.16. Treat UK delivery, currency, packaging and support independently.'},
  {'module':'Japan','judgment':'Assess a localized version with Japanese onboarding and compatibility content.','evidence':'Japan camera-glasses sample: 104 listings, local median JPY 9,879; Japanese-language support is a product/content requirement.'},
  {'module':'Scope','judgment':'Treat AR display glasses as a separate product line.','evidence':'The observed catalog contains 327 AR-display records; a camera-glasses offer addresses a different buyer job and price structure.'},
 ],
 'opportunities':[
  {'order':1,'name':'US everyday camera glasses','audience':'Travel, pet walking and everyday POV recording','gap':'Make capture and phone export simple, visible and reliable','price':'USD 69.99 proposed; planning range USD 59.99–89.99','difficulty':'Medium-high','risk':'High: app, claims and privacy','level':'A · lead','evidence':'67 US camera-glasses listings; 20 low-review listings with purchase labels; 39 purchase labels overall','examples':'US:B0GJ5LD7QL; US:B0HMWMSGWR; US:B0HBX1GSCS'},
  {'order':2,'name':'UK extension of camera platform','audience':'UK everyday recording buyers','gap':'Localize packaging, support and product version explanation','price':'GBP 59.99 proposed; planning range GBP 50–80','difficulty':'Medium','risk':'Medium-high','level':'B · follow-on','evidence':'67 UK camera-glasses listings; local median GBP 61.16','examples':'UK:B0HK7N3XSR; UK:B0HCHX38FV; UK:B0HL3H4LYF'},
  {'order':3,'name':'Japan localized camera glasses','audience':'Buyers who need straightforward setup and phone compatibility','gap':'Japanese visual onboarding and clear phone export path','price':'JPY 9,980 proposed','difficulty':'Medium-high','risk':'Medium-high','level':'B · localized','evidence':'104 Japan camera-glasses listings; local median JPY 9,879','examples':'JP:B0H6Z9XPRH; JP:B0HM6CVH8T; JP:B0HHH8BCVF'},
  {'order':4,'name':'AR display research track','audience':'Display and productivity buyers','gap':'Requires a distinct product and validation plan','price':'No price recommendation','difficulty':'High','risk':'High','level':'Separate track','evidence':'327 AR-display catalog records across the nine-site sample','examples':''},
 ],
 'definition':[
  {'module':'Buyer job','definition':'Hands-free everyday recording followed by straightforward phone export.','reason':'Catalog claims and low-star review themes support treating the whole journey as the offer.'},
  {'module':'Core SKU','definition':'One camera-glasses model at a proposed USD 69.99 US planning price.','reason':'A single initial configuration makes the message and user experience clear.'},
  {'module':'Capture controls','definition':'Physical recording button and visible indicator; explain when recording starts/stops.','reason':'The product depends on trust and simple operation.'},
  {'module':'Camera target','definition':'Consider 8MP stills and 1080p video as development targets, subject to prototype testing.','reason':'These are competing seller claims and planning targets, not verified performance.'},
  {'module':'Phone journey','definition':'Show pairing, permissions, export, saved-file location and supported phones.','reason':'Recording/files and app/connection are frequent low-star review themes.'},
  {'module':'Follow-on SKU','definition':'Assess storage, lens and accessory variants after the core experience works.','reason':'Maintain a focused first launch and avoid confusing version claims.'},
 ],
 'risks':[
  {'risk':'Recording privacy','level':'High','evidence':'Camera use is central to the buyer proposition.','mitigation':'Visible recording indicator, clear setup and use guidance.'},
  {'risk':'App and export flow','level':'High','evidence':'184 low-star reviews mention recording/files; 181 mention connection/app topics.','mitigation':'Test capture, transfer, phone compatibility and failure recovery.'},
  {'risk':'Claims versus experience','level':'High','evidence':'Seller pages make camera, AI and translation claims with uneven evidence.','mitigation':'Use verified prototype specs and realistic demo media.'},
  {'risk':'Brand and IP terms','level':'High','evidence':'147 listings use Meta/Ray-Ban/Oakley brand terms in the observed catalog.','mitigation':'Review names, design and listing language before launch.'},
  {'risk':'Durability and support','level':'Medium','evidence':'115 low-star reviews mention support/durability themes.','mitigation':'Test hinges, charging and support response before scaling.'},
 ],
 'gates':[
  {'gate':'Concept','decision':'GO for a US concept and sample testing.','basis':'Observed price, low-review and purchase-label pattern supports a testable proposition.'},
  {'gate':'Launch','decision':'Proceed after the capture-to-export journey and claims are demonstrated.','basis':'The differentiation depends on reliable execution and clear user guidance.'},
  {'gate':'Expansion','decision':'Evaluate UK, then a separately localized Japan version.','basis':'Each site has its own currency, delivery context and product communication.'},
  {'gate':'Stop / revise','decision':'Revise if recording/export or core product claims fail testing.','basis':'The proposed value rests on these functions.'},
 ],
 'competition':competition,'keywordRows':keywords,'priceBands':bands,'features':features,
 'reviewInsights':{'summary':review_summary,'records':review_records,'unique':RAW['seller']['reviewInsights']['unique'],'lowStar':RAW['seller']['reviewInsights']['lowStar']},
 'rankComparison':rank_comparison,
}
analysis={
 'schemaVersion':'3.1.0-public-case','topic':'AI Glasses · Nine-Market Product Opportunity','captureStartedAt':RAW['captureStartedAt'],
 'captureFinishedAt':RAW['captureFinishedAt'],'evidenceStatus':'observed_complete_normalized_public_case',
 'quality':{k:RAW['quality'][k] for k in ('raw','deduplicated','duplicatesRetainedInRaw','verifiedLocalPriceRecords','failedPages')},
 'marketSummaries':[{k:m.get(k) for k in ('market','currency','keyword','postal','delivery','currencyStatus','rawCount','uniqueCount','classifiedCount','eligiblePriced','detailsRequested','detailsSucceeded','clusterCounts','medianReviewCount','purchaseLabelsObserved','stopReason')} for m in RAW['marketSummaries']],
 'detailCompletion':RAW['detailCompletion'],'productResearch':{'detailSuccess':RAW['productResearch']['detailSuccess'],'detailTarget':RAW['productResearch']['detailTarget']},
 'rows':rows,'details':details,'audit':[
   {k:d.get(k) for k in ('market','operation','status','products','capturedAt','artifactId')} | {'url':public_url(d.get('url'))} for d in RAW['audit']],
 'seller':seller,
 'methodology':['Observed Amazon public-page snapshots from 21–22 November 2026.','Market, delivery and currency are validated per site.','Monthly purchase labels are lower-bound visible signals, not exact sales.','Reviews are cumulative, not launch age.','Price medians are within one marketplace and currency.','Product specifications in listings are seller claims.','Profit modeling is excluded from this case.'],
}
(OUT/'analysis.json').write_text(json.dumps(analysis,ensure_ascii=False,separators=(',',':')))

# The original snapshot contains 1,761 captured main images. Use it only during
# export, then remove the temporary manifest from the public source tree.
assets=OUT/'assets'
assets.mkdir(exist_ok=True)
try:
    shutil.copyfile(PRIVATE.parent/'assets'/'sample-images.json',assets/'sample-images.json')
    build = ROOT/'dist'/'case-build'
    build.mkdir(parents=True, exist_ok=True)
    tables = build/'tables.json'
    subprocess.run([sys.executable,str(ROOT/'mcp'/'reports'/'workbook.py'),str(OUT/'analysis.json'),str(tables),'--tables-only'],check=True)
    subprocess.run([os.environ.get('ARTIFACT_NODE','node'),str(ROOT/'scripts'/'design_case_workbook.mjs'),str(OUT/'analysis.json'),str(tables),str(assets/'sample-images.json'),str(build/'data.xlsx')],check=True)
    shutil.copyfile(build/'data.xlsx', OUT/'data.xlsx')
    subprocess.run([sys.executable,str(ROOT/'scripts'/'build_case_report.py'),str(OUT/'analysis.json'),str(assets/'sample-images.json'),str(OUT/'report.html')],check=True)
finally:
    shutil.rmtree(assets)
(ROOT/'index.html').write_bytes((OUT/'report.html').read_bytes())
print(json.dumps({'rows':len(rows),'details':len(details),'audit':len(analysis['audit']),'output':str(OUT)}))
