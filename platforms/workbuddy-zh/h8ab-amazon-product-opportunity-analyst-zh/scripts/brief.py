"""Render one small, offline summary from reviewed, non-overlapping bands."""
import argparse
import json
from html import escape
from pathlib import Path

DEMO = {
    "title": "美国站 · AI 拍摄眼镜",
    "source": "2026-11-22 历史样本 · Amazon US · USD",
    "decision": "69.99 美元值得再看，暂缓打样",
    "reason": "60 至不足 80 美元的 7 款中，6 款显示月购提示。样本偏小。促销或共享评价都可能影响判断。",
    "next": "先查这一档两款评价数少于 50 的商品是否属于同一父体，再看优惠结束后是否仍有月购提示。",
    "bands": [["低于 60", 13, 8, 2, 1], ["60 至不足 80", 7, 6, 2, 2], ["80 及以上", 10, 6, 9, 5]],
}

STYLE = """
*{box-sizing:border-box}body{margin:0;color:#15343d;background:#f3f5f1;
font:16px/1.6 system-ui,sans-serif;overflow-wrap:anywhere}
main{margin:3vh auto;max-width:720px;background:white;border-radius:18px;overflow:hidden}
header,section,footer{padding:20px clamp(16px,4vw,32px)}
header{background:#123c42;color:white}header small{color:#bde7da}
h1{font-size:clamp(21px,4vw,30px);line-height:1.35;margin:12px 0}
h2{font-size:17px;margin:0}p{margin:6px 0}small{font-size:13px;color:#4c656d}
details{border-bottom:1px solid #dbe4e3}summary{padding:13px 0;cursor:pointer}
summary:hover,summary:focus-visible{color:#007365}strong{float:right;font-variant-numeric:tabular-nums}
i{display:block;height:8px;background:#e3eeed;border-radius:5px;margin-top:7px}
b{display:block;height:100%;background:#00806c;border-radius:5px}
details p{padding-bottom:10px;font-size:14px}
aside{padding:14px;background:#ecf7f4;border-radius:10px;margin-top:15px}
footer{padding-top:0} @media(max-width:520px){main{margin:0;border-radius:0}}
@media print{details p{display:block}header{background:white;color:#15343d}header small{color:#15343d}}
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
        rows.append(f"""<details><summary><strong>{marked} / {n}</strong>{escape(name)}
<i aria-hidden="true"><b style="width:{100*marked/n:.2f}%"></b></i></summary>
<p>{extra} 本档有 {n-marked} 款未显示提示。</p></details>""")
    title = field("title")
    low_text = (f"评价数少于 50 的 {low} 款中，{both} 款显示提示。" if low else "")
    return f"""<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline';base-uri 'none'">
<title>{title} · 选品速览</title><style>{STYLE}</style>
<main><header><div>{title}　·　{total} 款</div><small>{field('source')}</small>
<h1>{field('decision')}</h1><p>{field('reason')}</p></header>
<section><h2>哪些价格段能看到月购提示？</h2>
<small>显示提示的款数 / 该档款数　·　点开看评价数少于 50 的款数</small>
{''.join(rows)}
<p>共 {labels}/{total} 款显示提示。{low_text}</p>
<aside><h2>下一步</h2>{field('next')}</aside></section>
<footer><small>页面提示只反映可见购买信号。未显示不等于没有销量。不同商品可能共用评价，样本占比不能代表市场份额。</small></footer></main></html>"""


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
