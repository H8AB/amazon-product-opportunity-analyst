"""Self-contained SVG charts for the dated AI-glasses case."""
from html import escape
from math import ceil

def horizontal_chart(title, labels, values, suffix='', second=None, first_label='', second_label=''):
    left, width, step = 185, 300, 36
    maximum=max(20,ceil(max(values + (second or []) + [1])/20)*20)
    height=50+step*len(labels)+45
    parts=[f'<svg viewBox="0 0 580 {height}" role="img" aria-label="{escape(title)}"><title>{escape(title)}</title>']
    for n in range(5):
        x=left+width*n/4
        parts.append(f'<line x1="{x}" y1="24" x2="{x}" y2="{height-45}" stroke="#e1ebed"/><text x="{x}" y="{height-20}" text-anchor="middle" fill="#607780" font-size="12">{maximum*n/4:g}</text>')
    for i,(label,value) in enumerate(zip(labels,values)):
        y=30+i*step
        parts.append(f'<text x="{left-12}" y="{y+13}" text-anchor="end" font-size="13" fill="#24434d">{escape(label)}</text>')
        if second is None:
            parts.append(f'<rect x="{left}" y="{y}" width="{width*value/maximum}" height="20" rx="3" fill="#09888b"><title>{escape(label)}: {value}{escape(suffix)}</title></rect><text x="{left+width*value/maximum+7}" y="{y+15}" font-size="13" font-weight="700" fill="#24434d">{value}{escape(suffix)}</text>')
        else:
            for j,(v,color,name) in enumerate([(value,'#c0d8db',first_label),(second[i],'#087e83',second_label)]):
                yy=y+j*13
                parts.append(f'<rect x="{left}" y="{yy}" width="{width*v/maximum}" height="10" rx="2" fill="{color}"><title>{escape(label)} · {escape(name)}: {v}</title></rect><text x="{left+width*v/maximum+5}" y="{yy+10}" font-size="11" fill="#24434d">{v}</text>')
    parts.append('</svg>')
    return ''.join(parts)

def competition_chart(rows):
    labels={'Camera / AI camera glasses':'Camera','Meta / Ray-Ban / Oakley brand-term listings':'Brand-term listings','AR display glasses':'AR display','AI assistant / translation glasses':'AI / translation','Audio glasses':'Audio'}
    parts=['<svg viewBox="0 0 580 365" role="img" aria-label="US competitive positioning by price and reviews"><title>US product clusters: median local price versus median cumulative reviews</title>']
    x0,y0,w,h=65,300,440,235
    for value in (0,100,200,300,400):
        x=x0+w*value/400
        parts.append(f'<line x1="{x}" y1="45" x2="{x}" y2="{y0}" stroke="#e1ebed"/><text x="{x}" y="322" text-anchor="middle" font-size="12" fill="#607780">{value}</text>')
    for value in (0,200,400,600,800):
        y=y0-h*value/800
        parts.append(f'<line x1="{x0}" y1="{y}" x2="530" y2="{y}" stroke="#e1ebed"/><text x="53" y="{y+4}" text-anchor="end" font-size="12" fill="#607780">{value}</text>')
    offsets={'Camera':(8,-16),'Audio':(0,26),'AI / translation':(0,-17),'AR display':(-12,-16),'Brand-term listings':(-15,-17)}
    for r in rows:
        if not isinstance(r.get('median'),(int,float)) or not isinstance(r.get('reviewMedian'),(int,float)):continue
        label=labels.get(r['cluster'],r['cluster']);x=x0+w*r['median']/400;y=y0-h*r['reviewMedian']/800
        dx,dy=offsets.get(label,(0,-15));color='#ef9c4e' if label=='Camera' else '#167e85'
        parts.append(f'<circle cx="{x}" cy="{y}" r="7" fill="{color}" stroke="white" stroke-width="2"><title>{escape(label)}: USD {r["median"]}; median reviews {r["reviewMedian"]}; sample {r["sample"]}</title></circle><text x="{x+dx}" y="{y+dy}" font-size="12" fill="#24434d">{escape(label)}</text>')
    parts.append('<text x="65" y="23" font-size="13" fill="#607780">Median cumulative reviews</text><text x="300" y="351" text-anchor="middle" font-size="13" fill="#607780">Median local price · USD</text></svg>')
    return ''.join(parts)

