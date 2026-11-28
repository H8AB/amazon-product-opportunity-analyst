import test from "node:test";
import assert from "node:assert/strict";
import { applyProductResearch } from "../src/product-research.mjs";
import { classifyProduct, normalizeCard } from "../src/analysis.mjs";
const camera = "拍摄或AI拍摄眼镜";
function input(cases = 3) {
  const seg = {
    n: 50,
    priced: 50,
    median: 70,
    reviewMedian: 30,
    low: 20,
    lowSignal: 12,
    signal: 24,
    lowerBound: 1200,
  };
  const segments = {
    camera: seg,
    brand: { ...seg, median: 300, reviewMedian: 700 },
    display: { ...seg, median: 330 },
    audio: seg,
    assistant: seg,
  };
  return {
    rows: [
      {
        market: "US",
        asin: "TEST",
        contextEligible: true,
        currency: "USD",
        price: 70,
        cluster: camera,
        features: ["拍摄"],
        reviewCount: 30,
        purchaseLowerBound: 50,
      },
    ],
    details: [
      { market: "US", asin: "TEST", status: "ok" },
      { market: "US", asin: "TEST", status: "ok" },
    ],
    marketBrief: {
      editorialReady: true,
      us: { segments },
      markets: ["US", "UK", "JP"].map((market) => ({ market, segments })),
      priceBands: [
        { n: 5, signal: 3 },
        { n: 20, signal: 12 },
        { n: 15, signal: 7 },
      ],
    },
    seller: {
      profile: { modules: ["结论总览", "利润测算"] },
      reviewInsights: {
        annotations: Array.from({ length: cases }, () => ({ cluster: camera })),
      },
    },
    methodology: [],
  };
}
test("strict schema preserves excluded weight and never turns a partial score into a total", () => {
  const a = applyProductResearch(input(), {
    reportOptions: { excludeProfit: true },
  });
  assert.deepEqual(
    a.seller.conclusions.map((x) => x.module),
    [
      "总体判断",
      "需求强度",
      "竞争格局",
      "价格结构",
      "评论壁垒",
      "产品机会",
      "主要风险",
    ],
  );
  assert.deepEqual(
    a.seller.definition.map((x) => x.module),
    ["目标定位", "核心功能", "可选升级", "硬件要求", "内容要求", "不建议"],
  );
  assert.deepEqual(
    a.seller.gates.map((x) => x.gate),
    ["是否进入", "首单建议", "放量条件", "停止条件", "立项门槛"],
  );
  assert.equal(a.opportunityScore.earned, 32.25);
  assert.equal(a.opportunityScore.assessedWeight, 45);
  assert.equal(a.opportunityScore.inScopeWeight, 80);
  assert.equal(a.opportunityScore.total, null);
  assert.equal(
    a.seller.scoring.find((x) => x.factor === "利润空间").status,
    "不纳入本次范围",
  );
  assert.equal(a.seller.profile.modules.includes("利润测算"), false);
  assert.equal(
    a.productResearch.detailSuccess,
    1,
    "duplicate captures are not extra products",
  );
});
test("missing review evidence does not receive pain or differentiation points", () => {
  const a = applyProductResearch(input(0), {
    reportOptions: { excludeProfit: true },
  });
  assert.equal(
    a.seller.scoring.find((x) => x.factor === "差异化空间").score,
    null,
  );
  assert.equal(
    a.seller.scoring.find((x) => x.factor === "用户痛点清晰度").score,
    null,
  );
  assert.equal(a.opportunityScore.assessedWeight, 20);
  assert.equal(a.opportunityScore.earned, 13);
});
test("photo translation and explicit no-camera claims do not inflate the camera market", () => {
  const title =
    "OHO Elingo AI Smart Glasses, Photochromic Z87 Open-Ear Bluetooth Sunglasses";
  const bullets = [
    "AI real-time translation with FreeTalk & Photo Translation",
    "Tips: These glasses do not include a camera.",
  ];
  assert.equal(classifyProduct(title, bullets).cluster, "AI助手或翻译眼镜");
  assert.equal(
    classifyProduct("AI Smart Glasses for Photo Translation").cluster,
    "AI助手或翻译眼镜",
  );
  assert.equal(
    classifyProduct("Smart Glasses with 4K Photos & POV Video Recording")
      .cluster,
    camera,
  );
  const r = normalizeCard(
    { title, asin: "TEST" },
    { market: "US", source: {} },
    { status: "ok", data: { product: { title, bullets } } },
  );
  assert.equal(r.features.includes("拍摄"), false);
});
test('all-detail coverage compares successful ASINs with targets, not request count',()=>{
 const market={market:'US',detailTargets:['A','B'],details:[{asin:'A',status:'ok'},{asin:'A',status:'ok'},{asin:'B',status:'http_error'}]};
 const run={config:{detailMode:'all'},marketRuns:[market],reportOptions:{excludeProfit:true}};
 assert.equal(applyProductResearch(input(),run).detailCompletion[0].status,'partial');
 market.strictDetailStatus='partial';market.strictDetailReason=null;market.stopReason='reviews_login_required';
 assert.equal(applyProductResearch(input(),run).detailCompletion[0].reason,null,'review login is not a product-detail stop reason');
 market.details.push({asin:'B',status:'ok'});
 assert.equal(applyProductResearch(input(),run).detailCompletion[0].status,'completed');
});
