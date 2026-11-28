#!/usr/bin/env python3
"""Build a standalone, English AI-glasses opportunity report from normalized data."""
import html
import json
import sys
from collections import Counter
from pathlib import Path
from case_charts import build_charts
from case_layout import readable_case

source, manifest_path, destination = map(Path, sys.argv[1:4])
a = json.loads(source.read_text())
manifest = json.loads(manifest_path.read_text())
s = a['seller']
H = lambda x: html.escape(str(x if x is not None else '—'), quote=True)
F = lambda x: f'{x:,.0f}' if isinstance(x,(int,float)) else '—'
P = lambda x: f'{x:,.2f}' if isinstance(x,(int,float)) else '—'
US = [r for r in a['rows'] if r['market']=='US' and r['cluster']=='Camera / AI camera glasses' and r.get('contextEligible')]
us_med = next(x for x in s['competition'] if x['market']=='US' and x['cluster']=='Camera / AI camera glasses')
site_order = ['US','UK','JP','CA','DE','FR','IT','ES','AU']
market = {x['market']:x for x in a['marketSummaries']}
candidate = {x['market']:x for x in s['marketCandidates']}
chart_gallery = build_charts(a)

def data_table(headers, rows, cls=''):
    body = ''.join('<tr>'+''.join(f'<td>{c}</td>' for c in row)+'</tr>' for row in rows)
    return f'<div class="table-wrap {cls}"><table><thead><tr>'+''.join(f'<th>{H(h)}</th>' for h in headers)+f'</tr></thead><tbody>{body}</tbody></table></div>'

def mini_bar(value, maximum, label=''):
    pct = max(0,min(100,(value or 0)/maximum*100)) if maximum else 0
    return f'<div class="bar-line"><span class="bar-track"><i style="width:{pct:.1f}%"></i></span><b>{F(value)}</b>{f"<small>{H(label)}</small>" if label else ""}</div>'

def site_rows():
    out=[]
    for site in site_order:
        m=market[site];c=candidate.get(site,{})
        camera=next((x for x in s['competition'] if x['market']==site and x['cluster']=='Camera / AI camera glasses'),{})
        out.append([f'<b>{H(site)}</b>',H(m['currency']),F(m['uniqueCount']),F(m['eligiblePriced']),F(m['detailsSucceeded']),F(camera.get('sample')),F(c.get('signal')),
                    f"{H(m['currency'])} {P((c.get('price') or {}).get('median'))}",H(m.get('delivery'))])
    return out

def opportunity_cards():
    icons=['01','02','03','04']
    return ''.join(f'<article class="opp"><div class="eyebrow">PRIORITY {icons[i]} · {H(x["level"])}</div><h3>{H(x["name"])}</h3><p>{H(x["gap"])}</p><dl><div><dt>Buyer</dt><dd>{H(x["audience"])}</dd></div><div><dt>Planning price</dt><dd>{H(x["price"])}</dd></div><div><dt>Evidence</dt><dd>{H(x["evidence"])}</dd></div></dl></article>' for i,x in enumerate(s['opportunities']))

def chosen_samples():
    per_site={'US':20,'UK':12,'JP':12,'CA':8,'DE':8,'FR':8,'IT':8,'ES':8,'AU':8}
    out=[]
    for site in site_order:
        pool=[r for r in a['rows'] if r['market']==site and r['cluster']=='Camera / AI camera glasses']
        pool.sort(key=lambda r:(not bool(r.get('purchaseRaw')),r.get('reviewCount') if isinstance(r.get('reviewCount'),int) else 10**9,r['asin']))
        out.extend(pool[:per_site[site]])
    return out

