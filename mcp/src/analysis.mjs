import { MARKETS, marketOf } from "./markets.mjs";
import { readFullArtifact } from "./storage.mjs";
import { buildSellerAnalysis } from "./seller-analysis.mjs";
import { parsePage } from "./parser.mjs";
import {buildMarketBrief} from "./market-brief.mjs";
import {applyProductResearch} from "./product-research.mjs";
export const FRAMEWORK_VERSION = "local-amazon-skills-3.0";
const median = (xs) => {
  const a = xs.filter(Number.isFinite).sort((a, b) => a - b);
  return a.length
    ? a.length % 2
      ? a[(a.length - 1) / 2]
      : (a[a.length / 2 - 1] + a[a.length / 2]) / 2
    : null;
};
export function parseCount(raw) {
  if (!raw) return null;
  const text = String(raw)
    .replace(/[\u00a0\u202f]/g, " ")
    .trim();
  const hit = text.match(/(\d[\d.,\s]*?)\s*(万|千|[kKmM])\+?(?:\s|$|人|件|回)/);
  if (hit) {
    const n = Number(hit[1].replace(/\s/g, "").replace(",", "."));
    return Number.isFinite(n)
      ? n * { 万: 10000, 千: 1000, k: 1000, m: 1000000 }[hit[2].toLowerCase()]
      : null;
  }
  const nums = text.match(/\d[\d,.\s]*/g);
  if (!nums || nums.length !== 1) return null;
  const n = nums[0].trim();
  if (!/^\d{1,3}(?:[., ]\d{3})*$|^\d+$/.test(n)) return null;
  return Number(n.replace(/[.,\s]/g, ""));
}
export function purchaseSignal(raw) {
  if (!raw) return null;
  if (!/month|mois|monat|mese|mes|か月|ヶ月|過去1|過去１/i.test(raw))
    return null;
  const cleaned = raw.replace(
    /(?:過去|past|last)\s*[1１]\s*(?:か月|ヶ月|month)/i,
    "",
  );
  return parseCount(cleaned);
}
export function explicitlyNoCamera(text) {
  return /\b(?:without|no)\s+(?:a\s+|built[ -]in\s+)?camera\b|\b(?:do(?:es)?\s+not|don['’]t|doesn['’]t)\s+(?:include|have|contain|feature)\s+(?:a\s+|any\s+|built[ -]in\s+)?camera\b|ohne\s+Kamera|keine\s+Kamera|sans\s+cam[eé]ra|senza\s+fotocamera|sin\s+c[aá]mara|カメラ(?:非搭載|なし)|カメラは搭載していません/i.test(String(text||''));
}
export function classifyProduct(title, bullets = []) {
  const s = String(title || "");
  const noCamera=explicitlyNoCamera(s+' '+bullets.join(' '));
  const all = (s + " " + bullets.join(" ")).replace(/\b(?:without|no)\s+camera\b|ohne\s+Kamera|sans\s+cam[eé]ra/gi, " ");
  if (!/glasses|brill|occhial|gafas|lunett|グラス|メガネ|眼鏡|眼镜|ray.?ban|oakley|XREAL|VITURE/i.test(s))
    return { cluster: "其他或待分类", basis: "标题未确认是眼镜；不由AI等通用词推断品类" };
  if (
    /\b(?:case for|lens protector for|strap for|replacement lenses for)\b|^(?:charging|carrying) case|替换镜片|交換用レンズ|収納ケース|étui pour|custodia per|funda para|メガネ拭き|クリーニングクロス|眼镜布/i.test(
      s,
    )
  )
    return { cluster: "配件", basis: "标题规则" };
  if (/cleaning cloth|lens cleaner|microfibre cloth|microfiber cloth|reinigungstuch|chiffon.*nettoyage/i.test(s) && !/smart glasses|AI glasses|bluetooth/i.test(s))
    return {cluster:"配件",basis:"清洁用品，不纳入智能眼镜主产品"};
  if (/ray.?ban|oakley|\bmeta\b/i.test(s) && /\bmeta\b|\bAI\b|smart|camera|connected/i.test(all))
    return { cluster: "Meta/Ray-Ban/Oakley 品牌词眼镜", basis: "标题品牌词规则；不证明品牌授权或正品身份" };
  if (
    /\b(?:AR|XR|XREAL|VITURE|display glasses)\b|显示眼镜|ディスプレイ|écran virtuel/i.test(all) || /glasses.{0,20}display|brill.{0,20}display|micro.?oled|oled.{0,15}display/i.test(s)
  )
    return { cluster: "AR显示眼镜", basis: "标题与卖点声明" };
  if (
    !noCamera && /cam[eé]ra|recording|videoaufnah|\d[kK]\s*(?:HD\s*)?(?:video|photos?)|\d{3,4}p\s*video|\d+\s*mp\b|\b(?:take|capture|shoot)\s+(?:\w+\s+){0,2}photos?\b|カメラ|録画|摄像|拍摄|fotocamera|cámara|Kamera/i.test(
      all,
    )
  )
    return { cluster: "拍摄或AI拍摄眼镜", basis: "标题与卖点声明" };
  if (
    /\bAI\b|\bKI\b|ChatGPT|translat|traduc|übersetz|翻訳|人工知能|智能助手|intelligenza artificiale|intelligence artificielle/i.test(
      all,
    )
  )
    return { cluster: "AI助手或翻译眼镜", basis: "标题与卖点声明；功能未实测" };
  if (/bluetooth|audio|speaker|音频|オーディオ|lautsprecher|altavoz/i.test(all))
    return { cluster: "音频眼镜", basis: "标题与卖点声明" };
  return { cluster: "其他或待分类", basis: "信息不足，需人工核验" };
}
const rules = [
  ["拍摄", /camera|recording|カメラ|摄像|fotocamera|cámara|Kamera/i],
  ["翻译", /translat|翻译|翻訳|traduc|übersetz/i],
  ["开放式音频", /open.ear|speaker|音频|オーディオ|lautsprecher/i],
  ["防水", /waterproof|water.resistan|IPX\d|防水/i],
  ["显示", /display|screen|écran|pantalla|ディスプレイ|显示/i],
  ["AI助手", /ChatGPT|\bAI\b|\bKI\b|assistant|人工知能/i],
];
export function normalizeCard(card, page, detail, taxonomy = "ai_glasses") {
  const p = detail?.status === "ok" ? detail?.data?.product : null;
  const title = p?.title || card.title;
  const features = rules
    .filter(([feature, r]) =>
      (feature!=='拍摄'||!explicitlyNoCamera((title||'')+' '+(p?.bullets||[]).join(' '))) && r.test((title || "") + " " + (p?.bullets || []).join(" ")),
    )
    .map(([k]) => k);
  const market = marketOf(page.market),
    cv = page.source?.contextValidation;
  const c =
    taxonomy === "ai_glasses"
      ? classifyProduct(title, p?.bullets)
      : { cluster: "品类样本（待细分）", basis: "未应用专用品类规则" };
  return {
    market: market.code,
    asin: card.asin || null,
    title: title || null,
    searchTitle: card.title || null,
    image: card.image || null,
    titleBasis: p?.title ? "detail_title" : "search_title",
    keyword: page.researchKeyword || page.params?.keyword || null,
    pageNumber: page.researchPage || page.params?.page || 1,
    badges: card.badges || card.badgeRaw || null,
    premiumBrandMention: /ray.?ban|oakley|\bmeta\b/i.test(title || ""),
    url:
      card.url ||
      (card.asin ? `https://www.${market.domain}/dp/${card.asin}` : null),
    urlBasis: card.url ? "observed" : "constructed_from_observed_asin",
    sourceUrl: page.source?.url,
    capturedAt: page.source?.capturedAt,
    artifactId: page.artifactId,
    pageOperation: page.operation,
    indexInPage: card.index,
    price: card.price?.value ?? null,
    priceRaw: card.price?.raw ?? null,
    currency: card.price?.currency ?? null,
    currencyBasis: card.price?.currencySource ?? null,
    contextEligible: cv?.eligibleForLocalComparison === true,
    contextReasons: cv?.reasons || ["validation_missing"],
    postal: page.source?.location?.requestedPostalCode || null,
    delivery: page.source?.location?.observedHeader || null,
    rating: card.rating ?? null,
    reviewCount: parseCount(card.ratingCountRaw),
    reviewCountRaw: card.ratingCountRaw || null,
    purchaseRaw: card.boughtRecentlyRaw || null,
    purchaseLowerBound: purchaseSignal(card.boughtRecentlyRaw),
    sponsored: card.sponsored === true,
    coupon: card.couponRaw || null,
    cluster: c.cluster,
    classificationBasis: c.basis,
    features,
    brand: p?.brand || null,
    brandBasis: p?.brand ? "detail_byline_raw" : "not_observed",
    detailStatus: detail?.status || "not_requested",
    detailArtifactId: detail?.artifactId || null,
    detailCapturedAt: detail?.source?.capturedAt || null,
    detailSourceUrl: detail?.source?.url || null,
    detailContextEligible:
      detail?.source?.contextValidation?.eligibleForLocalComparison === true,
    availability: p?.availability || null,
    bullets: p?.bullets || [],
    bsr: p?.bestSellerRank || [],
    seller: p?.seller || null,
    shipping: p?.shipping || null,
  };
}
export function applyRecordedStatusCorrection(r,note) {
  // Only downgrade the known false challenge. A normal-looking HTML page does
  // not establish successful loading or field coverage after a timeout.
  return r.status==='challenge'&&note?.capturedStatus==='challenge'&&note.reclassified==='http_error'
    ? {...r,capturedStatus:r.status,status:'http_error'} : r;
}
export async function analyzeRun(run) {
  const corrections=new Map((run.correctionNotes||[]).map(x=>[x.artifactId,x]));
  const corrected=r=>applyRecordedStatusCorrection(r,corrections.get(r.artifactId));
  const rawRows = [],
    audit = [],
    marketSummaries = [],
    framework = [],
    details = [], reviews = [], ranks = [];
  const taxonomy = /AI.*(?:眼镜|glasses)|smart glasses|智能眼镜/i.test(
    run.topic || "",
  )
    ? "ai_glasses"
    : "generic";
  const auditSeen = new Set();
  for (const item of run.marketRuns) {
    const byAsin = new Map();
    for (const d of item.details || []) {
      if (d.artifactId) {
        const r = corrected(await readFullArtifact(d.artifactId, "result"));
        if (r.status==='ok' && r.data?.product || !byAsin.has(d.asin) || byAsin.get(d.asin).status!=='ok') byAsin.set(d.asin, r);
        let inlineReviews=r.data?.reviews || [];
        let reprocessed=false;
        if(inlineReviews.some(x=>!x.body)) {
          const html=await readFullArtifact(d.artifactId,"html");
          inlineReviews=parsePage(html,{url:r.source?.url,market:marketOf(item.market),operation:"product"}).reviews;
          reprocessed=true;
        }
        if(inlineReviews.length) reviews.push({market:item.market,asin:d.asin,artifactId:d.artifactId,status:r.status,source:r.source,scope:"product_inline_reviews",reprocessedFromSavedHtml:reprocessed,reviews:inlineReviews});
        details.push({
          market: item.market,
          asin: d.asin,
          status: r.status,
          artifactId: d.artifactId,
          source: r.source,
          product: r.data?.product || null,
        });
      }
    }
    let pages = [];
    const searches = [{ artifactId: item.searchArtifactId, keyword: item.keyword }, ...(item.searches || [])];
    const pageSeen = new Set();
    for (const search of searches) {
      if (!search.artifactId) continue;
      const r = await readFullArtifact(search.artifactId, "result");
      for (const [index, p] of (r.pages || [r]).entries()) {
        if (pageSeen.has(p.artifactId)) continue;
        pageSeen.add(p.artifactId);
        pages.push({ ...p, researchKeyword: search.keyword, researchPage: index + 1 });
      }
    }
    for (const p of pages)
      for (const card of p.data?.products || [])
        rawRows.push(normalizeCard(card, p, byAsin.get(card.asin), taxonomy));
    for (const id of [...new Set(item.artifactIds || [])]) {
      const r = corrected(await readFullArtifact(id, "result"));
      for (const p of r.pages || [r]) {
        if (auditSeen.has(p.artifactId)) continue;
        auditSeen.add(p.artifactId);
        audit.push({
          market: item.market,
          operation: p.operation,
          status: p.status,
          capturedStatus: p.capturedStatus || p.status,
          artifactId: p.artifactId,
          url: p.source?.url || null,
          capturedAt: p.source?.capturedAt || null,
          context: p.source?.contextValidation || null,
          products: p.data?.products?.length || 0,
          coverage: p.coverage,
        });
        if (p.operation === "reviews") reviews.push({ market: item.market, artifactId: p.artifactId, status: p.status, source: p.source, reviews: p.data?.reviews || [] });
        if (["bestsellers", "new_releases", "movers_shakers", "category"].includes(p.operation)) ranks.push({market:item.market, operation:p.operation, status:p.status, artifactId:p.artifactId, source:p.source, products:p.data?.products || [], navigation:p.data?.navigation || []});
      }
    }
  }
  const rows = deduplicateSnapshots(rawRows);
  const duplicates = rawRows.length - rows.length;
  for (const item of run.marketRuns) {
    const market = marketOf(item.market),
      rs = rows.filter((r) => r.market === market.code),
      valid = rs.filter(
        (r) =>
          r.contextEligible &&
          r.currency === market.currency &&
          typeof r.price === "number",
      ),
      classified = rs.filter(
        (r) => r.cluster !== "配件" && r.cluster !== "其他或待分类",
      );
    const clusterCounts = Object.fromEntries(
      [...new Set(rs.map((r) => r.cluster))].map((c) => [
        c,
        rs.filter((r) => r.cluster === c).length,
      ]),
    );
    const priceByCluster = Object.entries(clusterCounts).map(([cluster, n]) => {
      const xs = valid.filter((r) => r.cluster === cluster);
      return {
        market: market.code,
        cluster,
        sample: n,
        eligiblePriced: xs.length,
        currency: market.currency,
        medianPrice: median(xs.map((r) => r.price)),
        medianReviews: median(
          xs.map((r) => r.reviewCount).filter((x) => x !== null),
        ),
      };
    });
    const issues = [];
    if (item.configuration?.status !== "ready")
      issues.push("配送地或币种尚未完成核验");
    if (
      item.searchCoverage?.stopReason &&
      !["max_pages", "no_next_url", "end_of_pagination"].includes(
        item.searchCoverage.stopReason,
      )
    )
      issues.push("翻页终止：" + item.searchCoverage.stopReason);
    if (rs.length < 100) issues.push("独立ASIN样本未达100条");
    if (
      (item.details || []).filter((x) => x.status === "ok").length <
      Math.min(10, rs.length)
    )
      issues.push("详情覆盖不足");
    const summary = {
      market: market.code,
      name: market.name,
      currency: market.currency,
      keyword: item.keyword,
      configuration: item.configuration?.status || "not_checked",
      postal: item.configuration?.location?.requestedPostalCode || null,
      delivery: item.configuration?.validation?.delivery || "unverified",
      currencyStatus:
        item.configuration?.validation?.currency?.status || "unobserved",
      rawCount: rawRows.filter((r) => r.market === market.code).length,
      uniqueCount: rs.length,
      classifiedCount: classified.length,
      eligiblePriced: valid.length,
      detailsRequested: new Set((item.details || []).map(x=>x.asin)).size,
      detailsSucceeded: new Set((item.details || []).filter((x) => x.status === "ok").map(x=>x.asin)).size,
      clusterCounts,
      priceByCluster,
      medianReviewCount: median(
        rs.map((r) => r.reviewCount).filter((x) => x !== null),
      ),
      sponsoredObserved: rs.filter((r) => r.sponsored).length,
      purchaseLabelsObserved: rs.filter((r) => r.purchaseRaw).length,
      comparablePurchaseLowerBound: rs
        .filter((r) => r.contextEligible && r.purchaseLowerBound !== null)
        .reduce((a, b) => a + b.purchaseLowerBound, 0),
      purchaseSignalsParsed: rs.filter(
        (r) => r.contextEligible && r.purchaseLowerBound !== null,
      ).length,
      stopReason:
        item.stopReason || item.searchCoverage?.stopReason || item.status,
      decision: issues.length ? "待补证" : "基础采样门槛通过",
      issues,
    };
    marketSummaries.push(summary);
    const featureCounts = Object.fromEntries(
      rules.map(([k]) => [k, rs.filter((r) => r.features.includes(k)).length]),
    );
    const priceEvidence = priceByCluster
      .filter((g) => g.eligiblePriced)
      .map(
        (g) =>
          `${g.cluster}：${g.eligiblePriced} 条可比价格，中位 ${g.medianPrice.toFixed(2)} ${g.currency}`,
      )
      .join("；");
    const evidence = `${rs.length} 条去重样本，${valid.length} 条价格通过地区与币种校验，${summary.detailsSucceeded}/${summary.detailsRequested} 条详情成功。`;
    const items = [
      [
        "需求",
        summary.purchaseLabelsObserved
          ? `观察到 ${summary.purchaseLabelsObserved} 条购买提示；地区核实且能解析月窗口的 ${summary.purchaseSignalsParsed} 条，可见月购下限合计 ${summary.comparablePurchaseLowerBound}。`
          : "购买提示证据不足。",
        "页面提示只代表可见购买信号，不能用于推算全市场规模。",
        "补充多关键词与连续时间快照，再验证需求。",
      ],
      [
        "搜索流量",
        `样本识别到 ${summary.sponsoredObserved} 条广告标识。`,
        "广告展示是竞争线索，不是流量或投放成本。",
        "分别比较自然位与广告位；增加品牌词和场景词。",
      ],
      [
        "竞争结构",
        Object.entries(clusterCounts)
          .map(([k, v]) => `${k} ${v} 条`)
          .join("；") || "未取得商品样本。",
        "搜索样本可能包含不同购买需求；各类型分别比较价格和评论壁垒。",
        "优先确认目标类型，人工核验功能声明。",
      ],
      [
        "产品路径",
        `${summary.detailsSucceeded} 条详情可用于规格分析。${
          taxonomy === "ai_glasses"
            ? "文本功能声明：" +
              Object.entries(featureCounts)
                .filter(([, v]) => v)
                .map(([k, v]) => k + " " + v + " 条")
                .join("；")
            : ""
        }`,
        "标题与卖点是商家声明；不能直接证明产品实际性能。",
        "对目标竞品补齐详情、评论及样机测试。",
      ],
      [
        "SKU结构",
        valid.length ? priceEvidence : "缺少可直接比较的本地价格。",
        "不同功能、配件与主产品的成本和客群不同。",
        "按功能类型制定入门与主力SKU，待成本填写后核算利润。",
      ],
      [
        "运营执行",
        summary.decision + "。" + issues.join("；"),
        "当前结论限定于采集样本。",
        "补齐地区校验、评论痛点、成本和目标市场合规审查后再决策。",
      ],
    ];
    for (const [layer, judgment, meaning, action] of items)
      framework.push({
        market: market.code,
        layer,
        judgment,
        evidence,
        meaning,
        action,
        type: "sample_based_judgment",
      });
  }
  const priceGroups = marketSummaries.flatMap((m) => m.priceByCluster);
  const analysis = {
    schemaVersion: "3.0.0",
    taxonomy,
    frameworkVersion: FRAMEWORK_VERSION,
    runId: run.runId || "nine-market-validation",
    topic: run.topic || "AI眼镜",
    createdAt: new Date().toISOString(),
    captureStartedAt: audit.map(x=>x.capturedAt).filter(Boolean).sort()[0] || run.startedAt,
    captureFinishedAt: audit.map(x=>x.capturedAt).filter(Boolean).sort().at(-1) || run.finishedAt || null,
    scope: "Amazon public-page sample; no exact sales, traffic or market share",
    rawRows,
    rows,
    details,
    reviews,
    statusCorrections:run.correctionNotes || [],
    reviewAnnotations:run.reviewAnnotations || [],
    ranks,
    audit,
    marketSummaries,
    priceGroups,
    framework,
    quality: {
      raw: rawRows.length,
      deduplicated: rows.length,
      duplicatesRetainedInRaw: duplicates,
      verifiedLocalPriceRecords: rows.filter(
        (r) =>
          r.contextEligible &&
          r.price !== null &&
          r.currency === marketOf(r.market).currency,
      ).length,
      failedPages: audit.filter((a) => a.status !== "ok").length,
    },
    methodology: [
      "原始卡片保留全部曝光；分析按站点、ASIN、币种与标准化邮编去重，取最新快照。关键词曝光单独计算，不重复累加同ASIN购买提示。",
      "价格不换汇；仅在配送地和币种通过核验的同站点、同类型样本内比较。",
      "商品类型和特征为文本规则分类，需人工核验；品牌只使用详情页byline原文。",
      "购买提示保留原文，无法可靠识别时间窗口或数值时不换算。",
      "详情为有界抽样；未采集的评论痛点、成本、合规信息保持待补证。",
      "决策为样本证据是否足以进入产品验证，不是自动投资或备货建议。",
    ],
  };
  const seller=buildSellerAnalysis(analysis);
  // Public share exports reference full text in retained artifacts instead of
  // reproducing whole customer reviews and profile/UI text.
  analysis.reviews=reviews.map(p=>({...p,reviews:p.reviews.map(r=>({id:r.id,rating:r.rating,dateRaw:r.dateRaw,verifiedPurchase:r.verifiedPurchase,variationRaw:r.variationRaw,url:r.url,bodyAvailable:!!r.body,fullTextArtifactId:p.artifactId}))}));
  const result={ ...analysis, seller };
  result.marketBrief=buildMarketBrief(result);
  if(result.marketBrief.editorialReady){
    result.seller.conclusions=result.marketBrief.conclusions;
    result.seller.executive=result.marketBrief.conclusions[0].judgment;
    result.seller.definition=result.marketBrief.definition;
  }
  if(run.strictSkill==='amazon-market-research'||run.reportOptions?.excludeProfit)applyProductResearch(result,run);
  return result;
}

