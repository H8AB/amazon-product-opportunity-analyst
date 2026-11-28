import fs from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
import { sellerSections } from "./report-sections.mjs";
import {renderOpportunityReport,embedOpportunityImages} from "./opportunity-report.mjs";
import {renderPublicReport} from "./public-report.mjs";
import { MARKETS } from "./markets.mjs";
export function safeHref(value) {
  try {
    const u = new URL(value);
    return u.protocol === "https:" &&
      MARKETS.some((m) => [m.domain, "www." + m.domain].includes(u.hostname))
      ? escapeHtml(u.href)
      : "#";
  } catch {
    return "#";
  }
}
export const escapeHtml = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const e = escapeHtml,
  n = (v) =>
    v === null || v === undefined
      ? "—"
      : typeof v === "number"
        ? Number(v.toFixed(2)).toLocaleString("zh-CN")
        : e(v);
const table = (headers, rows) =>
  `<div class="scroll"><table><thead><tr>${headers.map((x) => `<th>${e(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((x) => `<td>${x}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
export function renderHtml(a,images={}) {
  if(a.seller && a.taxonomy==="ai_glasses") return renderOpportunityReport(a,{e,n,href:safeHref},images);
  const marketOptions = a.marketSummaries
    .map(
      (m) =>
        `<option value="${e(m.market)}">${e(m.name)} ${e(m.market)}</option>`,
    )
    .join("");
  const overview = table(
    [
      "站点",
      "关键词",
      "去重样本",
      "本地可比价格",
      "详情成功/请求",
      "配送地",
      "币种校验",
      "结论",
    ],
    a.marketSummaries.map((m) => [
      e(m.name),
      e(m.keyword),
      n(m.uniqueCount),
      n(m.eligiblePriced),
      `${m.detailsSucceeded}/${m.detailsRequested}`,
      e(m.delivery),
      e(m.currencyStatus),
      e(m.decision),
    ]),
  );
  const prices = table(
    [
      "站点",
      "商品类型",
      "币种",
      "类型样本",
      "可比价格数",
      "价格中位数",
      "可比价格子样本评价数中位数",
    ],
    a.priceGroups.map((g) => [
      e(g.market),
      e(g.cluster),
      e(g.currency),
      n(g.sample),
      n(g.eligiblePriced),
      n(g.medianPrice),
      n(g.medianReviews),
    ]),
  );
  const action = (a.seller?.framework || a.framework)
    .map(
      (f) =>
        `<article data-market="${e(f.market)}"><h3>${e(f.market)} · ${e(f.layer)}</h3><p><b>${e(f.judgment)}</b></p><p class="muted">${e(f.evidence)}</p><p>${e(f.meaning)}</p><p class="action">下一步：${e(f.action)}</p></article>`,
    )
    .join("");
  const raw = a.rows
    .map(
      (r) =>
        `<tr data-market="${e(r.market)}" data-cluster="${e(r.cluster)}"><td>${e(r.market)}</td><td><a href="${safeHref(r.url)}" rel="noopener noreferrer" target="_blank">${e(r.asin)}</a></td><td class="product">${e(r.title)}</td><td>${e(r.cluster)}</td><td>${e(r.priceRaw || "—")}</td><td>${e(r.currency || "未知")}</td><td>${n(r.rating)}</td><td>${n(r.reviewCount)}</td><td>${e(r.purchaseRaw || "—")}</td><td>${r.contextEligible ? "已核实" : e(r.contextReasons.join(", "))}</td></tr>`,
    )
    .join("");
  const audits = table(
    ["站点", "页面", "状态", "商品卡数", "抓取时间（UTC）", "来源"],
    a.audit.map((r) => [
      e(r.market),
      e(r.operation),
      e(r.status),
      n(r.products),
      e(r.capturedAt),
      `<a href="${safeHref(r.url)}" target="_blank" rel="noopener noreferrer">原始页面</a>`,
    ]),
  );
  const seller = a.seller ? sellerSections(a, e, n, table, safeHref) : "";
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; base-uri 'none'"><title>${e(a.topic)} · 亚马逊多站点调研</title><style>*{box-sizing:border-box}body{margin:0;background:#f6f5f1;color:#182b35;font:15px/1.65 -apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC',sans-serif}main{max-width:1280px;margin:auto;padding:40px 28px}h1{font-size:34px;line-height:1.25;margin:10px 0 20px}h2{font-size:23px;margin:40px 0 16px;border-top:1px solid #cbd3d4;padding-top:24px}h3{font-size:17px;margin:0 0 10px}.eyebrow{font-size:12px;letter-spacing:2px;color:#466875}.muted{color:#667984;font-size:13px}.stats{display:flex;gap:40px;flex-wrap:wrap;padding:20px 0}.stats strong{font-size:30px;display:block;color:#116c68}.note{border-left:4px solid #bc7b28;padding:14px 20px;background:#fff4df}.scroll{overflow:auto;background:white;border:1px solid #dbe2e2}table{width:100%;border-collapse:collapse;font-size:13px}th{background:#203f4d;color:#fff;text-align:left;white-space:nowrap;padding:12px}td{padding:10px 12px;border-bottom:1px solid #e5e9e9;vertical-align:top;min-width:70px}tbody tr:nth-child(even){background:#f7faf9}.product{min-width:300px;max-width:440px}a{color:#116c68}.framework{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px}.framework article{background:white;padding:22px;border-top:3px solid #6b9295}.action{color:#116c68}select,button,input{font:inherit;padding:9px 12px;border:1px solid #aebfc2;border-radius:4px;background:white}.toolbar{display:flex;gap:12px;flex-wrap:wrap;margin:16px 0;position:sticky;top:0;background:#f6f5f1;padding:12px 0;z-index:2}details{margin:20px 0;padding:15px;background:#fff}summary{cursor:pointer;font-weight:600}nav{display:flex;flex-wrap:wrap;gap:16px;padding:16px 0}.hero{background:#203f4d;color:#fff;padding:24px;border-radius:8px;margin:20px 0}.hero p{margin:8px 0}.hero .muted{color:#cee0e2}td{min-width:90px}.bar{height:10px;background:#dfe9e8;margin-top:4px}.bar i{height:100%;display:block;background:#237d79}footer{margin:40px 0;color:#667984;font-size:12px}@media(max-width:760px){main{padding:24px 16px}h1{font-size:27px}.framework{grid-template-columns:1fr}}@media print{.toolbar,button{display:none}.scroll{overflow:visible}main{max-width:none}.framework{display:block}article{break-inside:avoid}}</style><main><div class="eyebrow">AMAZON MARKET RESEARCH · ${e(a.frameworkVersion)}</div><h1>${e(a.topic)}：${a.marketSummaries.length}站市场研究与产品决策</h1><div class="hero"><h3>${e(a.seller?.executive || "样本研究仍待补证")}</h3><p>分析内容：Amazon产品调研 · 判断逻辑：Amazon热销品分析 · 数据证据：本机Amazon MCP</p><p class="muted">评分、利润与商业进入门槛分别保留；当前缺失输入不会自动转化为正向结论。</p></div><nav><a href="#conclusions">结论</a><a href="#opportunities">机会排序</a><a href="#definition">产品定义</a><a href="#keywords">关键词</a><a href="#competition">竞争</a><a href="#score">评分与利润</a><a href="#decision">Go/No-Go</a></nav><p class="muted">采集区间（UTC）${e(a.captureStartedAt)} 至 ${e(a.captureFinishedAt || "未完成")} · 页面快照分析</p><div class="stats"><div><strong>${a.marketSummaries.length}</strong>已尝试站点</div><div><strong>${a.quality.deduplicated}</strong>去重商品样本</div><div><strong>${a.quality.verifiedLocalPriceRecords}</strong>地区与币种已核实价格</div><div><strong>${a.details.filter(d=>d.status==="ok").length}</strong>成功详情样本</div><div><strong>${a.rows.filter(r=>r.contextEligible && r.purchaseRaw).length}</strong>可见购买提示记录</div></div><div class="note">当前为有界样本研究。${a.marketSummaries.filter((m) => m.decision === "待补证").length} 个站点采样仍需补证；所有站点的商业决策均还需成本与产品验证。${a.taxonomy === "ai_glasses" ? "拍摄、音频、AR显示眼镜与配件分别比较。" : "按实际品类补充细分规则后再比较。"}</div><div class="toolbar"><label>分析卡与商品站点 <select id="market"><option value="all">全部站点</option>${marketOptions}</select></label><label>商品类型 <select id="cluster"><option value="all">全部类型</option>${[...new Set(a.rows.map((r) => r.cluster))].map((c) => `<option>${e(c)}</option>`).join("")}</select></label><button onclick="window.print()">打印 / 保存 PDF</button></div>${seller}<h2>10 · 站点可用性与样本覆盖</h2>${overview}<details><summary>同类型、本地币种价格比较</summary><p class="muted">只纳入通过配送地、站点和币种校验的价格。不同币种不直接排序。此处统计为生成报告时的固定快照。</p>${prices}</details><h2>11 · 六层卖家分析：判断—证据—商业含义—行动</h2><div class="framework">${action}</div><details><summary>商品样本与可核验链接（点击展开）</summary><div class="scroll"><table id="samples"><thead><tr>${["站点", "ASIN", "标题", "类型", "原始价格", "币种", "评分", "评价数", "购买提示", "地区校验"].map((x) => `<th>${x}</th>`).join("")}</tr></thead><tbody>${raw}</tbody></table></div></details><h2>产品验证与风险待办</h2><p>${a.taxonomy === "ai_glasses" ? "按目标眼镜类型验证拍摄质量、翻译准确度、音频、佩戴舒适度、续航、应用兼容性与售后。" : "验证目标产品的核心性能、使用场景、可靠性与售后要求。"}无线、电池、隐私、品牌和专利等要求需按目标国家另行核验，本报告未作法律合规结论。成本未知，利润模型保留待填输入，见 Excel。</p><details><summary>数据来源与获取日志（含失败记录）</summary>${audits}</details><h2>计算口径</h2><ol>${a.methodology.map((t) => `<li>${e(t)}</li>`).join("")}</ol><footer>可直接分享此 HTML 文件；内容、样式和筛选逻辑均在文件内，不加载远端脚本。报告版本 ${e(a.schemaVersion)}。</footer></main><script>function apply(){const m=document.getElementById('market').value,c=document.getElementById('cluster').value;document.querySelectorAll('[data-market]').forEach(el=>{el.hidden=(m!=='all'&&el.dataset.market!==m)||(el.dataset.cluster&&c!=='all'&&el.dataset.cluster!==c)})}document.getElementById('market').addEventListener('change',apply);document.getElementById('cluster').addEventListener('change',apply);</script></html>`;
}
export async function exportReports(analysis, dir) {
  await fs.mkdir(dir, { recursive: true });
  const json = path.join(dir, "analysis.json"),
    html = path.join(dir, "report.html"),
    xlsx = path.join(dir, "data.xlsx");
  await fs.writeFile(json, JSON.stringify(analysis, null, 2));
  const images=analysis.seller?await embedOpportunityImages(analysis,dir):{};
  await fs.writeFile(html, renderPublicReport(analysis,images));
  const script = new URL("../reports/workbook.py", import.meta.url).pathname;
  await new Promise((resolve, reject) => {
    const child = spawn(process.env.AMAZON_PYTHON || "python3", [script, json, xlsx], {
      stdio: ["ignore", "pipe", "pipe"],
    });
    let error = "";
    child.stderr.on("data", (b) => (error = (error + b).slice(-5000)));
    child.on("error", reject);
    child.on("exit", (code) =>
      code === 0
        ? resolve()
        : reject(new Error("Workbook export failed: " + error)),
    );
  });
  return {
    html,
    xlsx,
    json,
    shareMode: "standalone files; not automatically published",
    generatedAt: new Date().toISOString(),
  };
}
