"""Render one small, offline summary from reviewed, non-overlapping bands."""
import argparse
import json
from html import escape
from pathlib import Path

DEMO = {
    "title": "美国站 · AI 拍摄眼镜",
    "source": "2026-11-22 历史样本 · Amazon US · USD",
    "decision": "69.99 美元，暂缓打样",
    "reason": "目标价所在档的 7 款中有 6 款显示月购提示，样本较少，尚不能推断转化率。",
    "next": "核查目标档中评价少的两款是否属于同一父体，再看优惠结束后月购提示是否还在。",
    "bands": [["低于 60", 13, 8, 2, 1], ["60 至不足 80", 7, 6, 2, 2], ["80 及以上", 10, 6, 9, 5]],
}

STYLE = """*{box-sizing:border-box}body{margin:0;padding:3.5vw 14px;background:#edf1f4;color:#16304a;font:16px/1.55 system-ui,"PingFang SC",sans-serif;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
main{max-width:850px;margin:auto;background:white;border-radius:20px;overflow:hidden;box-shadow:0 10px 40px #152d4910}
header,section,footer{padding:26px clamp(18px,5vw,44px)}
header{background:#102b43;color:#fff;border-top:6px solid var(--bright)}
small,footer{font-size:13px;color:#52657b}header small{color:#bccee0}header strong{color:var(--bright);font-size:14px;letter-spacing:.08em}
h1{font-size:clamp(24px,4vw,34px);line-height:1.35;letter-spacing:-.02em;margin:14px 0 8px;text-wrap:balance}
h2{font-size:19px;line-height:1.4;margin:0 0 6px}p{margin:4px 0}
header p{color:#deebf5}section{padding-bottom:14px}footer{padding-top:8px}
.inset{background:#f0f6f8;border-left:4px solid var(--tone);padding:14px 18px;margin:20px 0 0}
.inset b{display:block;font-size:14px;color:var(--tone);margin-bottom:3px}
.row,.inset{break-inside:avoid}.line{display:flex;align-items:baseline;gap:6px 14px;justify-content:space-between;flex-wrap:wrap}
@media(max-width:540px){body{padding:0}main{border-radius:0}header,section{padding-top:20px}.line{gap:4px 10px}}
@media print{@page{margin:12mm}body{padding:0;background:white}main{box-shadow:none;border-radius:0}*{print-color-adjust:exact;-webkit-print-color-adjust:exact}}

:root{--bright:#8ae7d5;--tone:#00756a}
summary{cursor:pointer;padding:14px 0;list-style:none}
summary::-webkit-details-marker{display:none}
summary:hover,summary:focus-visible{color:var(--tone)}
summary:before{content:"＋";float:left;margin-right:7px;color:var(--tone)}
details[open] summary:before{content:"−"}
details{border-bottom:1px solid #dae4e8}
.track{display:flex;align-items:center;gap:16px;margin-top:5px}
.track i{flex:1;height:12px;background:#e5edf0;border-radius:3px}
.track b{display:block;height:100%;background:var(--tone);border-radius:3px}
.track strong{min-width:68px;text-align:right;color:var(--tone)}
details p{padding-bottom:12px;font-size:14px}
.stats{display:flex;flex-wrap:wrap;gap:12px 20px;padding:18px 0 0;font-size:14px}
.stats strong{font-size:24px;line-height:1.3;display:block}
@media print{summary:before{content:none}details{break-inside:avoid}}
"""


def render(data):
    def field(key):
        value = data.get(key)
        if not isinstance(value, str) or not 1 <= len(value.strip()) <= 200:
            raise ValueError("请检查摘要文字和长度 " + key)
        return escape(value.strip())

    bands = data.get("bands")
    if not isinstance(bands, list) or not 1 <= len(bands) <= 8:
        raise ValueError("请提供 1 至 8 个可比价格区间")
    rows, names = [], set()
    total = labels = low = both = 0
    for name, n, marked, few, overlap in bands:
        if not isinstance(name, str) or not 1 <= len(name.strip()) <= 20 or name.strip() in names:
            raise ValueError("价格区间需要简短且唯一")
        names.add(name.strip())
        if (any(type(k) is not int for k in (n, marked, few, overlap))
                or not 1 <= n <= 10**8 or not 0 <= overlap <= min(marked, few)
                or marked + few - overlap > n):
            raise ValueError("请核对各档总数、提示数及交集")
        total += n
        labels += marked
        low += few
        both += overlap
        extra = (f"评价数少于 50 的 {few} 款中，有 {overlap} 款显示月购提示。"
                 if few else "本档没有评价数少于 50 的商品。")
        rows.append(f"""<details><summary>
<span class="line"><b>{escape(name)}</b><span>{marked} / {n} 款</span></span>
<span class="track"><i aria-hidden="true"><b style="width:{100*marked/n:.4f}%"></b></i>
<strong>{100*marked/n:.1f}%</strong></span></summary>
<p>{extra} 本档有 {n-marked} 款未显示提示。</p></details>""")
    title = field("title")
    low_text = (f"评价数少于 50 的 {low} 款中，{both} 款显示提示。" if low else "没有评价数少于 50 的样本。")
    return f"""<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline';base-uri 'none'">
<title>{title} · 选品速览</title><style>{STYLE}</style></head>
<body><main><header><div class="line"><strong>{title}　·　{total} 款</strong><small>{field('source')}</small></div>
<h1>{field('decision')}</h1><p>{field('reason')}</p></header>
<section><h2>各价格段的月购提示覆盖率</h2>
<small>有提示 / 总款数　·　展开看少于 50 条评价的商品</small>
{''.join(rows)}
<div class="stats" aria-label="{low_text}"><div><strong>{labels}/{total}</strong>全部样本有提示</div>
<div><strong>{str(both)+'/'+str(low) if low else '无样本'}</strong>评价少于 50 条的样本有提示</div></div>

<div class="inset"><b>下一步核实</b>{field('next')}</div></section>
<footer>未显示提示不等于没有销量。商品可能共用评价，提示覆盖率不能代表转化率或市场份额。</footer></main></body></html>"""


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--demo", action="store_true")
    parser.add_argument("source", nargs="?", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    if args.demo == bool(args.source) or args.output.suffix.lower() != ".html":
        parser.error("请选择 --demo 或输入 JSON，并提供新的 .html 输出路径")
    data = DEMO if args.demo else json.loads(args.source.read_text(encoding="utf-8"))
    page = render(data)
    with args.output.open("x", encoding="utf-8") as stream:
        stream.write(page)


if __name__ == "__main__":
    main()