export function deduplicateSnapshots(rawRows) {
  const latest = new Map();
  for (const r of rawRows) {
    const key = [r.market, r.asin || `${r.artifactId}:${r.indexInPage}`, r.currency, String(r.postal || "").replace(/\s/g, "").toUpperCase()].join("|");
    if (!latest.has(key) || String(r.capturedAt || "") >= String(latest.get(key).capturedAt || "")) latest.set(key, r);
  }
  return [...latest.values()];
}

export function selectDetailAsins(cards, limit) {
  const unique=[...new Map(cards.filter(c=>c.asin).map(c=>[c.asin,c])).values()];
  const groups=new Map();
  for (const c of unique) {const type=classifyProduct(c.title).cluster;if(!groups.has(type))groups.set(type,[]);groups.get(type).push(c);}
  const selected=[];
  const add=(c)=>{if(c&&!selected.includes(c.asin)&&selected.length<limit)selected.push(c.asin);};
  for(const g of groups.values()) g.sort((a,b)=>(parseCount(b.ratingCountRaw)??-1)-(parseCount(a.ratingCountRaw)??-1));
  for(const q of [0,.5,1]) for(const g of groups.values()) add(g[Math.floor((g.length-1)*q)]);
  for(const c of unique)add(c);
  return selected;
}