samples=chosen_samples()
sample_rows=[]
for r in samples:
    key=f"{r['market']}:{r['asin']}"
    image_id=manifest.get('products',{}).get(key)
    im=manifest.get('images',{}).get(image_id,{})
    image=im.get('data') or r.get('imageUrl')
    img=f'<img loading="lazy" src="{H(image)}" alt="Product image for {H(r["asin"])}">' if image else '<span class="no-image">No image</span>'
    source_link=f'<a href="{H(r["url"])}" target="_blank" rel="noopener noreferrer">{H(r["asin"])}</a>'
    sample_rows.append(f'<tr data-site="{H(r["market"])}" data-type="{H(r["cluster"])}"><td><b>{H(r["market"])}</b></td><td>{img}</td><td class="product"><b>{source_link}</b><span>{H(r["title"])}</span></td><td>{H(r["cluster"])}</td><td>{H(r["currency"])} {P(r.get("price"))}</td><td>{F(r.get("reviewCount"))}</td><td>{H(r.get("purchaseRaw"))}</td><td>{H(r.get("capturedAt","")[:10])}</td></tr>')

us_bands=[x for x in s['priceBands'] if x['market']=='US']
us_keywords=[x for x in s['keywordRows'] if x['market']=='US']
us_comp=[x for x in s['competition'] if x['market']=='US']
review=s['reviewInsights']['summary']
max_band=max([x.get('count') or 0 for x in us_bands] or [0])
max_theme=max([x.get('count') or 0 for x in review] or [0])

price_section=data_table(['US local price band','Products','Purchase labels','Leading product type'],[[H(x['band']),mini_bar(x['count'],max_band),F(x['purchaseLabels']),H(x['leadingType'])] for x in us_bands])
comp_section=data_table(['US product type','Sample','Median price','Median reviews','Under 50 reviews','Purchase labels'],[[H(x['cluster']),F(x['sample']),f"USD {P(x['median'])}",F(x['reviewMedian']),F(x['under50']),F(x['purchaseLabels'])] for x in us_comp])
keyword_section=data_table(['US keyword','Distinct ASIN','Overlap','Sponsored','Median price','Purchase labels'],[[H(x['keyword']),F(x['unique']),F(x['overlap']),F(x['sponsored']),f"USD {P(x['medianPrice'])}",F(x['purchaseLabels'])] for x in us_keywords])
review_section=data_table(['Low-star review theme','Mentions / 714','Products','Product action'],[[H(x['theme']),mini_bar(x['count'],max_theme),F(x['productCount']),H(x['action'])] for x in review])
definition=data_table(['Module','Product direction','Reason'],[[H(x['module']),H(x['definition']),H(x['reason'])] for x in s['definition']])
risk=data_table(['Risk','Level','Observed basis','Control'],[[H(x['risk']),H(x['level']),H(x['evidence']),H(x['mitigation'])] for x in s['risks']])
gates=data_table(['Gate','Decision','Basis'],[[H(x['gate']),H(x['decision']),H(x['basis'])] for x in s['gates']])

layers=[
 ('01','Demand','The observable signal is strongest for US everyday camera glasses.','67 comparable US camera-glasses listings; 39 have a visible monthly purchase label.','Build the first test around hands-free capture and phone export.'),
 ('02','Search','Camera-specific terms reveal a different shelf from broad AI glasses.','US search pools include “AI smart glasses,” “camera glasses” and other local terms; the workbook shows unique ASIN, overlap and ad exposure per term.','Use camera intent in listing language and compare against adjacent AI/translation listings.'),
 ('03','Competition','An entry window exists within the sampled US camera shelf, while incumbents remain visible.','42 of 67 US camera listings have fewer than 50 reviews; 20 of those display a purchase label. Median local price is USD 66.99.','Lead with a demonstrable capture-to-export experience rather than a long feature list.'),
 ('04','Product upgrade','Files and connection deserve product-level attention.','Among 714 unique low-star reviews, recording/files appears in 184 and connection/app in 181; topic mentions do not prove root cause.','Test a complete recording, transfer and saved-file journey on supported phones.'),
 ('05','SKU','One clear camera SKU should lead the launch concept.','The US middle-price shelf contains a substantial camera-glasses set; the proposed USD 69.99 sits near the observed median.','Start with one core configuration and postpone lens/storage variants.'),
 ('06','Execution','Make the product proof visible in the detail page and support flow.','Camera claims, app steps, privacy indicators and support expectations appear across product pages and reviews.','Show real capture/export footage, supported phones, setup steps and accurate claims.'),
]
layer_html=''.join(f'<article class="layer"><span>{n}</span><div><h3>{H(name)}</h3><p><b>Judgment</b> {H(judgment)}</p><p><b>Evidence</b> {H(evidence)}</p><p><b>Action</b> {H(action)}</p></div></article>' for n,name,judgment,evidence,action in layers)

