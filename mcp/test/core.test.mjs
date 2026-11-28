import test from "node:test";
import assert from "node:assert/strict";
import { collectWith, fieldUnion, deepProductWith } from "../src/core.mjs";
import {
  classifyPage,
  redactHtml,
  validatePostal,
  postalMatches,
  redactUrl,
} from "../src/browser.mjs";
import { MARKETS, marketOf, validateUrl, buildUrl } from "../src/markets.mjs";

const searchUrl = (page) => `https://www.amazon.com/s?k=coffee&page=${page}`;
const page = (number, next, extra = {}) => ({
  status: "ok",
  source: { url: searchUrl(number), requestedUrl: searchUrl(number) },
  data: {
    products: [{ asin: "B012345678", page: number }],
    pagination: {
      nextUrl: next ? searchUrl(next) : null,
      hasExplicitEnd: false,
    },
  },
  ...extra,
});

test("market registry covers requested existing markets and explicitly rejects Korea", () => {
  assert.deepEqual(
    MARKETS.map((m) => m.code),
    ["US", "CA", "UK", "DE", "FR", "IT", "ES", "JP", "AU"],
  );
  assert.equal(marketOf("gb").code, "UK");
  assert.equal(marketOf("jp").domain, "amazon.co.jp");
  assert.throws(() => marketOf("KR"), /韩国/);
});

test("URL boundary allows observed localized public catalog forms", () => {
  const de = marketOf("DE");
  assert.equal(
    validateUrl(
      "https://www.amazon.de/-/en/SINOPHANT-Leggings/dp/B07P2D25CW/ref=abc?psc=1",
      de,
    ),
    "https://www.amazon.de/-/en/SINOPHANT-Leggings/dp/B07P2D25CW/ref=abc?psc=1",
  );
  assert.equal(
    validateUrl("https://www.amazon.de/-/en/s?k=coffee&page=2", de),
    "https://www.amazon.de/-/en/s?k=coffee&page=2",
  );
  assert.equal(
    validateUrl(
      "https://www.amazon.com/Home-Kitchen/b?node=1055398",
      marketOf("US"),
    ),
    "https://www.amazon.com/Home-Kitchen/b?node=1055398",
  );
});

test("URL boundary rejects private routes, foreign hosts, credentials and non-HTTPS", () => {
  const market = marketOf("US");
  for (const url of [
    "http://www.amazon.com/s?k=coffee",
    "https://amazon.com.evil.test/s",
    "https://www.amazon.de/s",
    "https://user:secret@www.amazon.com/s",
    "https://www.amazon.com:9443/s",
    "https://www.amazon.com/ap/signin",
    "https://www.amazon.com/gp/cart/view.html",
    "https://www.amazon.com/gp/buy/spc/handlers/display.html",
    "https://www.amazon.com/your-orders/orders",
    "https://127.0.0.1/s",
    "https://www.amazon.com/s/../../ap/signin",
  ])
    assert.throws(() => validateUrl(url, market), undefined, url);
});

test("URL builder retains filters and review parameters without modifying their semantics", () => {
  const search = new URL(
    buildUrl("search", marketOf("JP"), {
      keyword: "コーヒーミル",
      filters: "n:123,p_72:1248879011",
      sort: "review-rank",
      currency: "USD",
      page: 2,
    }),
  );
  assert.equal(search.searchParams.get("k"), "コーヒーミル");
  assert.equal(search.searchParams.get("rh"), "n:123,p_72:1248879011");
  assert.equal(search.searchParams.get("currency"), "USD");
  const reviews = new URL(
    buildUrl("reviews", marketOf("US"), {
      asin: "b012345678",
      pageNumber: 2,
      filterByStar: "one_star",
      reviewerType: "avp_only",
    }),
  );
  assert.equal(reviews.pathname, "/product-reviews/B012345678");
  assert.equal(reviews.searchParams.get("filterByStar"), "one_star");
  assert.throws(() => buildUrl("product", marketOf("US"), { asin: "../bad" }));
});

