import test from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { createApp, openApiDocument } from "../src/server.mjs";
import { toolResult } from "../src/mcp.mjs";
import { ROOT } from "../src/client.mjs";
import path from "node:path";
import http from "node:http";

function mockCore() {
  return {
    status: async () => ({ browser: "not_started" }),
    capabilities: () => ({ markets: ["US", "JP"], testFixture: true }),
    query: async (input) => {
      if (input.params?.fail)
        throw Object.assign(new Error("Fixture unavailable"), {
          statusCode: 503,
          code: "unavailable",
        });
      return {
        artifactId: "fixture-123",
        status: "partial",
        coverage: { fullDatasetComplete: false },
        input,
      };
    },
    collect: async (input) => ({
      artifactId: "fixture-collection",
      input,
      coverage: { stopReason: "max_pages", fullDatasetComplete: false },
    }),
    batch: async (input) => ({
      artifactId: "fixture-batch",
      requests: input.requests,
    }),
    openSession: async (input) => ({ status: "opened", input }),
    setLocation: async (input) => ({ status: "verified", input }),
    getArtifact: async (input) => ({
      artifactId: input.id,
      kind: input.kind,
      text: "fixture content",
      offset: input.offset,
      nextOffset: null,
      complete: true,
    }),
    shutdown: async () => {},
  };
}
async function fixture(t) {
  const app = createApp(mockCore());
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  t.after(
    () =>
      new Promise((resolve) => {
        server.closeAllConnections();
        server.close(resolve);
      }),
  );
  return {
    base: `http://127.0.0.1:${server.address().port}`,
    port: server.address().port,
  };
}
const post = (base, route, body, headers = {}) =>
  fetch(base + route, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });

test("HTTP serves explicit identity and shared core results", async (t) => {
  const { base } = await fixture(t);
  const health = await (await fetch(base + "/health")).json();
  assert.equal(health.service, "amazon-local-mcp-api");
  assert.equal(health.runtime.browser, "not_started");
  const query = await post(base, "/v1/query", {
    operation: "search",
    market: "US",
    params: { keyword: "test" },
  });
  assert.equal(query.status, 200);
  const value = await query.json();
  assert.equal(value.coverage.fullDatasetComplete, false);
  assert.equal(value.input.params.keyword, "test");
  const collect = await (
    await post(base, "/v1/collect", { operation: "search", market: "US" })
  ).json();
  assert.equal(collect.input.maxPages, 20);
  const artifact = await (
    await fetch(base + "/v1/artifacts/fixture-123?kind=html&offset=5&limit=20")
  ).json();
  assert.equal(artifact.kind, "html");
  assert.equal(artifact.offset, 5);
  const location = await (
    await post(base, "/v1/location", { market: "US", postalCode: "10001" })
  ).json();
  assert.equal(location.status, "verified");
  assert.equal(location.input.postalCode, "10001");
  const localizedCity = await (
    await post(base, "/v1/location", {
      market: "AU",
      postalCode: "2000",
      city: "Sydney",
    })
  ).json();
  assert.equal(localizedCity.input.city, "Sydney");
  assert.equal((await fetch(base + "/missing")).status, 404);
});