page=f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: https://m.media-amazon.com; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'">
<title>AI Glasses · Nine-Market Product Opportunity | November 2026</title>
<style>
:root{{--ink:#172d37;--deep:#123e4d;--teal:#007e82;--warm:#f3aa62;--paper:#f3f7f7;--line:#d8e4e4;--muted:#5b7077}}
*{{box-sizing:border-box}}html{{scroll-behavior:smooth}}body{{margin:0;background:var(--paper);color:var(--ink);font:15px/1.65 system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}}a{{color:#006f77}}.wrap{{max-width:1250px;margin:auto;padding:0 28px}}.hero{{background:linear-gradient(120deg,#0b3444,#12636a);color:#fff;padding:48px 0 44px}}.hero h1{{font-size:clamp(38px,5.5vw,67px);line-height:1.06;letter-spacing:-.04em;max-width:950px;margin:18px 0}}.hero p{{font-size:19px;max-width:900px;color:#e4f1ef}}.eyebrow{{font-size:11px;font-weight:800;letter-spacing:.15em;text-transform:uppercase;color:#8edbd6}}.hero-meta{{display:flex;gap:12px;flex-wrap:wrap;margin:27px 0}}.pill{{border:1px solid #7cbbba;border-radius:50px;padding:7px 13px;font-size:13px}}.actions{{display:flex;gap:12px;flex-wrap:wrap}}.button{{display:inline-block;padding:10px 17px;background:#fff;color:#0d4a54;border-radius:7px;text-decoration:none;font-weight:750}}.button.alt{{background:#f4b571;color:#263a38}}
nav{{background:#fff;border-bottom:1px solid var(--line);position:sticky;top:0;z-index:4}}nav .wrap{{display:flex;gap:22px;overflow:auto;white-space:nowrap}}nav a{{padding:12px 0;text-decoration:none;font-size:13px;font-weight:700}}main{{padding-top:30px;padding-bottom:55px}}section{{margin:0 0 55px;scroll-margin-top:68px}}h2{{font-size:29px;line-height:1.2;letter-spacing:-.025em;margin:0 0 8px}}h3{{line-height:1.25}}.section-lead{{color:var(--muted);margin:0 0 22px}}.panel{{background:#fff;border:1px solid var(--line);border-radius:10px;padding:22px}}.decision{{border-left:6px solid var(--warm);padding:25px 28px;display:grid;grid-template-columns:1.6fr 1fr;gap:24px}}.decision strong{{font-size:23px;line-height:1.3}}.decision .price{{font-size:42px;font-weight:800;color:#076f75;line-height:1}}.decision small{{display:block;color:var(--muted);margin-top:8px}}.metrics{{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:16px 0}}.metric{{background:#fff;border:1px solid var(--line);border-radius:9px;padding:18px}}.metric b{{display:block;font-size:30px;color:#05767a;line-height:1.2}}.metric span{{color:var(--muted);font-size:13px}}.opps{{display:grid;grid-template-columns:repeat(2,1fr);gap:14px}}.opp{{background:#fff;border:1px solid var(--line);border-radius:10px;padding:23px}}.opp h3{{font-size:21px;margin:8px 0}}.opp p{{font-size:16px}}.opp dl{{margin:0}}.opp dl div{{border-top:1px solid var(--line);padding:8px 0;display:grid;grid-template-columns:100px 1fr;gap:9px}}.opp dt{{font-size:12px;text-transform:uppercase;color:var(--muted);font-weight:700}}.opp dd{{margin:0}}.layer-grid{{display:grid;grid-template-columns:repeat(2,1fr);gap:13px}}.layer{{display:flex;gap:14px;background:white;border:1px solid var(--line);border-radius:9px;padding:18px}}.layer>span{{font-size:24px;color:#078187;font-weight:800}}.layer h3{{margin:4px 0 10px}}.layer p{{margin:7px 0;font-size:13px}}.table-wrap{{overflow:auto;background:#fff;border:1px solid var(--line);border-radius:8px}}table{{width:100%;border-collapse:collapse;min-width:750px}}th,td{{padding:10px 12px;text-align:left;vertical-align:top;border-bottom:1px solid #e4eceb}}th{{background:#e5f0ef;color:#254750;font-size:12px;position:sticky;top:0}}tbody tr:nth-child(even){{background:#fafcfc}}td{{font-size:13px}}.bar-line{{display:flex;align-items:center;gap:8px;min-width:135px}}.bar-track{{height:7px;background:#e0eceb;flex:1;border-radius:9px;overflow:hidden}}.bar-track i{{height:100%;display:block;background:#09878a}}.bar-line b{{min-width:35px}}.pair{{display:grid;grid-template-columns:1fr 1fr;gap:16px}}.pair>div{{min-width:0}}.pair h3{{margin:0 0 12px}}.note{{background:#e5f2f1;border-left:4px solid #14888a;padding:14px 18px;margin:17px 0;color:#35545d}}.sample-controls{{display:flex;flex-wrap:wrap;gap:10px;margin:14px 0}}select,input{{font:inherit;padding:9px 12px;border:1px solid #b9cece;border-radius:6px;background:white}}input{{min-width:250px}}.samples{{max-height:920px;overflow:auto}}.samples table{{min-width:1030px}}.samples img{{width:82px;height:70px;object-fit:contain;background:#fff}}.samples .product{{min-width:290px;max-width:420px}}.samples .product span{{display:block;line-height:1.4}}.samples td:nth-child(4){{min-width:140px}}.muted{{color:var(--muted)}}footer{{background:#123d49;color:#d6e8e8;padding:30px 0;font-size:13px}}footer a{{color:#a5e5e2}}footer p{{max-width:950px}}@media(max-width:800px){{.wrap{{padding:0 14px}}.metrics,.opps,.layer-grid,.pair,.decision{{grid-template-columns:1fr 1fr}}.decision{{grid-template-columns:1fr}}.hero{{padding:35px 0}}}}@media(max-width:550px){{.metrics,.opps,.layer-grid,.pair{{grid-template-columns:1fr}}.hero h1{{font-size:38px}}.metric b{{font-size:25px}}}}@media print{{nav,.actions,.sample-controls{{display:none}}.samples{{max-height:none}}section{{break-inside:avoid}}body{{background:#fff}}}}
.pair{{grid-template-columns:1fr}}
.chart-grid{{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px}}.chart-card{{margin:0;background:white;border:1px solid var(--line);border-radius:12px;padding:22px;min-width:0}}.chart-kicker{{color:#087e83;font-weight:800;font-size:12px;letter-spacing:.08em;text-transform:uppercase}}.chart-card h3{{font-size:21px;margin:7px 0 14px}}.chart-card svg{{width:100%;height:auto;display:block}}.chart-card figcaption{{font-size:12px;color:var(--muted);line-height:1.5}}.chart-takeaway{{font-size:14px;font-weight:700;border-top:1px solid var(--line);padding-top:14px}}.journey-title{{margin-top:28px}}.journey{{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}}.journey>div{{background:#e3f0ef;padding:20px;border-radius:9px;border-top:4px solid #168589}}.journey b{{color:#168589;font-size:22px;display:block}}.journey strong{{display:block;font-size:18px;margin:7px 0}}.journey span{{font-size:13px;color:#395e67}}@media(max-width:850px){{.chart-grid{{grid-template-columns:1fr}}.journey{{grid-template-columns:repeat(2,1fr)}}}}@media(max-width:450px){{.chart-card{{padding:12px}}.chart-card svg{{min-width:480px}}.chart-card{{overflow-x:auto}}.journey{{grid-template-columns:1fr}}}}
</style></head><body>
<header class="hero"><div class="wrap"><div class="eyebrow">Amazon Product Opportunity Analyst · Real page snapshot · 21–22 November 2026</div><h1>AI glasses:<br>find the product gap</h1><p>Across nine Amazon marketplaces, the actionable lead is a focused US camera-glasses concept built around everyday recording and simple phone export.</p><div class="hero-meta"><span class="pill">9 marketplaces</span><span class="pill">1,761 unique product records</span><span class="pill">1,005 / 1,760 successful details</span><span class="pill">Profit modeling excluded</span></div><div class="actions"><a class="button" href="#decision">Read the decision</a><a class="button alt" href="https://raw.githubusercontent.com/H8AB/amazon-product-opportunity-analyst/main/examples/ai-glasses-case/data.xlsx">Download full Excel</a></div></div></header>
<nav><div class="wrap"><a href="#decision">Decision</a><a href="#charts">Charts</a><a href="#opportunities">Opportunities</a><a href="#logic">Analysis</a><a href="#markets">Nine markets</a><a href="#evidence">Evidence</a><a href="#product">Product</a><a href="#samples">Samples</a></div></nav>
<main class="wrap">
<section id="decision"><h2>Decision in one screen</h2><p class="section-lead">The opportunity is a usable capture-to-phone journey, supported by the observed middle-price camera shelf and buyer-friction themes.</p><div class="panel decision"><div><div class="eyebrow">GO · concept and sample testing</div><strong>Lead with one everyday camera-glasses SKU in Amazon US.</strong><p>Show a reliable physical capture control, clear recording state, phone compatibility and a complete export demonstration. Use the UK as a follow-on route; plan Japan as a separately localized version.</p></div><div><div class="price">USD 69.99</div><small>Proposed planning price, not an observed product price. Comparable US camera-glasses median: USD {P(us_med['median'])}.</small></div></div><div class="metrics"><div class="metric"><b>67</b><span>US camera-glasses records</span></div><div class="metric"><b>39</b><span>with visible monthly purchase labels</span></div><div class="metric"><b>42</b><span>with fewer than 50 reviews</span></div><div class="metric"><b>20</b><span>low-review listings with a purchase label</span></div></div><div class="note">The visible purchase label is a lower-bound signal. These counts describe observed listings, not exact sales, total market size or a guaranteed launch outcome.</div></section>
{chart_gallery}
<section id="opportunities"><h2>Ranked opportunity paths</h2><p class="section-lead">The first three paths share a camera platform but require separate site pricing, delivery and customer communication. AR display is a distinct product track.</p><div class="opps">{opportunity_cards()}</div></section>
<section id="logic"><h2>Six-layer seller analysis</h2><p class="section-lead">Each layer connects a judgment to captured evidence and a concrete product or operating move.</p><div class="layer-grid">{layer_html}</div></section>
<section id="markets"><h2>Nine-market scan</h2><p class="section-lead">Prices are local to each marketplace and currency. “Camera sample” describes the camera-glasses subset of each site's observed product records.</p>{data_table(['Site','Currency','Unique records','Local prices','Details succeeded','Camera sample','Low-review + label','Camera median','Delivery context'],site_rows())}</section>
<section id="evidence"><h2>What the sample shows</h2><p class="section-lead">Full product, detail, search and acquisition records are in the Excel workbook.</p><div class="pair"><div><h3>US price bands</h3>{price_section}</div><div><h3>US competitive clusters</h3>{comp_section}</div></div><div class="pair" style="margin-top:24px"><div><h3>Search pools</h3>{keyword_section}</div><div><h3>Low-star review themes</h3>{review_section}</div></div><div class="note">Review theme counts are mentions within 714 unique reviews rated three stars or below. A mention does not prove the product failed for that reason. Keyword rows show the observed search sample, not Amazon search volume.</div></section>
<section id="product"><h2>Target product and entry controls</h2><p class="section-lead">One initial SKU, visible proof of the core journey, and clear conditions to expand or revise.</p><h3>Product definition</h3>{definition}<div class="pair" style="margin-top:25px"><div><h3>Risk controls</h3>{risk}</div><div><h3>Go / No-Go gates</h3>{gates}</div></div></section>
<section id="samples"><h2>Product evidence with main images</h2><p class="section-lead">{len(samples)} representative camera-glasses listings are shown below with captured images. The Excel workbook contains all {F(len(a['rows']))} unique product records and their embedded main images.</p><div class="sample-controls"><label>Marketplace <select id="site"><option value="">All sites</option>{''.join(f'<option value="{x}">{x}</option>' for x in site_order)}</select></label><label>Product <input id="query" placeholder="Search title or ASIN"></label><span id="count" class="muted"></span></div><div class="table-wrap samples"><table><thead><tr><th>Site</th><th>Main image</th><th>Product / Amazon link</th><th>Type</th><th>Local price</th><th>Reviews</th><th>Purchase label</th><th>Captured UTC</th></tr></thead><tbody id="sample-body">{''.join(sample_rows)}</tbody></table></div></section>
<section id="method"><h2>Source and method</h2><div class="panel"><p>Amazon public-page snapshots captured from {H(a['captureStartedAt'])} through {H(a['captureFinishedAt'])}. The workbook contains 1,761 normalized products with embedded main images, 1,020 detail attempts, 5,046 seller-claim bullets, 3,268 review evidence records, 17 ranking-source observations, 1,258 acquisition-log entries and source links. Original raw page bodies and browser sessions are not part of the public case.</p><p>Comparable prices require matching marketplace, delivery and currency context. Seller-page specifications are claims, not independently measured performance. Details succeeded for 1,005 of 1,760 site-ASIN targets. The report follows the Product Research decision structure with the six-layer Category Market Analysis logic. Profit modeling is excluded.</p><p><a href="https://github.com/H8AB/amazon-product-opportunity-analyst">Source repository and usage guide</a> · <a href="https://raw.githubusercontent.com/H8AB/amazon-product-opportunity-analyst/main/examples/ai-glasses-case/data.xlsx">Full Excel data</a></p></div></section>
</main><footer><div class="wrap"><b>Amazon Product Opportunity Analyst</b><p>Independent public-page research case. All findings are dated observations and analyst recommendations for a bounded sample. Amazon and product images belong to their respective owners.</p></div></footer>
<script>function filter(){{const site=document.getElementById('site').value,q=document.getElementById('query').value.toLowerCase();let n=0;document.querySelectorAll('#sample-body tr').forEach(r=>{{const show=(!site||r.dataset.site===site)&&(!q||r.textContent.toLowerCase().includes(q));r.hidden=!show;if(show)n++}});document.getElementById('count').textContent=n+' products shown'}}document.getElementById('site').onchange=filter;document.getElementById('query').oninput=filter;filter()</script>
</body></html>'''
page=readable_case(page,a,manifest)
destination.write_text(page)
print(json.dumps({'report':str(destination),'bytes':len(page.encode()),'picturedSamples':len(samples)}))