test("pagination retains duplicate ASIN records and max-page continuation", async () => {
  const requests = [];
  const result = await collectWith(
    async (request) => {
      requests.push(request);
      return page(requests.length, requests.length + 1);
    },
    {
      operation: "search",
      market: "US",
      params: { keyword: "coffee" },
      maxPages: 2,
      refresh: true,
    },
  );
  assert.equal(result.pages.length, 2);
  assert.equal(result.coverage.counts.products, 2);
  assert.equal(
    result.pages[0].data.products[0].asin,
    result.pages[1].data.products[0].asin,
  );
  assert.equal(result.coverage.complete, false);
  assert.equal(result.coverage.fullDatasetComplete, false);
  assert.equal(result.coverage.stopReason, "max_pages");
  assert.equal(result.coverage.nextUrl, searchUrl(3));
  assert.equal(result.coverage.nextRequest.params.url, searchUrl(3));
  assert.deepEqual(requests[1].params, { url: searchUrl(2) });
});

test("missing next control never means complete and explicit UI end remains scoped", async () => {
  const unknown = await collectWith(async () => page(1, null), {
    operation: "search",
    market: "US",
    maxPages: 2,
  });
  assert.equal(unknown.coverage.complete, false);
  assert.equal(unknown.coverage.stopReason, "unknown_pagination");
  const ended = page(1, null);
  ended.data.pagination.hasExplicitEnd = true;
  const terminal = await collectWith(async () => ended, {
    operation: "search",
    market: "US",
    maxPages: 2,
  });
  assert.equal(terminal.coverage.complete, true);
  assert.equal(terminal.coverage.fullDatasetComplete, false);
});

test("pagination detects cycles without dropping prior records", async () => {
  let count = 0;
  const result = await collectWith(
    async () => (++count === 1 ? page(1, 2) : page(2, 1)),
    { operation: "search", market: "US", maxPages: 5 },
  );
  assert.equal(count, 2);
  assert.equal(result.pages.length, 2);
  assert.equal(result.coverage.stopReason, "pagination_cycle");
  assert.equal(result.coverage.complete, false);
});

test("challenge page preserves preceding records and retries the blocked page", async () => {
  let count = 0;
  const result = await collectWith(
    async () =>
      ++count === 1
        ? page(1, 2)
        : page(2, null, { status: "challenge", data: null }),
    { operation: "search", market: "US", maxPages: 5 },
  );
  assert.equal(result.pages.length, 2);
  assert.equal(result.coverage.counts.products, 1);
  assert.equal(result.coverage.stopReason, "challenge");
  assert.equal(result.coverage.nextRequest.params.url, searchUrl(2));
  assert.equal(result.coverage.complete, false);
});

test("thrown page request preserves previous pages and retry metadata", async () => {
  let count = 0;
  const result = await collectWith(
    async () => {
      if (++count === 1) return page(1, 2);
      throw new Error("simulated transport failure");
    },
    { operation: "search", market: "US", maxPages: 5 },
  );
  assert.equal(result.pages[0].data.products[0].asin, "B012345678");
  assert.equal(result.coverage.counts.products, 1);
  assert.equal(result.coverage.complete, false);
  assert.equal(result.coverage.nextRequest.params.url, searchUrl(2));
  assert.ok(result.pages.some((p) => p.status !== "ok"));
});

test("field union includes nested keys from every row and explicitly empty values", () => {
  const union = fieldUnion([
    { empty: [], meta: null, rows: [{ price: 1, maybe: null, details: {} }] },
    {
      rows: [
        { title: "two", details: { code: "new", empty: [] }, enabled: false },
      ],
    },
  ]);
  for (const field of [
    "empty",
    "meta",
    "rows[].price",
    "rows[].maybe",
    "rows[].title",
    "rows[].details.code",
    "rows[].details.empty",
    "rows[].enabled",
  ])
    assert.ok(union.includes(field), `missing field: ${field}`);
});

