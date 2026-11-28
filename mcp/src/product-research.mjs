// Governing schema: amazon-market-research/references/report_schema.md.
// All recommendations and scores are analyst judgments, never captured facts.
const camera = "拍摄或AI拍摄眼镜";
export function applyProductResearch(a, run = {}) {
  a.reportOptions = { ...run.reportOptions };
  a.reportProfile = {
    skill: "amazon-market-research",
    label: "Amazon产品调研",
    version: "4.0",
    exceptions: a.reportOptions.excludeProfit
      ? ["按用户要求不提供利润测算；利润权重不计分、不重分配"]
      : [],
  };
  a.detailCompletion = (run.marketRuns || []).map((m) => {
    const targets=m.strictTargetAsins||m.detailTargets||[];
    const successes=new Set((m.details||[]).filter(d=>d.status==='ok').map(d=>d.asin));
    const complete=targets.length>0&&targets.every(asin=>successes.has(asin));
    return {market:m.market,target:targets.length||null,
      status:complete?'completed':m.strictDetailStatus||(run.config?.detailMode==='all'?'partial':'sampled'),
      reason:complete?null:m.strictDetailStatus?(m.strictDetailReason||null):(m.stopReason==='reviews_login_required'?null:m.stopReason||null),
      attempted:m.strictDetailAttempts?.length??m.details?.length??0};
  });
  if (!a.marketBrief?.editorialReady) return a;
  const s = a.seller,
    b = a.marketBrief,
    u = b.us.segments,
    cs = u.camera;
  a.frameworkVersion = "amazon-market-research-4.0";
  s.profile = {
    ...s.profile,
    logic: "amazon-market-research / 判断、依据与产品决策",
    modules: s.profile.modules.filter(
      (x) => !a.reportOptions.excludeProfit || x !== "利润测算",
    ),
  };
  const mid = b.priceBands
    .slice(1, 3)
    .reduce((v, p) => ({ n: v.n + p.n, signal: v.signal + p.signal }), {
      n: 0,
      signal: 0,
    });
  const eligible = a.rows.filter(
    (r) =>
      r.contextEligible &&
      r.market === "US" &&
      (r.currency === "USD" || (r.currency == null && r.price == null)),
  );
  const main = eligible.filter(
    (r) => !["配件", "其他或待分类"].includes(r.cluster),
  );
  const target = main.filter((r) => r.cluster === camera);
  const med = (v) =>
    v == null ? "未显示" : Number(v.toFixed(2)).toLocaleString("en-US");
  const cases = s.reviewInsights.annotations.filter(
    (r) => r.cluster === camera,
  );
  const caseMarkets=[...new Set(cases.map(r=>r.market).filter(Boolean))].map(code=>a.marketSummaries?.find(m=>m.market===code)?.name||code).join('、')||'已记录';
  const factor = (factor, weight, score, evidence, rubric, status) => ({
    factor,
    weight,
    score,
    evidence,
    rubric,
    next: rubric,
    status: status || (score == null ? "未计分" : "分析判断"),
  });
  const competition =
    cs.lowSignal >= 10 && cs.reviewMedian < 100
      ? 65
      : cs.lowSignal >= 3
        ? 55
        : 35;
  const differentiation = cases.length >= 2 ? 75 : cases.length ? 55 : null;
  const pain = cases.length >= 3 ? 80 : cases.length ? 60 : null;
  s.scoring = [
    factor(
      "市场容量",
      20,
      null,
      `美国拍摄类 ${cs.signal}/${cs.n} 件有月购提示；可见月购下限合计 ${med(cs.lowerBound ?? target.reduce((n, r) => n + (r.purchaseLowerBound || 0), 0))}。`,
      `搜索样本没有市场总体分母；该项不以样本数量或月购下限代替市场容量。`,
    ),
    factor(
      "竞争强度",
      20,
      competition,
      `拍摄类评价中位 ${med(cs.reviewMedian)}；低于50评价且有购买提示 ${cs.lowSignal} 件。品牌词眼镜评价中位 ${med(u.brand.reviewMedian)}。`,
      "分数越高越有利：低评价有信号≥10件且同类评价中位<100记65；≥3件记55；其余35。规则为本报告分析尺度。",
    ),
    factor(
      "利润空间",
      20,
      null,
      a.reportOptions.excludeProfit
        ? "用户要求删除此部分。"
        : "本轮没有成本输入。",
      "原权重保留记录，不转移到其他维度。",
      a.reportOptions.excludeProfit ? "不纳入本次范围" : "未计分",
    ),
    factor(
      "差异化空间",
      15,
      differentiation,
      `${cases.length} 个${caseMarkets}页面拍摄类评论个案指向导出、应用说明或续航体验；首发可围绕“记录—导出—分享”组织功能与内容。`,
      "同类已摘要个案≥2记75；1个记55；0个不计分。评估方向清晰度，不代表现有样机已解决问题。",
    ),
    factor(
      "用户痛点清晰度",
      10,
      pain,
      `${s.reviewInsights.annotations.length} 个逐条摘要个案，其中拍摄类 ${cases.length} 个；保留 Review ID 与具体操作问题。`,
      "同类具体个案≥3记80；1–2个记60；0个不计分。个案支持问题定义，不外推发生率。",
    ),
    factor(
      "供应链可实现性",
      10,
      null,
      "已定义录制、导出、充电和佩戴要求；没有供应商样机与交付记录。",
      "不依据竞争商品在售就判定自身供应链可实现。",
    ),
    factor(
      "合规/IP风险",
      5,
      null,
      "拟开发型号及其证明文件尚未提供；风险控制动作见风险矩阵。",
      "不由商品上架、品牌词或卖点文字推定准入合格。",
    ),
  ];
  const scored = s.scoring.filter((f) => Number.isFinite(f.score));
  a.opportunityScore = {
    scope: "美国站 · 日常拍摄主推款",
    kind: "分析判断",
    earned: Number(
      scored.reduce((n, f) => n + (f.weight * f.score) / 100, 0).toFixed(2),
    ),
    assessedWeight: scored.reduce((n, f) => n + f.weight, 0),
    inScopeWeight: s.scoring
      .filter((f) => f.status !== "不纳入本次范围")
      .reduce((n, f) => n + f.weight, 0),
    total: null,
    note: "已评分维度单独展示；不归一化为百分制，不套用原技能80/65/50分的完整模型阈值。",
  };
  s.conclusions = [
    [
      "总体判断",
      "GO：优先立项美国中价位拍摄款，首发集中一个主推SKU。",
      `拍摄类 ${cs.n} 件，${cs.signal} 件有月购提示；${mid.n} 件落在 $50–99.99。英国做英语延展、日本做操作本地化，AR单独立项。`,
    ],
    [
      "需求强度",
      "现有样本支持“记录与分享”这个具体用途；中价位需求线索更集中。",
      `$50–99.99覆盖 ${mid.signal}/${cs.signal} 件带月购提示的拍摄商品。提示为可见购买下限，不是精确销量，也不是市场容量。`,
    ],
    [
      "竞争格局",
      "新品牌优先建立拍摄用途认知，品牌生态和AR显示分别比较。",
      `美国拍摄类价格中位 $${med(cs.median)}，品牌词眼镜 $${med(u.brand.median)}，AR显示 $${med(u.display.median)}；用途、价位与评价积累不同。`,
    ],
    [
      "价格结构",
      "建议 $69.99 主推，$59.99 作为后续入口，$89.99 承接可感知升级。",
      `美国 $50–99.99 的 ${mid.n}/${cs.n} 件拍摄商品提供定价参照；以上为产品规划价，Coupon原文另列，未把标价等同成交价。`,
    ],
    [
      "评论壁垒",
      "拍摄类存在低评价进入窗口，优先拆解“低评价＋有购买提示”的商品。",
      `拍摄类评价中位 ${med(cs.reviewMedian)}，${cs.low} 件低于50评价，其中 ${cs.lowSignal} 件有月购提示；低评价不代表新品。`,
    ],
    [
      "产品机会",
      "把“拍得出、传得走、戴得住”作为首发产品标准。",
      `拍摄类评论个案涉及文件导出、应用入口与下载/续航；相邻音频类个案补充通话、充电及镜腿压力线索。具体摘要集中在样本数据。`,
    ],
    [
      "主要风险",
      "优先管理应用链路与功能承诺；录制提示、售后和品牌使用同步纳入产品。",
      "商品宣称不是实测性能；应用/订阅边界、摄像隐私、充电可靠性、退货问题和品牌词使用分别设置负责人与交付物。",
    ],
  ].map(([module, judgment, evidence]) => ({ module, judgment, evidence }));
  s.executive = s.conclusions[0].judgment;
  const mk = (code) => b.markets.find((m) => m.market === code).segments.camera;
  const example = (market, cluster) =>
    a.rows
      .filter(
        (r) =>
          r.market === market && r.cluster === cluster && r.contextEligible,
      )
      .sort((x, y) => (y.purchaseLowerBound || 0) - (x.purchaseLowerBound || 0))
      .slice(0, 3);
  s.opportunities = [
    {
      name: "美国：日常拍摄与手机分享",
      audience: "旅行、遛宠与日常记录者；需要免手持第一视角",
      gap: "同类评论个案出现文件传不出、应用入口不一致和下载慢；可把导出操作做成明确的产品价值。",
      hypothesis:
        "主张“随手记录，轻松存进手机”，用完整实拍和导出演示建立信任。",
      price: "USD 69.99 主推；规划区间 59.99–89.99",
      difficulty: "中高：摄像、应用、供电与结构需要协同",
      risk: "高：应用链路、功能预期、拍摄隐私",
      level: "A · 优先立项",
      priority: "P1 · 首发",
      evidence: `美国 ${cs.n} 件拍摄类，${cs.lowSignal} 件低评价且有购买提示；中价带 ${mid.signal} 件有提示。`,
      market: "US",
      cluster: camera,
    },
    {
      name: "英国：成熟拍摄方案延展",
      audience: "英语市场的日常记录用户；强调版本差异与易用性",
      gap: "可复用美国的功能与内容资产；在镜片、存储或配件上表达版本差异。此项属于供给策略判断。",
      hypothesis: "沿用同一拍摄平台，主页面讲清楚内容物、导出路径和保修入口。",
      price: "GBP 59.99 主推；规划区间 50–80",
      difficulty: "中：硬件复用，本地包装与服务独立",
      risk: "中高：价格竞争、售后和本地准入",
      level: "B · 第二顺位",
      priority: "P2 · 美国方案稳定后",
      evidence: `英国 ${mk("UK").n} 件拍摄类，价格中位 £${med(mk("UK").median)}；低评价有提示 ${mk("UK").lowSignal} 件。`,
      market: "UK",
      cluster: camera,
    },
    {
      name: "日本：操作友好的本地化拍摄款",
      audience: "希望快速上手的日常记录用户；重视说明与佩戴信息",
      gap: "把首次配对、按钮操作、相册导出和手机兼容集中成日语图解；这是本地化产品建议，不认定所有竞品缺失日语。",
      hypothesis:
        "功能命名直接，演示从开机到保存相册；尺寸与应用支持信息前置。",
      price: "JPY 9,980 主推；约一万日元定位",
      difficulty: "中高：日语内容、应用支持与佩戴适配",
      risk: "中高：操作预期与本地售后",
      level: "B · 专项推进",
      priority: "P3 · 本地化后",
      evidence: `日本 ${mk("JP").n} 件拍摄类，价格中位 ¥${med(mk("JP").median)}；${mk("JP").signal} 件显示月购提示。`,
      market: "JP",
      cluster: camera,
    },
    {
      name: "AR显示：独立产品线",
      audience: "便携观影、游戏与移动显示需求",
      gap: "其用户任务是显示和设备连接，与拍摄记录的购买理由不同；需独立产品、兼容矩阵和内容。",
      hypothesis: "从已有光学和设备兼容能力出发，仅在具备相应团队时推进。",
      price: `以美国同类中位 USD ${med(u.display.median)} 为参照，单独定义版本`,
      difficulty: "高：光学、显示、适配与服务",
      risk: "高：视觉体验、兼容与售后复杂度",
      level: "C · 条件储备",
      priority: "P4 · 不与拍摄首发捆绑",
      evidence: `美国 AR 样本 ${u.display.n} 件、价格中位 $${med(u.display.median)}、评价中位 ${med(u.display.reviewMedian)}。`,
      market: "US",
      cluster: "AR显示眼镜",
    },
  ].map((o, i) => ({
    ...o,
    order: i + 1,
    sample: a.rows.filter(
      (r) => r.market === o.market && r.cluster === o.cluster,
    ).length,
    examples: example(o.market, o.cluster),
    kind: "分析判断",
  }));
  s.definition = [
    [
      "目标定位",
      "美国 $69.99 日常拍摄主推款；一句话主张：随手记录，轻松存进手机。",
      `同类价格中位 $${med(cs.median)}；$50–99.99 存在较集中的商品与购买提示。`,
    ],
    [
      "核心功能",
      "实体录制操作、可见录制指示、稳定拍摄、手机文件导出；商品页、包装与应用入口统一。",
      "文件导出和应用说明的具体问题已出现在拍摄类评论个案中，值得优先投入。",
    ],
    [
      "可选升级",
      "建议主推组合为32GB存储、可换镜片和收纳保护；后续升级组合为64GB与变色镜片。翻译/AI作为附加能力单独说明。以上均为开发规划。",
      "版本差异需要买家可识别；语言数量和AI标签本身难解释更高售价。",
    ],
    [
      "硬件要求",
      "建议以8MP拍照、1080P视频、实体录制键和可见录制指示为开发基线；连续录像时长、机身重量、存储和镜框尺寸分别列明。照片插值分辨率与视频规格分开表述。",
      "美国样本已有8MP/1080P声明，英国参照款出现32GB与变色镜片组合；作为产品规划参照，不等于自有样机已具备这些性能。",
    ],
    [
      "内容要求",
      "主图说明记录场景；视频展示原片与完整导出；详情集中列兼容手机、应用入口、联网/订阅条件、尺寸与售后路径。",
      "先解决用途认知和操作预期，再解释附加功能；减少到手后的理解成本。",
    ],
    [
      "不建议",
      "首发同时铺九站多套SKU；以品牌词做自主品牌背书；宣传未实测的全场景翻译、无边界AI能力或隐蔽拍摄。",
      "首发资源集中于一个可复用拍摄平台，避免内容分散和过高功能预期。",
    ],
  ].map(([module, definition, reason]) => ({ module, definition, reason }));
  s.risks = [
    [
      "合规与产品文件",
      "高",
      "拍摄款涉及无线连接、电池和充电；商家页面不能作为拟开发型号的证明文件。",
      "按首发国家与最终型号建立适用要求及文件清单；产品型号、供应商文件、标签和说明书保持一致，上市前完成审核。",
      "产品/合规",
      "上市前交付",
    ],
    [
      "拍摄与隐私",
      "高",
      "摄像是核心功能；使用者和被拍摄者对录制状态的理解会影响接受度。",
      "保持可见录制提示；说明适用使用场景、应用权限和删除路径，内容不宣传隐蔽拍摄。",
      "产品/内容",
      "设计阶段落实",
    ],
    [
      "应用稳定与功能承诺",
      "高",
      "评论个案涉及无法导出、应用说明不符、下载慢；商家参数不能证明实际体验。",
      "以配对→录制→导出→保存相册为验收链；统一应用下载入口，列清手机兼容、联网与订阅边界；建立故障处理路径。",
      "研发/客服",
      "首发核心门槛",
    ],
    [
      "退货与使用体验",
      "中高",
      "个案涉及续航、充电、镜腿压力及拾音；跨类型主题频次不能当作退货率。",
      "单列录像/播放/待机时长；展示佩戴尺寸；包装加入充电和导出指引，售后按问题类型记录并回传产品团队。",
      "质量/客服",
      "随首批持续跟踪",
    ],
    [
      "IP与品牌词",
      "高",
      "搜索中存在 Meta、Ray-Ban、Oakley 等品牌词样本；品牌提及只用于竞品区分。",
      "自主品牌的标题、图片、包装和关键词独立审核；外观、商标和兼容性措辞按实际授权与证据处理。",
      "法务/运营",
      "发布前完成",
    ],
  ].map(([risk, level, evidence, mitigation, owner, status]) => ({
    risk,
    level,
    evidence,
    mitigation,
    owner,
    status,
  }));
  s.gates = [
    [
      "是否进入",
      "GO：美国日常拍摄方向立项；先聚焦一个 $69.99 主推SKU。",
      "依据中价位购买提示、低评价进入窗口与具体操作问题；这是产品方向判断，不替代上市准入或放量决定。",
    ],
    [
      "首单建议",
      "采用一个主推款、小批量单站启动；基础款与升级款先作为版本规划。",
      "首单数量由供应商MOQ、交期与卖家预算确定，本报告不凭搜索样本指定件数。",
    ],
    [
      "放量条件",
      "核心操作链稳定，兼容与功能说明一致，充电/导出问题能被售后闭环处理。",
      "建议批次验收使用同一手机兼容清单和完整操作录像；复盘实际退货原因后再扩SKU与英国站。",
    ],
    [
      "停止条件",
      "出现可复现的核心功能失败、无法修复的应用依赖，或关键产品/品牌文件不能匹配。",
      "暂停对应版本；先消除具体故障和错误声明，避免靠加大投放掩盖产品问题。",
    ],
    [
      "立项门槛",
      "锁定美国、日常记录场景、主推价格、核心功能与负责人；样机交付物包含原片、导出演示、尺寸和手机兼容清单。",
      "按照目标产品定义执行；日本另做日语操作资料，AR另建产品项目。",
    ],
  ].map(([gate, decision, basis]) => ({ gate, decision, basis }));
  a.productResearch = {
    factsLabel: "Amazon页面实采",
    calculationsLabel: "样本统计",
    judgmentsLabel: "产品规划与分析判断",
    featureFrequency: [...new Set(target.flatMap((r) => r.features))]
      .map((feature) => ({
        feature,
        count: target.filter((r) => r.features.includes(feature)).length,
        denominator: target.length,
      }))
      .sort((x, y) => y.count - x.count),
    purchaseTop: main
      .filter((r) => r.purchaseLowerBound > 0)
      .sort(
        (x, y) =>
          y.purchaseLowerBound - x.purchaseLowerBound ||
          String(x.asin).localeCompare(String(y.asin)),
      )
      .slice(0, 8),
    reviewTop: main
      .filter((r) => Number.isFinite(r.reviewCount))
      .sort(
        (x, y) =>
          y.reviewCount - x.reviewCount ||
          String(x.asin).localeCompare(String(y.asin)),
      )
      .slice(0, 8),
    sampleAsins: new Set(a.rows.map((r) => r.asin)).size,
    detailSuccess: new Set(
      a.details
        .filter((d) => d.status === "ok")
        .map((d) => d.market + ":" + d.asin),
    ).size,
    detailTarget: new Set(a.rows.map((r) => r.market + ":" + r.asin)).size,
  };
  a.methodology = a.methodology.map((t) =>
    t.includes("详情为有界抽样")
      ? "本轮尝试补齐每个站点的样本ASIN详情；失效页面、超时和访问限制保留于来源日志，不能计为详情成功。"
      : t,
  );
  b.conclusions = s.conclusions;
  b.definition = s.definition;
  // The previous six-layer supplemental narrative is not the governing schema.
  s.framework = [];
  a.framework = [];
  return a;
}
