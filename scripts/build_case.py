#!/usr/bin/env python3
"""Create a public, English, reduced AI-glasses case from a private local analysis JSON."""
import json
import subprocess
import sys
from pathlib import Path

root=Path(__file__).resolve().parents[1]
private=Path(sys.argv[1])
raw=json.loads(private.read_text())
out=root/'examples'/'ai-glasses-case'
out.mkdir(parents=True,exist_ok=True)
domain={'US':'com','CA':'ca','UK':'co.uk','DE':'de','FR':'fr','IT':'it','ES':'es','JP':'co.jp','AU':'com.au'}
by_market={m['market']:m for m in raw['marketSummaries']}
camera=[r for r in raw['rows'] if r['market']=='US' and r['cluster']=='拍摄或AI拍摄眼镜' and r.get('contextEligible')]
camera.sort(key=lambda r:(not bool(r.get('purchaseRaw')),r.get('reviewCount') if isinstance(r.get('reviewCount'),int) else 10**9))
other=[r for r in raw['rows'] if r['market'] in ('UK','JP') and r['cluster']=='拍摄或AI拍摄眼镜' and r.get('contextEligible')]
other.sort(key=lambda r:(r['market'],not bool(r.get('purchaseRaw'))))
chosen=(camera[:12]+other[:6])
rows=[]
for r in chosen:
    market,asin=r['market'],r['asin']
    rows.append({k:r.get(k) for k in ('market','asin','title','price','currency','rating','reviewCount','purchaseRaw','detailStatus','capturedAt') }|{
        'cluster':'Camera smart glasses', 'url':f'https://www.amazon.{domain[market]}/dp/{asin}',
        'artifactId':None, 'imageUrl':(r.get('image') or {}).get('url')})
u=raw['marketBrief']['us']['segments']['camera']
mid=next(x for x in raw['seller']['competition'] if x['market']=='US' and x['cluster']=='拍摄或AI拍摄眼镜')
market_candidates=[]
for x in raw['seller']['marketCandidates']:
    market_candidates.append({k:x.get(k) for k in ('market','sample','low','signal','currency')}|{'price':{'median':x.get('price',{}).get('median')}})
analysis={
 'topic':'AI Glasses: Nine-Market Product Opportunity (November 2026 snapshot)',
 'captureStartedAt':raw['captureStartedAt'],'captureFinishedAt':raw['captureFinishedAt'],
 'evidenceStatus':'observed_reduced_public_case',
 'quality':{k:raw['quality'][k] for k in ('deduplicated','verifiedLocalPriceRecords')},
 'marketSummaries':[{k:m.get(k) for k in ('market','currency','rawCount','uniqueCount','eligiblePriced','detailsSucceeded','delivery','currencyStatus')} for m in raw['marketSummaries']],
 'detailCompletion':raw['detailCompletion'], 'productResearch':{'detailSuccess':raw['productResearch']['detailSuccess']},
 'rows':rows,'details':[],'audit':[],
 'seller':{
   'marketCandidates':market_candidates,
   'conclusions':[
     {'module':'Lead opportunity','judgment':'Prioritize one US everyday recording concept, with a planning price of USD 69.99.','evidence':f"{u['n']} comparable US camera-glasses products; {u['signal']} show a visible monthly purchase label; local median USD {mid['median']:.2f}."},
     {'module':'Entry window','judgment':'Differentiate the recording-to-phone-export experience.','evidence':f"{u['low']} US camera-glasses products have fewer than 50 reviews; {u['lowSignal']} of those show a purchase label. Review count is not product age."},
     {'module':'Market sequence','judgment':'Use the UK for an English-language extension and Japan for a separate localized version; treat AR display as a different product line.','evidence':'Site-specific price, review and product-type samples are separated; see the full local report for detailed source records.'}
   ],
   'definition':[
     {'module':'Buyer job','definition':'Hands-free everyday recording, followed by a straightforward phone export.','reason':'Seller-page claims and review themes highlight the value of a consistent recording and transfer journey.'},
     {'module':'Product planning','definition':'One main SKU at a proposed USD 69.99. Consider 8MP stills and 1080p video as development targets, with a physical recording button and visible indicator.','reason':'These are planning targets based on observed competing claims, not a verified specification of a new product.'},
     {'module':'Upgrade path','definition':'Consider storage, interchangeable lenses and accessories only after the primary experience works.','reason':'Visible, understandable differentiation is preferable to a broad first launch.'}
   ],
   'risks':[
     {'risk':'Recording privacy and claims','level':'High','evidence':'A camera is central to the product proposition.','mitigation':'Use a visible recording indicator and accurate product explanations.'},
     {'risk':'App and transfer experience','level':'High','evidence':'Review themes mention export and application issues.','mitigation':'Test capture-to-export flow and phone compatibility.'},
     {'risk':'Brand and IP terms','level':'High','evidence':'Brand-word eyewear is present in search results.','mitigation':'Review original brand terms, design and listing copy before launch.'}
   ],
   'gates':[
     {'gate':'Project direction','decision':'GO for a product concept and sample testing; no automatic inventory commitment.','basis':'The observed middle-price and low-review signal suggests a testable entry route.'},
     {'gate':'Expand','decision':'Expand after recording, app transfer, claims and support are demonstrated.','basis':'This report observes competitor pages, not the performance of an owned prototype.'},
     {'gate':'Stop','decision':'Stop or revise if core recording/export fails or product claims cannot be supported.','basis':'The proposed differentiation depends on reliable execution.'}
   ],
   'opportunities':[],'competition':[],'keywordRows':[],'reviewInsights':{'summary':[]}
 }
}
(out/'analysis.json').write_text(json.dumps(analysis,ensure_ascii=False,indent=2))
js="import fs from 'node:fs';import {renderPublicReport} from './mcp/src/public-report.mjs';const a=JSON.parse(fs.readFileSync(process.argv[1]));fs.writeFileSync(process.argv[2],renderPublicReport(a));"
subprocess.run(['node','--input-type=module','-e',js,str(out/'analysis.json'),str(out/'report.html')],cwd=root,check=True)
subprocess.run([sys.executable,str(root/'mcp'/'reports'/'workbook.py'),str(out/'analysis.json'),str(out/'data.xlsx')],check=True)
print(out)