test("page classification reports login, throttling, challenges and actual HTTP errors", () => {
  assert.equal(
    classifyPage({
      url: "https://www.amazon.com/ap/signin",
      status: 200,
      html: "x".repeat(700),
    }),
    "login_required",
  );
  assert.equal(
    classifyPage({ url: searchUrl(1), status: 429, html: "x".repeat(700) }),
    "rate_limited",
  );
  assert.equal(
    classifyPage({
      url: searchUrl(1),
      status: 200,
      html: "<title>Robot Check</title>",
    }),
    "challenge",
  );
  assert.equal(
    classifyPage({ url: searchUrl(1), status: 503, html: "x".repeat(700) }),
    "http_error",
  );
  assert.equal(
    classifyPage({ url: searchUrl(1), status: 200, html: "" }),
    "empty",
  );
});

test("credential redaction handles HTML attribute order and plain JSON tokens", () => {
  for (const source of [
    '<input name="csrfToken" value="SECRET_VALUE">',
    '<input value="SECRET_VALUE" name="csrfToken">',
    '<input value=SECRET_VALUE name="sessionToken">',
    '{"accessToken":"SECRET_VALUE","product":{"title":"coffee"}}',
  ])
    assert.equal(redactHtml(source).includes("SECRET_VALUE"), false, source);
});

const noSave = { save: async () => {} };
const mainProduct = () => ({
  status: "ok",
  source: { url: "https://www.amazon.com/dp/B012345678" },
  data: {
    product: { asin: "B012345678", title: "Coffee grinder" },
    variantAsins: [
      { asin: "B012345678", source: "dom" },
      { asin: "B012345679", source: "dimensionValuesDisplayData" },
      { asin: "B012345679", source: "colorToAsin" },
    ],
    variants: [{ asin: "b012345680", label: "Blue" }],
  },
});

test("deep product retains main and all partial components when child requests fail", async () => {
  const requests = [];
  const queryFn = async (request) => {
    requests.push(request);
    if (requests.length === 1) return mainProduct();
    if (request.operation === "offers")
      return {
        status: "challenge",
        source: { url: "https://www.amazon.com/gp/offer-listing/B012345678" },
      };
    if (request.params.asin === "B012345679")
      throw new Error("variant transport failed");
    return { status: "ok", data: { product: { asin: request.params.asin } } };
  };
  const result = await deepProductWith(
    queryFn,
    async () => {
      throw new Error("review transport failed");
    },
    { operation: "product_deep", market: "us", params: { asin: "b012345678" } },
    noSave,
  );
  assert.equal(result.product.data.product.title, "Coffee grinder");
  assert.equal(result.components.reviews.status, "error");
  assert.equal(result.components.offers.status, "challenge");
  assert.equal(result.components.variants.length, 2);
  assert.equal(result.coverage.variantsDiscovered, 2);
  assert.equal(result.coverage.variantsRequested, 2);
  assert.equal(result.coverage.variantsSucceeded, 1);
  assert.equal(result.coverage.variantsFailed, 1);
  assert.equal(result.status, "partial");
  assert.equal(result.coverage.fullDatasetComplete, false);
  assert.ok(result.coverage.missing.includes("variant:B012345679"));
  assert.equal(requests[0].params.asin, "B012345678");
  assert.equal(
    requests.filter(
      (x) => x.params.asin === "B012345678" && x.operation === "product",
    ).length,
    1,
  );
});

test("deep product URL input derives observed ASIN for review and offer queries", async () => {
  const requests = [];
  const queryFn = async (request) => {
    requests.push(request);
    return requests.length === 1 ? mainProduct() : { status: "ok" };
  };
  const collectFn = async (request) => {
    requests.push(request);
    return { coverage: { complete: true }, pages: [] };
  };
  const result = await deepProductWith(
    queryFn,
    collectFn,
    {
      market: "US",
      params: {
        url: "https://www.amazon.com/Grinder/dp/B012345678",
        variantLimit: 0,
      },
    },
    noSave,
  );
  assert.equal(result.coverage.resolvedAsin, "B012345678");
  assert.equal(
    requests.find((x) => x.operation === "reviews").params.asin,
    "B012345678",
  );
  assert.equal(
    requests.find((x) => x.operation === "offers").params.asin,
    "B012345678",
  );
  assert.equal(result.coverage.variantsRequested, 0);
  assert.equal(result.coverage.variantsSkipped, 2);
  assert.ok(result.coverage.notRequested.includes("variants"));
  assert.equal(result.status, "ok");
  assert.equal(result.coverage.fullDatasetComplete, false);
});