test("HTTP rejects invalid limits, unknown fields, unsafe origins and hostile Host headers", async (t) => {
  const { base } = await fixture(t);
  const invalid = [
    ["/v1/query", { operation: "purchase", market: "US" }],
    ["/v1/query", { operation: "search", market: "US", unexpected: 1 }],
    ["/v1/collect", { operation: "search", market: "US", maxPages: 21 }],
    ["/v1/batch", { requests: [] }],
    [
      "/v1/batch",
      { requests: Array(21).fill({ operation: "search", market: "US" }) },
    ],
    ["/v1/session", { market: "US", url: "not a URL" }],
    ["/v1/location", { market: "US", postalCode: "" }],
    ["/v1/location", { market: "US", postalCode: "x".repeat(21) }],
    ["/v1/location", { market: "US", postalCode: 10001 }],
    ["/v1/location", { market: "US", postalCode: "10001", saveAddress: true }],
    ["/v1/location", { market: "AU", postalCode: "2000", city: "" }],
    [
      "/v1/location",
      { market: "AU", postalCode: "2000", city: "x".repeat(101) },
    ],
  ];
  for (const [route, body] of invalid)
    assert.equal((await post(base, route, body)).status, 400);
  assert.equal(
    (await fetch(base + "/v1/artifacts/test?offset=-1")).status,
    400,
  );
  assert.equal(
    (await fetch(base + "/v1/artifacts/test?limit=50001")).status,
    400,
  );
  assert.equal(
    (
      await fetch(base + "/health", {
        headers: { origin: "https://evil.example" },
      })
    ).status,
    403,
  );
  const hostileStatus = await new Promise((resolve, reject) =>
    http
      .get(base + "/health", { headers: { host: "evil.example" } }, (res) => {
        res.resume();
        resolve(res.statusCode);
      })
      .on("error", reject),
  );
  assert.equal(hostileStatus, 403);
  assert.equal(
    (
      await post(base, "/v1/query", {
        operation: "search",
        market: "US",
        params: { fail: true },
      })
    ).status,
    503,
  );
  assert.equal(
    (
      await fetch(base + "/v1/query", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{bad",
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await post(base, "/v1/query", {
        operation: "search",
        market: "US",
        params: { big: "x".repeat(1024 * 1024) },
      })
    ).status,
    413,
  );
});

test("OpenAPI describes every implemented endpoint and input limit", () => {
  const doc = openApiDocument(9365);
  assert.equal(Object.keys(doc.paths).length, 19);
  assert.equal(
    doc.components.schemas.Location.properties.postalCode.maxLength,
    20,
  );
  assert.deepEqual(doc.components.schemas.Location.required, [
    "market",
    "postalCode",
  ]);
  assert.equal(doc.components.schemas.Location.properties.city.maxLength, 100);
  assert.equal(doc.components.schemas.Collect.properties.maxPages.maximum, 20);
  assert.equal(doc.components.schemas.Batch.properties.requests.maxItems, 20);
  assert.equal(
    doc.paths["/v1/artifacts/{id}"].get.parameters.find(
      (p) => p.name === "limit",
    ).schema.maximum,
    50000,
  );
});

test("oversized MCP result reports preview and retains completeness evidence", () => {
  const result = toolResult({
    artifactId: "fixture-large",
    status: "partial",
    coverage: { fullDatasetComplete: false, stopReason: "max_pages" },
    products: Array(1000).fill({ title: "A".repeat(100) }),
  });
  const value = JSON.parse(result.content[0].text);
  assert.equal(value.outputMode, "preview");
  assert.equal(value.artifactId, "fixture-large");
  assert.equal(value.coverage.fullDatasetComplete, false);
  assert.equal(value.preview.products.length, 4);
  assert.ok(result.content[0].text.length <= 60000);
});

test("large escaped artifact chunks preserve exact continuation instead of dropping content", () => {
  const original = "\\".repeat(50000);
  const result = toolResult({
    artifactId: "fixture-escaped",
    kind: "html",
    text: original,
    offset: 11,
    limit: 50000,
    totalCharacters: 50011,
    nextOffset: null,
    complete: true,
  });
  const value = JSON.parse(result.content[0].text);
  assert.equal(value.transportChunkReduced, true);
  assert.equal(value.nextOffset, 11 + value.text.length);
  assert.equal(value.complete, false);
  assert.equal(value.text, original.slice(0, value.text.length));
  assert.ok(result.content[0].text.length <= 60000);
});

test("real MCP stdio handshake, tool listing, call and validation share HTTP service", async (t) => {
  const { port } = await fixture(t);
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [path.join(ROOT, "src/mcp.mjs")],
    env: { ...process.env, AMAZON_PORT: String(port) },
    stderr: "pipe",
  });
  const client = new Client({
    name: "amazon-transport-test",
    version: "1.0.0",
  });
  t.after(() => client.close());
  await client.connect(transport);
  const { tools } = await client.listTools();
  assert.equal(tools.length, 22);
  assert.equal(
    tools.find((tool) => tool.name === "amazon_set_location").annotations
      .readOnlyHint,
    false,
  );
  assert.ok(tools.some((tool) => tool.name === "amazon_collect_pages"));
  const result = await client.callTool({
    name: "amazon_query",
    arguments: {
      operation: "product",
      market: "JP",
      params: { asin: "B000000001" },
    },
  });
  assert.equal(result.isError, undefined);
  assert.equal(JSON.parse(result.content[0].text).input.market, "JP");
  const cap = await client.callTool({
    name: "amazon_capabilities",
    arguments: {},
  });
  assert.equal(JSON.parse(cap.content[0].text).testFixture, true);
  const bad = await client.callTool({
    name: "amazon_collect_pages",
    arguments: { operation: "search", market: "US", maxPages: 99 },
  });
  assert.equal(bad.isError, true);
  const artifact = await client.callTool({
    name: "amazon_read_artifact",
    arguments: { id: "fixture-123", kind: "text", offset: 0, limit: 200 },
  });
  assert.equal(JSON.parse(artifact.content[0].text).text, "fixture content");
  const location = await client.callTool({
    name: "amazon_set_location",
    arguments: { market: "CA", postalCode: "M5V 3L9" },
  });
  assert.equal(
    JSON.parse(location.content[0].text).input.postalCode,
    "M5V 3L9",
  );
  const badLocation = await client.callTool({
    name: "amazon_set_location",
    arguments: { market: "US", postalCode: "" },
  });
  assert.equal(badLocation.isError, true);
  const locationCity = await client.callTool({
    name: "amazon_set_location",
    arguments: { market: "AU", postalCode: "2000", city: "Sydney" },
  });
  assert.equal(JSON.parse(locationCity.content[0].text).input.city, "Sydney");
});
