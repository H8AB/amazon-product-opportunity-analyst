import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
const dir = await fs.mkdtemp(path.join(os.tmpdir(), "amazon-research-test-"));
process.env.AMAZON_DATA_DIR = dir;
const { saveArtifact, newId } = await import("../src/storage.mjs");
const { recordsFrom, readRecords, summarizeRecords, summarizeSample } =
  await import("../src/research.mjs");
const { toolResult, createMcpServer } = await import("../src/mcp.mjs");
const { InMemoryTransport } =
  await import("@modelcontextprotocol/sdk/inMemory.js");
const { Client } = await import("@modelcontextprotocol/sdk/client/index.js");
after(() => fs.rm(dir, { recursive: true, force: true }));
const page = (products, extra = {}) => ({
  artifactId: newId(),
  market: "US",
  operation: "search",
  status: "ok",
  source: {
    url: "https://www.amazon.com/s?k=test",
    capturedAt: "2026-11-14T00:00:00Z",
    location: { observedHeader: "New York 10001", verified: true },
  },
  data: { products },
  coverage: { fullDatasetComplete: false },
  ...extra,
});
const product = (asin, value, currency = "USD") => ({
  asin,
  title: "Test",
  price: { value, currency },
  rating: 4.5,
  sponsored: false,
});
test("extract nested collection and deep product without dropping source identity", () => {
  const p = page([product("B000000001", 10)]),
    q = page([product("B000000002", 20)]);
  const rows = recordsFrom({ pages: [p, q] }, "products");
  assert.equal(rows.length, 2);
  assert.equal(rows[1].source.artifactId, q.artifactId);
  assert.equal(
    recordsFrom(
      {
        product: { ...p, data: { product: { title: "P" } } },
        components: {
          reviews: { pages: [{ ...q, data: { reviews: [{ id: "review" }] } }] },
        },
      },
      "reviews",
    ).length,
    1,
  );
  assert.throws(() => recordsFrom(p, "__proto__"));
});
test("statistics separate real currency and delivery context; null is not zero", () => {
  const p = page([
    product("B000000001", 10),
    product("B000000001", 99),
    product("B000000002", null),
    product("B000000003", 1000, "JPY"),
  ]);
  const rows = recordsFrom(p, "products");
  rows.push(
    ...recordsFrom(
      page([product("B000000001", 20)], {
        source: { location: { observedHeader: "Tokyo" } },
      }),
      "products",
    ),
  );
  const groups = summarizeRecords(rows);
  assert.equal(groups.length, 3);
  assert.equal(groups[0].sampleRecords, 2);
  assert.equal(groups[0].price.median, 10);
  assert.equal(groups[0].price.missing, 1);
  assert.equal(groups[0].duplicateRecordsExcluded, 1);
  assert.equal(
    summarizeRecords(rows, { deduplicate: false })[0].price.median,
    54.5,
  );
});
test("structured continuation exhausts all records including repeated ASINs", async () => {
  const id = newId(),
    data = {
      pages: [
        page(
          Array.from({ length: 131 }, (_, i) => ({
            ...product("B000000001", i),
            rawText: "x".repeat(1900),
          })),
        ),
      ],
    };
  await saveArtifact(id, "result", data);
  let offset = 0,
    all = [];
  do {
    const r = await readRecords({ id, offset, limit: 100 });
    assert.ok(JSON.stringify(r).length < 60000);
    all.push(...r.records);
    offset = r.nextOffset;
  } while (offset !== null);
  assert.equal(all.length, 131);
  assert.deepEqual(
    all.map((x) => x.record.price.value),
    Array.from({ length: 131 }, (_, i) => i),
  );
});
test("huge record stays explicit and field projection recovers selected values", async () => {
  const id = newId();
  await saveArtifact(
    id,
    "result",
    page([{ ...product("B000000001", 5), rawText: "x".repeat(70000) }]),
  );
  const a = await readRecords({ id });
  assert.equal(a.records[0].oversizedRecord, true);
  assert.equal(a.coverage.recordContentComplete, false);
  const b = await readRecords({
    id,
    fields: ["asin", "price.value", "missing"],
  });
  assert.deepEqual(b.records[0].record, {
    asin: "B000000001",
    "price.value": 5,
    missing: null,
  });
  assert.equal(JSON.parse(toolResult(b).content[0].text).outputMode, undefined);
});
test("summary preserves failed source coverage and persists its result", async () => {
  const id = newId();
  await saveArtifact(id, "result", {
    pages: [page([product("B000000001", 10)]), { status: "challenge" }],
    coverage: { stopReason: "challenge", fullDatasetComplete: false },
  });
  const r = await summarizeSample({ ids: [id] });
  assert.equal(r.groups[0].sampleRecords, 1);
  assert.equal(r.sources[0].coverage.stopReason, "challenge");
  assert.equal(r.coverage.fullDatasetComplete, false);
  await assert.rejects(() => readRecords({ id: "../../etc/passwd" }));
});
test("new MCP tools dispatch validated requests and preserve read-only annotations", async (t) => {
  const calls = [];
  const server = createMcpServer(async (route, body) => {
    calls.push({ route, body });
    return { route, body };
  });
  const client = new Client({ name: "test", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await server.connect(a);
  await client.connect(b);
  t.after(async () => {
    await client.close();
    await server.close();
  });
  const list = await client.listTools();
  assert.equal(list.tools.length, 22);
  for (const [name, args, route] of [
    ["amazon_field_catalog", {}, "/v1/fields"],
    ["amazon_read_records", { id: newId(), fields: ["asin"] }, "/v1/records"],
    ["amazon_summarize_sample", { ids: [newId()] }, "/v1/summary"],
    ["amazon_search", { market: "US", keyword: "bottle" }, "/v1/query"],
    ["amazon_product", { market: "US", asin: "B000000001" }, "/v1/query"],
    ["amazon_category", { market: "US", node: "123" }, "/v1/query"],
    ["amazon_rankings", { market: "US", ranking: "bestsellers" }, "/v1/query"],
  ]) {
    const r = await client.callTool({ name, arguments: args });
    assert.equal(r.isError, undefined);
    assert.equal(calls.at(-1).route, route);
  }
  const invalid = await client.callTool({
    name: "amazon_read_records",
    arguments: { id: newId(), limit: 101 },
  });
  assert.equal(invalid.isError, true);
});
test("historical cross-market redirects are excluded from requested-market statistics", () => {
  const p = page([product("B000000001", 100)], {
    source: { url: "https://www.amazon.co.jp/s?k=test" },
  });
  const rows = recordsFrom(p, "products");
  assert.equal(rows[0].source.observedMarket, "JP");
  assert.equal(summarizeRecords(rows).length, 0);
  const unknown = recordsFrom(
    page([product("B000000001", 100, null)]),
    "products",
  );
  assert.equal(summarizeRecords(unknown)[0].price.median, null);
});
test("browser final-URL gate rejects cross-market DOM even without a navigation event", async () => {
  const { classifyCapture } = await import("../src/browser.mjs");
  const { marketOf } = await import("../src/markets.mjs");
  assert.equal(
    classifyCapture(
      {
        url: "https://www.amazon.co.jp/dp/B000000001",
        status: 200,
        html: "x".repeat(1000),
      },
      marketOf("US"),
    ),
    "redirect_out_of_scope",
  );
  assert.equal(
    classifyCapture(
      { url: "https://www.amazon.com/ap/signin", status: 200, html: "" },
      marketOf("US"),
    ),
    "login_required",
  );
  assert.equal(
    classifyCapture(
      {
        url: "https://www.amazon.com/s?k=test",
        status: 200,
        html: "x".repeat(1000),
      },
      marketOf("US"),
    ),
    "ok",
  );
});