test("deep product reports variant cap and retains failed source without fabricating children", async () => {
  let count = 0;
  const result = await deepProductWith(
    async () => (++count === 1 ? mainProduct() : { status: "partial" }),
    async () => ({}),
    {
      market: "US",
      params: {
        asin: "B012345678",
        includeReviews: false,
        includeOffers: false,
        variantLimit: 1,
      },
    },
    noSave,
  );
  assert.equal(result.coverage.variantsRequested, 1);
  assert.equal(result.coverage.variantsFailed, 1);
  assert.equal(result.coverage.variantsSkipped, 1);
  assert.ok(result.coverage.missing.includes("remaining_variants"));
  assert.deepEqual(result.coverage.notRequested, ["reviews", "offers"]);
  assert.equal(result.status, "partial");
  const blocked = await deepProductWith(
    async () => ({ status: "challenge" }),
    async () => {
      throw new Error("must not call");
    },
    { market: "US", params: { asin: "B012345678", includeReviews: false } },
    noSave,
  );
  assert.equal(blocked.status, "challenge");
  assert.ok(blocked.coverage.notRequested.includes("reviews"));
  assert.equal(blocked.coverage.missing.includes("reviews"), false);
  assert.equal(blocked.coverage.variantsRequested, 0);
});

test("deep product validates identity and bounds before reading", async () => {
  const mustNotRead = async () => {
    throw new Error("unexpected I/O");
  };
  await assert.rejects(
    deepProductWith(
      mustNotRead,
      mustNotRead,
      { market: "US", params: {} },
      noSave,
    ),
    /requires asin/,
  );
  await assert.rejects(
    deepProductWith(
      mustNotRead,
      mustNotRead,
      { market: "US", params: { asin: "bad" } },
      noSave,
    ),
    /10 letters/,
  );
  await assert.rejects(
    deepProductWith(
      mustNotRead,
      mustNotRead,
      { market: "US", params: { asin: "B012345678", variantLimit: 21 } },
      noSave,
    ),
    /variantLimit/,
  );
});

test("postal verification rejects blank or partial matches and supports country formats", () => {
  for (const bad of ["", "---", "  ", "100"]) {
    assert.throws(() => validatePostal("US", bad));
    assert.equal(postalMatches("Deliver to New York 10001", bad), false);
  }
  assert.equal(
    postalMatches(
      "Deliver to London SW1A 1AA",
      validatePostal("UK", "SW1A 1AA"),
    ),
    true,
  );
  assert.equal(
    postalMatches("お届け先 100-0001", validatePostal("JP", "100-0001")),
    true,
  );
  assert.equal(postalMatches("Deliver to 100010", "10001"), false);
  assert.equal(
    postalMatches(
      "Deliver to Toronto M5V 2T6",
      validatePostal("CA", "M5V 2T6"),
    ),
    true,
  );
});
test("source URL redacts credentials while preserving catalog parameters", () => {
  const url = new URL(
    redactUrl(
      "https://www.amazon.com/checkpoint/continue?token=secret&asin=B00018RRRK",
    ),
  );
  assert.equal(url.searchParams.get("token"), "[REDACTED]");
  assert.equal(url.searchParams.get("asin"), "B00018RRRK");
});
test("ranking slug stays in pathname rather than overriding node with a slug", () => {
  const url = new URL(
    buildUrl("bestsellers", marketOf("US"), { node: "garden" }),
  );
  assert.equal(url.pathname, "/gp/bestsellers/garden");
  assert.equal(url.searchParams.has("node"), false);
});
