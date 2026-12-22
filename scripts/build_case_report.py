"""Render the fixed, public historical aggregates."""
from case_charts import bar, pct, price_chart, sites_chart, task_diagram
from case_layout import layout

def render(a):
    u=a['US']
    base,l,h=u['all'],u['below50'],u['atLeast50']
    gap=100*(h['labelled']/h['listings']-l['labelled']/l['listings'])
    sites=a['sites']
    rows,pairs,details=[sum(r[k] for r in sites) for k in ('rows','pairs','details')]
    low=a['nonUS']['low']
    labels=lambda name,r:bar(name,r['labelled'],r['listings'])
    n=base['listings']
    excluded=n-u['withoutDealBadge']['listings']
    def row(name,r):
        return f"""<tr><td>{name}</td><td>{r['listings']}</td><td>{r['labelled']}</td><td>{pct(r['labelled'],r['listings'])}</td><td>${r['medianUSD']:.2f}</td></tr>"""
    return layout(f'''<header><div><nav><span>AI GLASSES &nbsp; / &nbsp; 21–22 NOV 2026 · UTC</span>
<a class="excel" href="data.xlsx" download>Excel workbook ↓</a></nav>
<h1>Test the path from recording to playback before launching.</h1>
<p>Hold the US launch. Compare one prototype with an existing camera model. A smoother way to find a clip on a phone is a testable idea. The archive cannot establish US demand for it.</p>
<div class="hero">
<div><b>{n}</b><small>US camera listings in the original group</small></div>
<div><b>{base['labelled']}/{n}</b><small>Displayed a monthly purchase label</small></div>
<div><b>${base['medianUSD']:.2f}</b><small>Median US listing price</small></div>
</div></div></header><main>
<div class="grid"><section><div class="kicker">01 &nbsp; / &nbsp; ENTRY CONDITIONS</div>
<h2>Lower review counts offered no clear advantage</h2>
<p class="note">Share with a visible monthly purchase label, by displayed rating or review count</p>
{labels('Below 50',l)}{labels('50 or more',h)}
<p>Label coverage was <b>{gap:.1f} percentage points lower</b> below 50. The sample gives little reason to assume a new listing can enter easily.</p>
<p class="note">Counts do not establish listing age. A missing label leaves purchases unknown. These ratios measure visibility only.</p></section>
<section><div class="kicker">02 &nbsp; / &nbsp; PRICE POSITION</div>
<h2>Price alone offers little distinction</h2>
<p class="note">Share of the {n} US camera listings by displayed price</p>
{price_chart(u)}
<p>The middle band contains {u['bands'][1]['listings']} listings. At <b>${u['conceptUSD']:.2f}</b>, the prototype would need to show a practical benefit. The only exact price match lacked a successful detail check.</p>
<aside>{excluded} listings carried a Black Friday badge. Removing those rows shifts the median to ${u['withoutDealBadge']['medianUSD']:.2f}. Willingness to pay remains unknown.</aside></section></div>
<section><div class="kicker">03 &nbsp; / &nbsp; ONE PROTOTYPE</div><h2>Test three tasks on the same phone</h2>
{task_diagram()}
<p><b>Decision rule.</b> Compare unaided completion, time and failures under the same conditions. Drop the export claim if a comparable model performs equally well. Even a better result needs a separate US price test before ordering inventory.</p></section>
<div class="grid"><section><div class="kicker">04 &nbsp; / &nbsp; SENSITIVITY</div><h2>Two exclusions, two different answers</h2>
<div class="scroll"><table><thead><tr><th>US sample</th><th>Rows</th><th>Labels</th><th>Share</th><th>Median</th></tr></thead>
<tbody>{row('Original',base)}{row('Successful details',u['detailOK'])}{row('Clearer category',u['withoutTwoAmbiguous'])}{row('No deal badge',u['withoutDealBadge'])}</tbody></table></div>
<p>Requiring a successful detail page and excluding two ambiguous products leave different sets of 65. Remote phone shutter control and voice recording alone do not establish an onboard camera.</p>
<p class="note">Each alternative starts from the original group. The rows overlap and cannot be added.</p></section>
<section><div class="kicker">05 &nbsp; / &nbsp; CUSTOMER EVIDENCE</div><h2>Why test file transfer at all?</h2>
<p>Across eight non-US sites, {low['records']} of {a['nonUS']['records']:,} distinct review records had three stars or fewer. Two themes were close.</p>
{bar('Files / video',low['recording'],low['records'])}{bar('Connection',low['connection'],low['records'])}
<p>{low['both']} records mentioned both, so {low['recording']+low['connection']-low['both']} mentioned at least one. A mention alone does not identify a defect. The themes suggest a test, without establishing what US customers want.</p>
<aside>No US review records were available. This sample cannot measure unit sales, conversion, demand or profit.</aside></section></div>
<details id="markets"><summary>Coverage across nine marketplaces &nbsp; · &nbsp; {details:,} / {pairs:,} successful detail checks</summary>
<p>{rows:,} observations represented {pairs:,} distinct site–product pairs. One German pair appeared twice. Detail coverage compares successful pairs with distinct pairs, regardless of repeat attempts. Sampling depths varied sharply.</p>
{sites_chart(sites)}
<p class="note">Coverage describes the collection process. Avoid ranking markets by these counts.</p></details>
<details id="method"><summary>Dates, source checks and calculation limits</summary>
<p>Amazon public-page observations from {a['startUTC']} to {a['endUTC']}. US price and label analysis uses the original camera group in one delivery area and currency. The workbook supplies group counts, reported medians and formulas for shares and differences.</p>
<p>One historical search price of ${u['searchUSD']:.2f} conflicted with a detail offer of ${u['detailOfferUSD']:.2f}. The final price is unresolved. The comparison uses the search observation.</p>
<p>Skydive 浏览器观察（2026-12-20） confirmed only the identity of one item. With delivery set to China it was unavailable and no price appeared. This observation cannot confirm historical prices or group statistics.</p>
<p>Independent readers can recompute ratios and sums from the published aggregates. Reconstructing medians, individual classifications or tag assignments requires private records. Median prices are rounded to the nearest cent, half up.</p>
<p><a class="excel" href="data.xlsx" download>Open the calculation workbook</a></p></details></main>''')
