"""Offline layout shared by the repository index and the two-file download."""
CSS="""
*{box-sizing:border-box}body{margin:0;background:#f4f6f3;color:#183441;font:16px/1.55 -apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif}
main,header>div,footer{width:min(1090px,92%);margin:auto}
header{background:#103543;color:#fafbf6;padding:25px 0 34px}
nav,.split{display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap}
nav{color:#a0e1cd;font-weight:650;letter-spacing:.07em;font-size:13px}
nav a{background:#ffd08a;padding:9px 16px;border-radius:7px;text-decoration:none;color:#173342;letter-spacing:0}
h1,h2,h3,p{margin:0}h1{font-size:clamp(29px,4vw,47px);line-height:1.13;letter-spacing:-.025em;margin:25px 0 14px;max-width:900px}
header p{max-width:810px;color:#d5e7e8;font-size:18px}
h2{font-size:22px;line-height:1.28;margin:6px 0 14px}h3{font-size:18px}
.kicker{font-size:12px;color:#0b716a;font-weight:750;letter-spacing:.12em}
.hero,.flow,.grid{display:grid;gap:16px}.hero,.flow{grid-template-columns:repeat(3,1fr)}
.hero{margin-top:24px;border-top:1px solid #52727e;padding-top:19px}
.hero b{display:block;color:#ffc97b;font-size:31px;line-height:1.1}
.hero small{color:#c6dcdb}.grid{grid-template-columns:1fr 1fr}
section,details{background:white;border:1px solid #d9e3e1;border-radius:13px;margin-top:17px;padding:24px;min-width:0}
section p,details p{margin-top:13px}small,.note{color:#516772;font-size:14px}
.bar{display:grid;grid-template-columns:108px minmax(36px,1fr) 53px 49px;align-items:center;gap:10px;font-size:14px;margin:17px 0;font-variant-numeric:tabular-nums}
.track{height:13px;background:#eaf0ee;border-radius:3px;overflow:hidden}
.teal,.gold{height:100%;background:#108576}.gold{background:#d59739}.bar strong,.bar small{text-align:right}
aside{background:#fff3dc;padding:12px 15px;color:#583f20;border-radius:7px;font-size:14px;margin-top:16px}
.flow>div{padding:16px 20px;border-radius:9px;background:#edf5f2}
.flow svg{display:block;width:83px;height:46px;fill:none;stroke:#0c756c;stroke-linecap:round;stroke-linejoin:round;stroke-width:2.3;margin-bottom:11px}
.flow p{margin-top:4px;font-size:15px}
.scroll{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:14px;font-variant-numeric:tabular-nums}th,td{text-align:right;padding:10px 7px;border-bottom:1px solid #e5eae9}th:first-child,td:first-child{text-align:left}th{color:#456168;background:#edf4f2}
summary{cursor:pointer;font-weight:700}details[open] summary{margin-bottom:18px}a{color:#00695c}footer{padding:25px 0 45px;font-size:13px;color:#536571}
@media(max-width:820px){.grid,.flow{grid-template-columns:1fr}.grid{gap:0}.hero{gap:12px}.hero b{font-size:23px}.hero small{display:block;font-size:12px;margin-top:7px}section,details{padding:18px}.bar{grid-template-columns:1fr 55px 56px;gap:5px}.track{grid-row:2;grid-column:1/-1;height:10px}.bar span{font-weight:600}header p{font-size:16px}nav{font-size:12px}nav a{padding:8px 12px}h2{font-size:20px}th,td{padding:9px 5px}}
@media print{body{background:white}section,header,details{break-inside:avoid}nav a{display:none}*{print-color-adjust:exact}}
"""
def layout(body):
    return '''<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'">
<title>AI glasses | Amazon product opportunity study</title><style>'''+CSS+'''</style></head><body>'''+body+'''
<footer>Amazon Product Opportunity Analyst &nbsp; / &nbsp; Independent research · Historical aggregates only · Public edition</footer>
<script>
if (!location.pathname.endsWith('/report.html')) {
  document.querySelectorAll('.excel').forEach(a=>a.href='examples/ai-glasses-case/data.xlsx');
}
</script></body></html>'''
