import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import {
  createScheduler,
  sessionDir,
  readSettings,
  writeSettings,
} from "../src/sessions.mjs";
import { validateContext } from "../src/context-validation.mjs";
import { marketOf } from "../src/markets.mjs";
import { parsePage } from "../src/parser.mjs";
import {
  parseCount,
  purchaseSignal,
  classifyProduct,
  normalizeCard,
} from "../src/analysis.mjs";
import { escapeHtml, safeHref } from "../src/report.mjs";
import { createPipeline } from "../src/pipeline.mjs";
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
test("scheduler preserves per-market FIFO, global cap, and recovery after failure", async () => {
  const s = createScheduler(2);
  let active = 0,
    max = 0;
  const per = new Map(),
    events = [];
  const task = (m, i, fail = false) =>
    s.run(m, async () => {
      assert.equal(per.get(m) || 0, 0);
      per.set(m, 1);
      active++;
      max = Math.max(active, max);
      events.push(m + i);
      await pause(5);
      active--;
      per.set(m, 0);
      if (fail) throw Error("fixture");
      return i;
    });
  const r = await Promise.allSettled([
    task("US", 1, true),
    task("US", 2),
    task("JP", 1),
    task("CA", 1),
  ]);
  assert.equal(r[0].status, "rejected");
  assert.equal(r[1].value, 2);
  assert.equal(max, 2);
  assert.ok(events.indexOf("US1") < events.indexOf("US2"));
  assert.deepEqual(s.status().markets, []);
  assert.equal(s.status().active, 0);
});
test("persistent settings and profiles are independent across markets", async (t) => {
  const d = await fs.mkdtemp(path.join(os.tmpdir(), "amazon-isolation-"));
  t.after(() => fs.rm(d, { recursive: true, force: true }));
  await writeSettings(d, "US", {
    requestedPostalCode: "10001",
    expectedCurrency: "USD",
  });
  await writeSettings(d, "JP", { expectedCurrency: "JPY" });
  await writeSettings(d, "US", { verified: true });
  assert.equal((await readSettings(d, "JP")).expectedCurrency, "JPY");
  assert.equal((await readSettings(d, "US")).requestedPostalCode, "10001");
  assert.notEqual(sessionDir(d, "US"), sessionDir(d, "JP"));
  assert.throws(() => sessionDir(d, "../../secret"));
});
const base = () => ({
  market: marketOf("CA"),
  source: {
    observedMarket: "CA",
    capturedAt: "2026-11-21T15:00:00Z",
    location: { verified: true },
  },
  data: {
    context: {},
    products: [
      {
        price: {
          currency: "CAD",
          value: 12,
          currencySource: "market_and_symbol_inference",
        },
      },
    ],
  },
});
test("ambiguous symbol and requested currency alone cannot verify prices", () => {
  const x = base();
  x.source.url = "https://www.amazon.ca/s?currency=CAD";
  assert.equal(validateContext(x).currency.status, "inferred_only");
  assert.equal(validateContext(x).eligibleForLocalComparison, false);
});
test("explicit currency passes; mixed currencies, wrong market and delivery fail", () => {
  const x = base();
  x.data.context.declaredCurrency = "CAD";
  assert.equal(validateContext(x).eligibleForLocalComparison, true);
  x.data.products.push({
    price: { currency: "USD", currencySource: "display" },
  });
  assert.equal(validateContext(x).currency.status, "mismatch");
  x.data.products.pop();
  x.source.location.verified = false;
  x.source.observedMarket = "US";
  assert.deepEqual(validateContext(x).reasons, [
    "market_mismatch",
    "delivery_unverified",
  ]);
});
test("session currency proof expires and rejects future timestamps", () => {
  const x = base();
  x.source.currencyPreference = {
    verified: true,
    observedCurrency: "CAD",
    checkedAt: "2026-11-21T14:59:00Z",
  };
  assert.equal(validateContext(x).currency.status, "verified");
  for (const t of ["2026-11-20T14:59:00Z", "2026-11-22T14:59:00Z"]) {
    x.source.currencyPreference.checkedAt = t;
    assert.equal(validateContext(x).currency.status, "inferred_only");
  }
});
test("ISO product metadata parses, reflected search parameter does not", () => {
  const meta = {
    url: "https://www.amazon.com.au/dp/B012345678",
    market: marketOf("AU"),
    operation: "product",
  };
  const p = parsePage(
    '<html><input name="items[0.base][customerVisiblePrice][currencyCode]" value="AUD"><span id="productTitle">Glasses</span></html>',
    meta,
  );
  assert.equal(p.context.declaredCurrency, "AUD");
  const s = parsePage('<html><input name="currency" value="AUD"></html>', {
    ...meta,
    operation: "search",
  });
  assert.equal(s.context.declaredCurrency, null);
});
test("localized counts and purchase windows remain conservative", () => {
  assert.equal(parseCount("1,234"), 1234);
  assert.equal(parseCount("1.234"), 1234);
  assert.equal(parseCount("1,2 k"), 1200);
  assert.equal(parseCount("4.5 of 5"), null);
  assert.equal(purchaseSignal("1K+ bought in past month"), 1000);
  assert.equal(purchaseSignal("過去1か月で100点以上購入されました"), 100);
  assert.equal(purchaseSignal("100 bought yesterday"), null);
});
test("glasses bundled with carrying cases are not classified as accessories", () => {
  assert.equal(
    classifyProduct("AI Camera glasses with carrying case").cluster,
    "拍摄或AI拍摄眼镜",
  );
  assert.equal(classifyProduct("Case for AI smart glasses").cluster, "配件");
  assert.equal(classifyProduct("XREAL AR glasses").cluster, "AR显示眼镜");
});
test("generic normalization preserves missing data and provenance", () => {
  const r = normalizeCard(
    { asin: "B012345678", title: "Kettle" },
    { market: "UK", artifactId: "x", operation: "search", source: {} },
    null,
    "generic",
  );
  assert.equal(r.price, null);
  assert.equal(r.contextEligible, false);
  assert.equal(r.cluster, "品类样本（待细分）");
  assert.equal(r.detailStatus, "not_requested");
});
test("reports escape markup and reject active or foreign links", () => {
  assert.equal(
    escapeHtml('<img onerror="alert(1)">'),
    "&lt;img onerror=&quot;alert(1)&quot;&gt;",
  );
  assert.equal(safeHref("javascript:alert(1)"), "#");
  assert.equal(safeHref("https://evil.test"), "#");
  assert.equal(
    safeHref("https://www.amazon.ca/dp/B012345678"),
    "https://www.amazon.ca/dp/B012345678",
  );
});
async function fixture(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "amazon-pipeline-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const called = [],
    state = { fail: false, exportFail: false, blocked: false };
  const deps = {
    configureMarket: async ({ market }) => {
      called.push("configure:" + market);
      await pause(3);
      return {
        status: "ready",
        probe: { artifactId: randomUUID(), status: "ok" },
        validation: { eligibleForLocalComparison: true },
      };
    },
    collect: async ({ market }) => ({
      artifactId: randomUUID(),
      coverage: {
        stopReason: state.blocked
          ? "challenge"
          : state.fail && market === "JP"
            ? "http_error"
            : "max_pages",
        counts: { products: 1 },
      },
      pages: [
        {
          status: state.blocked
            ? "challenge"
            : state.fail && market === "JP"
              ? "http_error"
              : "ok",
          data: { products: [{ asin: "B012345678" }] },
        },
      ],
    }),
    query: async ({ market, operation }) => {
      called.push("detail:" + market);
      return { artifactId: randomUUID(), status: operation==="reviews"&&state.reviewLogin ? "login_required" : "ok" };
    },
    closeMarket: async () => {},
    analyzeRun: async (r) => ({
      id: r.runId,
      artifactIds: r.marketRuns.flatMap((x) => x.artifactIds),
    }),
    exportReports: async (a, dir) => {
      if (state.exportFail) throw Error("export unavailable");
      return {
        html: path.join(dir, "report.html"),
        xlsx: path.join(dir, "data.xlsx"),
      };
    },
  };
  return {
    root,
    runs: path.join(root, "runs"),
    called,
    state,
    make: () =>
      createPipeline({
        runs: path.join(root, "runs"),
        reports: path.join(root, "reports"),
        deps,
      }),
  };
}
const config = {
  topic: "AI眼镜",
  markets: [
    { market: "CA", keyword: "AI smart glasses" },
    { market: "JP", keyword: "AI スマートグラス" },
  ],
  maxPages: 1,
  detailLimit: 1,
};
async function finish(p, id) {
  for (let i = 0; i < 200; i++) {
    const r = await p.getRun({ id });
    if (r.status !== "running") return r;
    await pause(5);
  }
  throw Error("Fixture did not finish");
}
test('all-detail mode overrides the sampling limit and persists report exclusions',async(t)=>{
 const f=await fixture(t),p=f.make();
 const {id}=await p.startRun({...config,detailLimit:0,detailMode:'all',excludeProfit:true,reportProfile:'amazon-market-research'});
 const r=await finish(p,id);
 assert.equal(r.marketRuns.reduce((n,m)=>n+m.details.length,0),2);
 assert.equal(r.reportOptions.excludeProfit,true);
 assert.equal(r.strictSkill,'amazon-market-research');
});
test("concurrent starts atomically reject one request and persist reports", async (t) => {
  const f = await fixture(t),
    p = f.make(),
    rs = await Promise.allSettled([p.startRun(config), p.startRun(config)]);
  assert.equal(rs.filter((r) => r.status === "rejected").length, 1);
  const id = rs.find((r) => r.status === "fulfilled").value.id,
    r = await finish(p, id);
  assert.equal(r.status, "completed");
  assert.ok(r.reports.xlsx);
  assert.equal((await p.getRunStatus({ id })).markets.length, 2);
  assert.equal((await p.listRuns()).runs.length, 1);
});
test("failed search remains partial and resume preserves completed markets and good details", async (t) => {
  const f = await fixture(t),
    p = f.make();
  f.state.fail = true;
  const { id } = await p.startRun(config);
  let r = await finish(p, id);
  assert.equal(r.status, "partial");
  assert.equal(
    r.marketRuns.find((x) => x.market === "JP").status,
    "needs_attention",
  );
  const old = r.marketRuns.find((x) => x.market === "JP").artifactIds.length;
  f.state.fail = false;
  await p.resumeRun({ id });
  r = await finish(p, id);
  assert.equal(r.status, "completed");
  assert.equal(f.called.filter((x) => x === "configure:CA").length, 1);
  assert.equal(f.called.filter((x) => x === "detail:JP").length, 1);
  assert.ok(
    r.marketRuns.find((x) => x.market === "JP").artifactIds.length > old,
  );
});
test("challenge stops further acquisition and produces partial reports", async (t) => {
  const f = await fixture(t),
    p = f.make();
  f.state.blocked = true;
  const { id } = await p.startRun(config),
    r = await finish(p, id);
  assert.equal(r.status, "partial");
  assert.equal(f.called.filter((x) => x.startsWith("detail:")).length, 0);
  assert.ok(r.marketRuns.every((x) => x.stopReason === "challenge"));
});
test("restart marks interruptions; export failure keeps sources for report retry", async (t) => {
  const f = await fixture(t),
    p = f.make();
  f.state.exportFail = true;
  const { id } = await p.startRun(config),
    r = await finish(p, id);
  assert.equal(r.status, "failed");
  assert.ok(r.marketRuns.every((x) => x.artifactIds.length));
  await fs.writeFile(
    path.join(f.runs, id, "run.json"),
    JSON.stringify({ ...r, status: "running" }),
  );
  const p2 = f.make();
  assert.equal((await p2.getRun({ id })).status, "interrupted");
  f.state.exportFail = false;
  await p2.resumeRun({ id });
  assert.equal((await finish(p2, id)).status, "completed");
  assert.equal(f.called.filter((x) => x.startsWith("configure:")).length, 2);
});
test("duplicate markets and traversal IDs reject before acquisition", async (t) => {
  const f = await fixture(t),
    p = f.make();
  await assert.rejects(
    p.startRun({ ...config, markets: [config.markets[0], config.markets[0]] }),
    /Duplicate/,
  );
  await assert.rejects(p.getRun({ id: "../../x" }));
  assert.equal(f.called.length, 0);
});
test("multi-keyword pipeline retains every pool and persists bounded review attempts", async t=>{
 const f=await fixture(t),p=f.make();
 const {id}=await p.startRun({...config,markets:[{...config.markets[0],keywords:[config.markets[0].keyword,"camera glasses","AR glasses"]}],reviewLimit:1});
 const r=await finish(p,id), m=r.marketRuns[0];
 assert.equal(m.searches.length,3);
 assert.equal(m.details.length,1);
 assert.equal(m.reviewReads.length,1);
 assert.equal(m.artifactIds.length,6);
});
test("login-limited requested reviews keep the research run partial while preserving reports", async t=>{
 const f=await fixture(t),p=f.make();f.state.reviewLogin=true;
 const {id}=await p.startRun({...config,markets:[config.markets[0]],reviewLimit:2});
 const r=await finish(p,id);
 assert.equal(r.status,"partial");assert.equal(r.marketRuns[0].stopReason,"reviews_login_required");assert.equal(r.marketRuns[0].reviewReads.length,1);assert.ok(r.reports.html);
});
