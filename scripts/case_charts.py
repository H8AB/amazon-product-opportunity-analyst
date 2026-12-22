"""Original HTML charts from published counts. No product assets."""
def pct(n,d):
    return f'{n/d:.1%}'

def bar(label,n,d,tone='teal'):
    width=100*n/d
    return f'''<div class="bar"><span>{label}</span><div class="track"><div class="{tone}" style="width:{width:.4f}%"></div></div>
      <strong>{pct(n,d)}</strong><small>{n}/{d}</small></div>'''

def sites_chart(sites):
    return ''.join(bar(s['site'],s['details'],s['pairs']) for s in sites)

def price_chart(us):
    return ''.join(bar(name,r['listings'],us['all']['listings'],'gold') for name,r in
                   zip(('Below $60','$60 to &lt;$100','$100 or more'),us['bands']))

def task_diagram():
    return '''<div class="flow">
    <div><svg viewBox="0 0 90 48"><path d="M4 14Q19 5 40 13Q45 16 50 13Q71 5 86 14L80 30Q75 41 57 35L49 21Q45 18 41 21L33 35Q15 41 10 30Z"/><circle cx="73" cy="19" r="3"/></svg>
    <b>01 &nbsp; Record</b><p>Can a first-time wearer tell that recording has started?</p></div>
    <div><svg viewBox="0 0 90 48"><rect x="34" y="4" width="23" height="39" rx="4"/><path d="M42 38H49M14 16H28L23 11M28 16L23 21M76 29H62L67 24M62 29L67 34"/></svg>
    <b>02 &nbsp; Transfer</b><p>Time the journey from stopping the recording to a playable clip.</p></div>
    <div><svg viewBox="0 0 90 48"><rect x="20" y="7" width="50" height="34" rx="5"/><path d="M40 16L53 24L40 32Z"/></svg>
    <b>03 &nbsp; Find it again</b><p>Close the app. Ask the wearer to find the saved file without help.</p></div></div>'''
