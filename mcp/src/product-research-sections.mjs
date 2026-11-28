export function productResearchSections(a, { e, n, href }, images, section) {
  if (!a.productResearch)
    return {
      overview: "",
      opportunities: "",
      definition: "",
      features: "",
      evidence: "",
      risks: "",
      decision: "",
      css: "",
    };
  const s = a.seller,
    p = a.productResearch,
    score = a.opportunityScore;
  const table = (headers, rows, cls = "research-table") =>
    `<div class="scroll"><table class="${cls}"><thead><tr>${headers.map((h) => `<th>${e(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  const link = (r) =>
    `<a class="source-link" href="#sample-${e(r.market)}-${e(r.asin)}" data-sample="${e(r.market)}:${e(r.asin)}">${e(r.asin)} →</a>`;
  const top = (rows, metric) =>
    table(
      [
        "商品 / 类型",
        metric === "purchase" ? "月购提示原文" : "累计评价",
        "页面标价 / USD",
      ],
      rows.map((r) => [
        `<div class="top-product">${images[r.market + ":" + r.asin] ? `<img src="${images[r.market + ":" + r.asin]}" alt="${e(r.asin)} 商品主图" loading="lazy">` : ""}<div><b>${e((r.title || "").slice(0, 90))}${r.title?.length > 90 ? "…" : ""}</b><small>${e(r.cluster)}${r.sponsored ? " · 搜索广告样本" : ""}</small>${link(r)}</div></div>`,
        `<strong>${metric === "purchase" ? e(r.purchaseRaw) : n(r.reviewCount)}</strong><small>${metric === "purchase" ? n(r.reviewCount) + " 条评价" : e(r.purchaseRaw || "未显示月购提示")}</small>`,
        r.price == null ? "未显示" : "$" + n(r.price),
      ]),
      "top-products",
    );
  return {
    css: `.grid2>*{min-width:0}.research-kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin:22px 0 30px}.research-kpis>div{padding:20px;background:#edf3f7;border-radius:8px}.research-kpis strong{display:block;font-size:29px;color:#173b58}.research-kpis span{font-size:13px;color:#526a7c}.conclusion-list{display:grid;grid-template-columns:1fr 1fr;gap:0 30px}.conclusion-list article{padding:22px 0;border-bottom:1px solid #dbe5ec}.conclusion-list article:first-child{grid-column:1/-1}.conclusion-list h3{font-size:19px;margin:8px 0}.conclusion-list p{margin:6px 0;color:#526577}.score-summary{display:flex;align-items:center;gap:28px;padding:24px;background:#173b58;color:#fff;border-radius:10px;margin:26px 0}.score-summary strong{font-size:38px;white-space:nowrap}.score-summary p{margin:6px 0;color:#e0ebf4}.score-row{display:grid;grid-template-columns:170px 1fr 56px;gap:15px;align-items:center;margin:15px 0}.score-track{height:9px;background:#e4ecf2}.score-track i{display:block;height:100%;background:#246fa3}.research-table{width:100%;min-width:800px;font-size:14px}.research-table th{background:#eaf1f6;color:#203b50;text-align:left;padding:14px;white-space:nowrap}.research-table td{padding:16px 14px;vertical-align:top;border-bottom:1px solid #e1e8ee;line-height:1.65;min-width:130px}.research-table td:first-child{min-width:150px;font-weight:650}.research-table small{display:block;margin-top:8px;color:#5f7383;font-weight:400}.research-table p{margin:7px 0}.top-products{table-layout:fixed;width:100%;min-width:500px;font-size:13px}.top-products th{text-align:left;padding:14px 10px;background:#eaf1f6}.top-products td{padding:15px 10px;border-bottom:1px solid #dce6ec;vertical-align:top}.top-products td,.top-products th,.research-table td:first-child{white-space:normal;overflow-wrap:anywhere}.top-products th:first-child{width:62%}.top-products th:nth-child(2){width:24%}.top-products th:nth-child(3){width:14%}.top-product>div{min-width:0}.top-product{display:flex;gap:12px;max-width:360px}.top-product img{width:72px;height:65px;object-fit:contain;flex-shrink:0;background:white}.top-product b{font-size:12px;line-height:1.5;display:block}.top-products small{display:block;color:#627787;margin:7px 0}.decision-table td:nth-child(2){min-width:300px;font-weight:550}.scope-note{font-size:13px;color:#607384;line-height:1.8}.feature-note{margin-top:20px;padding:20px;border-left:3px solid #246fa3;background:#f2f6f8}@media(max-width:700px){.research-kpis{grid-template-columns:1fr 1fr;gap:10px}.research-kpis strong{font-size:25px}.research-kpis>div{padding:14px}.conclusion-list{grid-template-columns:1fr}.conclusion-list article:first-child{grid-column:auto}.score-summary{display:block}.score-summary strong{font-size:32px}.score-row{grid-template-columns:125px 1fr 42px;gap:8px}.research-table{min-width:800px}}`,
    overview: section(
      "conclusions",
      "01",
      "结论总览",
      "优先进入拍摄用途，先把一个主推款做扎实。",
      "以下七项结论遵循《Amazon产品调研》结构；页面实采、样本统计与产品规划在各项依据中区分。",
      `<div class="research-kpis"><div><strong>${n(a.rows.length)}</strong><span>九站商品记录 · ${n(p.sampleAsins)} 个ASIN</span></div><div><strong>${n(p.detailSuccess)}</strong><span>详情成功 / ${n(p.detailTarget)} 个站点商品</span></div><div><strong>$${n(a.marketBrief.us.segments.camera.median)}</strong><span>美国拍摄类价格中位</span></div><div><strong>${a.marketBrief.us.segments.camera.signal}</strong><span>美国拍摄类有月购提示商品</span></div></div><div class="conclusion-list">${s.conclusions.map((c) => `<article><div class="eyebrow">${e(c.module)}</div><h3>${e(c.judgment)}</h3><p>${e(c.evidence)}</p></article>`).join("")}</div>`,
    ),
    opportunities: section(
      "opportunities",
      "02",
      "机会排序与评分",
      "一个主攻方向，两个延展方向，一条独立产品线。",
      "排序综合购买线索、竞争位置、用户问题和内容复用形成；A/B/C为产品推进优先级，属于分析判断。",
      table(
        [
          "顺位 / 机会",
          "目标用户与竞品缺口",
          "建议价格与开发难度",
          "风险 / 机会等级",
        ],
        s.opportunities.map((o) => [
          `<b>${e(o.priority)}</b><p>${e(o.name)}</p><small>${e(o.evidence)}</small>`,
          `<b>${e(o.audience)}</b><p>${e(o.gap)}</p>`,
          `<b>${e(o.price)}</b><p>${e(o.difficulty)}</p>`,
          `<b>${e(o.level)}</b><p>${e(o.risk)}</p>`,
        ]),
      ) +
        `<div class="score-summary"><strong>${score.earned} / ${score.assessedWeight}</strong><div><b>主推方向 · 已评分维度加权分</b><p>已评分权重 ${score.assessedWeight}，本次范围权重 ${score.inScopeWeight}；分数为分析判断。不是百分制总分，也不是成功概率。</p></div></div><div class="grid2"><div class="panel"><h3>有证据支撑的维度</h3>${s.scoring
          .filter((x) => Number.isFinite(x.score))
          .map(
            (x) =>
              `<div class="score-row"><span>${e(x.factor)}<small> · 权重 ${x.weight}%</small></span><div class="score-track"><i style="width:${x.score}%"></i></div><b>${x.score}</b></div><p class="scope-note">${e(x.evidence)}</p>`,
          )
          .join(
            "",
          )}</div><div class="panel"><h3>评分怎么使用</h3><p>本轮评分回答“产品方向是否值得投入”，与下方 Go / No-Go 的阶段判断配合使用。原模型七个因子仍可在Excel逐项查看。</p><p>利润维度按要求不纳入；市场容量、供应链与合规/IP没有完整输入，保留未计分。未计分权重不转移给其他项目，完整模型的80/65/50分阈值不用于这组部分评分。</p><p class="scope-note">具体评分规则、证据和各项权重集中在Excel「机会评分」中，便于后续采用同一口径更新。</p></div></div>`,
    ),
    definition: `<h3 style="margin-top:32px">目标产品定义 · 从定位到交付物</h3>${table(
      ["模块", "建议定义", "业务理由"],
      s.definition.map((x) => [e(x.module), e(x.definition), e(x.reason)]),
    )}`,
    features: section(
      "features",
      "08",
      "高频功能与声明",
      "通用功能提供入场基础，具体使用体验形成产品差异。",
      `美国拍摄类 ${p.featureFrequency[0]?.denominator || 0} 件商品的标题与已取得卖点用于功能识别；图中是声明出现频次，不是性能认证或用户偏好调查。`,
      `<div class="grid2"><div class="panel"><h3>美国拍摄类 · 功能声明覆盖</h3>${p.featureFrequency.map((f) => `<div class="score-row"><span>${e(f.feature)}</span><div class="score-track"><i style="width:${(f.count / f.denominator) * 100}%"></i></div><b>${f.count}</b></div>`).join("")}<p class="caption">计数单位：商品；一件商品可有多个功能标签。标题与详情覆盖不一致，未识别不能视为没有该功能。</p></div><div class="panel"><h3>开发资源优先放在买家能体验到的地方</h3><p><b>基础能力：</b>拍摄、连接与手机导出构成主任务，商品页需要把这条路径完整讲清。</p><p><b>附加能力：</b>AI与翻译用于解释额外用途，同时列明应用、联网、语言和收费条件。</p><p><b>差异化交付：</b>原始画面、导出演示、尺寸图和充电指引，比增加抽象功能标签更有助于解释产品价值。</p><div class="feature-note">关键词和功能说明负责吸引正确买家；到手后的操作体验负责兑现承诺。</div></div></div>`,
    ),
    evidence: section(
      "evidence",
      "09",
      "需求信号与评论壁垒",
      "购买提示看当前线索，累计评价看竞争积累。",
      "两组榜单均为美国站本轮相关主产品样本的Top 8，按各自字段排序；不等于Amazon官方销量榜或全类目榜。",
      `<div class="grid2"><div class="panel"><h3>可见月购下限 Top 8</h3>${top(p.purchaseTop, "purchase")}<p class="caption">按可解析月购下限降序，同值按ASIN排序；无提示不当作零销量。</p></div><div class="panel"><h3>累计评价数 Top 8</h3>${top(p.reviewTop, "review")}<p class="caption">评价数反映积累，可能涉及变体合并；不等同于销量或上架时长。</p></div></div>`,
    ),
    risks: section(
      "risks",
      "11",
      "风险矩阵",
      "风险落实到产品动作和负责人。",
      "围绕首发拍摄主推款，优先处理会影响体验、页面承诺与上市交付的问题。",
      table(
        ["风险 / 等级", "依据与业务影响", "控制动作", "负责人 / 节点"],
        s.risks.map((r) => [
          `<b>${e(r.risk)}</b><small>${e(r.level)}</small>`,
          e(r.evidence),
          e(r.mitigation),
          `${e(r.owner)}<small>${e(r.status)}</small>`,
        ]),
      ),
    ),
    decision: section(
      "decision",
      "12",
      "Go / No-Go",
      "立项明确，首发聚焦，按产品表现扩展。",
      "以下决策区分产品立项、小批量启动和放量；按要求不含利润测算。",
      table(
        ["决策项", "当前建议", "执行依据"],
        s.gates.map((g) => [e(g.gate), e(g.decision), e(g.basis)]),
        "research-table decision-table",
      ),
    ),
  };
}