def build_charts(a):
    s=a['seller'];c=s['marketCandidates'];order=sorted(c,key=lambda x:-(x.get('signal') or 0))
    markets=horizontal_chart('Camera-glasses entry signals by site',[x['market'] for x in order],[x.get('low') or 0 for x in order],second=[x.get('signal') or 0 for x in order],first_label='Under 50 reviews',second_label='Under 50 reviews + purchase label')
    bands=[x for x in s['priceBands'] if x['market']=='US']
    prices=horizontal_chart('US local price distribution',[x['band'] for x in bands],[x['count'] for x in bands],second=[x['purchaseLabels'] for x in bands],first_label='Listings',second_label='With purchase label')
    themes=s['reviewInsights']['summary']
    reviews=horizontal_chart('Themes in low-star reviews',[x['theme'] for x in themes],[x['count'] for x in themes])
    competition=competition_chart([x for x in s['competition'] if x['market']=='US'])
    cards=[
      ('01 · Market priority','Where the entry signal appears',markets,'Desktop light bars: listings with fewer than 50 reviews. Teal bars: that subset with a visible monthly purchase label. Counts use the comparable camera-glasses pool; unequal site samples are not market-size estimates.','US leads with 20 low-review listings carrying a purchase label.'),
      ('02 · Pricing','Where US listings cluster',prices,'Desktop light bars: relevant listings with comparable local prices. Teal bars: listings with a purchase label. All relevant product types are included; accessories and unclassified records are excluded.','The USD 30–<100 bands contain 62 of 140 comparable relevant listings.'),
      ('03 · Competitive position','Price and review barriers',competition,'Desktop dots represent US product clusters; phone bars show median price with review counts in the labels. Values are sample medians; cumulative reviews are a social-proof measure. Hover over a dot for the cluster sample.','Camera glasses sit at USD 66.99 and 31 median reviews; branded and AR offers occupy higher prices.'),
      ('04 · Product priorities','What low-star reviews discuss',reviews,'Source: 714 unique reviews rated three stars or below. One review can mention several themes; a topic mention is not a verified cause of dissatisfaction.','Recording/files and connection/app themes support focusing on the complete capture-to-phone journey.'),
    ]
    def mobile_bars(rows):
        maximum=max([x[1] for x in rows]+[1])
        return '<div class="mobile-chart">'+''.join(f'<div class="mobile-bar"><div><b>{escape(label)}</b><span>{escape(caption)}</span></div><i style="width:{value/maximum*100:.2f}%"></i></div>' for label,value,caption in rows)+'</div>'
    mobile=[
      mobile_bars([(x['market'],x.get('signal') or 0,f"{x.get('signal') or 0} with label / {x.get('low') or 0} low-review") for x in order]),
      mobile_bars([(x['band'],x['count'],f"{x['count']} listings · {x['purchaseLabels']} with label") for x in bands]),
      mobile_bars([(x['cluster'].replace(' / AI camera','').replace('Meta / Ray-Ban / Oakley brand-term listings','Brand-term listings'),x['median'],f"USD {x['median']:g} · {x['reviewMedian']:g} reviews") for x in s['competition'] if x['market']=='US']),
      mobile_bars([(x['theme'],x['count'],f"{x['count']} / 714 reviews") for x in themes]),
    ]
    gallery=''.join(f'<figure class="chart-card"><div class="chart-kicker">{escape(k)}</div><h3>{escape(t)}</h3>{svg}{mobile[i]}<p class="chart-takeaway">{escape(takeaway)}</p><figcaption>{escape(note)}</figcaption></figure>' for i,(k,t,svg,note,takeaway) in enumerate(cards))
    flow='<div class="journey" role="group" aria-label="Proposed product experience">'+''.join(f'<div><b>{i:02d}</b><strong>{title}</strong><span>{body}</span></div>' for i,(title,body) in enumerate([('Capture','One physical recording control'),('Confirm','Visible recording status'),('Transfer','Clear pairing and export steps'),('Keep & share','Find the saved file on the phone')],1))+'</div>'
    return f'<section id="charts"><h2>Opportunity in four charts</h2><p class="section-lead">Observed patterns from the 21–22 November 2026 snapshot. Each chart connects the evidence to a product decision.</p><div class="chart-grid">{gallery}</div><h3 class="journey-title">The proposed product experience</h3><p class="section-lead">A product-design recommendation informed by recording and app themes.</p>{flow}</section>'
