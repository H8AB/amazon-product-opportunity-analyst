export {
  startRun,
  getRun,
  getRunStatus,
  listRuns,
  resumeRun,
  buildRunReport,
} from "./pipeline.mjs";
import { readSettings, writeSettings } from "./sessions.mjs";
import { validateContext } from "./context-validation.mjs";
export { fieldCatalog, readRecords, summarizeSample } from "./research.mjs";
import fs from "node:fs";
import { MARKETS, OPERATIONS, marketOf, buildUrl } from "./markets.mjs";
import {
  capture,
  openSession as openBrowser,
  browserStatus,
  shutdownBrowser,
  DATA,
} from "./browser.mjs";
import * as browser from "./browser.mjs";
import { parsePage } from "./parser.mjs";
import {
  saveArtifact,
  newId,
  getArtifact,
  digest,
  readFullArtifact,
} from "./storage.mjs";
export { getArtifact };
const generations = new Map();
const generationOf = (market) => generations.get(marketOf(market).code) || 0;
function invalidate(market) {
  const code = marketOf(market).code;
  generations.set(code, generationOf(code) + 1);
  for (const [key, entry] of cache)
    if (entry.result.market === code) cache.delete(key);
}
const cache = new Map(),
  TTL = 120000;
export function capabilities() {
  let multi = null;
  try {
    multi = JSON.parse(
      fs.readFileSync(
        new URL("../docs/nine-market-validation.json", import.meta.url),
      ),
    );
  } catch {}
  let live = null,
    depth = null;
  try {
    live = JSON.parse(
      fs.readFileSync(new URL("../docs/live-validation.json", import.meta.url)),
    );
  } catch {}
  try {
    depth = JSON.parse(
      fs.readFileSync(
        new URL("../docs/depth-validation.json", import.meta.url),
      ),
    );
  } catch {}
  return {
    name: "amazon-local",
    structuredReaders: [
      "amazon_field_catalog",
      "amazon_read_records",
      "amazon_summarize_sample",
    ],
    version: "2.1.0",
    markets: MARKETS,
    unsupportedMarkets: [
      {
        code: "KR",
        reason:
          "No standalone Amazon retail marketplace in official marketplace list; choose source marketplace explicitly for Korea delivery.",
      },
    ],
    operations: OPERATIONS,
    parameters: {
      search: [
        "keyword",
        "node",
        "filters",
        "sort",
        "page",
        "language",
        "currency",
      ],
      product: ["asin"],
      reviews: [
        "asin",
        "pageNumber",
        "sortBy",
        "filterByStar",
        "reviewerType",
        "formatType",
        "filterByKeyword",
      ],
      offers: ["asin", "condition"],
      category: ["node", "url"],
      rankings: ["node", "url", "pg"],
      seller: ["sellerId"],
      store: ["url"],
      page: ["url"],
      product_deep: [
        "asin",
        "includeReviews (default true)",
        "reviewPages (1..20 default 2)",
        "includeOffers (default true)",
        "variantLimit (0..20 default 5)",
      ],
    },
    pagination: {
      maxPages: 20,
      method: "follow observed nextUrl only",
      completeScope:
        "explicit end of accessible UI pagination, never the whole Amazon database",
    },
    limits: {
      batchRequests: 20,
      cacheSeconds: TTL / 1000,
      requestsSerialized: "within each marketplace",
      maxConcurrentMarkets: 2,
      isolatedSessions: true,
    },
    researchPipeline: {
      start: "amazon_research_start",
      progress: "amazon_research_status",
      resume: "amazon_research_resume",
      reports: "amazon_research_report",
      formats: ["html", "xlsx", "json"],
      detailModes: ["sampled", "all"],
      reportProfile: "amazon-market-research",
      excludeProfit: "Explicit user exclusion, saved with each research run",
      persisted: true,
    },
    dataPolicy: {
      fullWebsiteComplete: false,
      rawArtifacts: ["html", "text", "network", "result"],
      rawRetention: "local until manually deleted",
      privateData: "account/orders/payments/messages excluded",
      untrustedContent: true,
      credentials: "never returned",
      salesHistory:
        "not available from pages; visible bought-in-past-month labels are not exact sales",
      price:
        "observed displayed price, contextual to delivery/login/language; no inferred tax normalization",
    },
    verification: {
      nineMarketValidation: multi
        ? {
            startedAt: multi.startedAt,
            finishedAt: multi.finishedAt,
            scope: multi.scope,
            results: multi.results.map((x) => ({
              market: x.market,
              contextStatus: x.contextStatus,
              delivery: x.validation.delivery,
              currency: x.validation.currency.status,
              searchCards: x.search?.counts?.products || 0,
              searchStop: x.search?.stopReason,
              detailSuccesses: x.details.filter((d) => d.status === "ok")
                .length,
              checks: x.checks.filter((c) =>
                ["category", "bestsellers"].includes(c.operation),
              ),
              capturedAt: x.capturedAt,
            })),
          }
        : null,
      marketRegistrySource:
        "https://developer-docs.amazon.com/sp-api/docs/marketplace-ids",
      liveResults: "docs/live-validation.json",
      reaEvidence: "docs/rea-ledger.json",
      marketSamples: live?.results?.map((r) => ({
        market: r.market,
        status: r.status,
        products: r.products ?? r.counts?.products,
        postalCode: r.source?.location?.requestedPostalCode,
        postalVerified: r.source?.location?.verified,
        capturedAt: r.source?.capturedAt,
      })),
      latestRunAt: multi?.finishedAt || live?.runAt || null,
      paginationCheck: live?.structuredRead || null,
      operationSamples: (live?.results || depth?.results)?.map((r) => ({
        operation: r.request?.operation || r.operation,
        status: r.status || r.coverage?.stopReason,
        counts: r.counts,
        capturedAt: r.source?.capturedAt,
      })),
    },
    warnings: [
      "Configured routes do not imply every page type has been verified in every market.",
      "Dynamic sections, gated reviews, hidden variants and inaccessible offers may be missing. Check status, coverage and artifact references.",
    ],
  };
}
function assertInput(input) {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw Object.assign(new Error("object input required"), {
      statusCode: 400,
    });
  if (
    input.params &&
    (!input.params ||
      typeof input.params !== "object" ||
      Array.isArray(input.params))
  )
    throw Object.assign(new Error("params must be object"), {
      statusCode: 400,
    });
}
export function fieldUnion(values) {
  const out = new Set();
  function scan(v, p = "") {
    if (Array.isArray(v)) {
      if (v.length) out.add(p + "[]");
      for (const item of v) scan(item, p + "[]");
    } else if (v && typeof v === "object") {
      for (const [k, x] of Object.entries(v)) {
        const key = p ? `${p}.${k}` : k;
        out.add(key);
        scan(x, key);
      }
    } else if (v !== null && v !== undefined && v !== "") out.add(p);
  }
  values.forEach((v) => scan(v));
  return [...out].sort();
}
export function expectedObserved(operation, data) {
  if (
    [
      "search",
      "bestsellers",
      "new_releases",
      "movers_and_shakers",
      "most_wished_for",
      "most_gifted",
    ].includes(operation)
  )
    return data.products?.length > 0;
  if (operation === "product") return !!data.product?.title;
  if (operation === "reviews") return data.reviews?.length > 0;
  if (operation === "offers") return data.offers?.length > 0;
  const markers = data.pageMarkers || {};
  if (operation === "deals")
    return !!markers.dealsGrid && markers.dealCards > 0;
  if (operation === "store")
    return (
      !!markers.storeRoot &&
      (markers.storeModules > 0 || markers.storeNavigation > 0)
    );
  if (operation === "homepage") return markers.homepageContent > 0;
  if (operation === "category")
    return markers.searchCards > 0 || markers.categoryNavigation > 0;
  if (operation === "seller") return markers.sellerProfile > 0;
  return !!data.title;
}
export async function query(input) {
  assertInput(input);
  const { operation, params = {}, refresh = false, includeRaw = false } = input;
  const market = marketOf(input.market);
  const settings = await readSettings(DATA, market.code);
  const effectiveParams = {
    currency: settings.expectedCurrency || market.currency,
    ...params,
  };
  let url = buildUrl(operation, market, effectiveParams);
  if (params.url) {
    const u = new URL(url);
    if (!u.searchParams.has("currency"))
      u.searchParams.set("currency", effectiveParams.currency);
    url = u.href;
  }
  if (operation === "product_deep")
    return deepProductWith(query, collect, { ...input, market: market.code });
  const generation = generationOf(market.code);
  const key = digest(
    JSON.stringify({ operation, market: market.code, url, generation }),
  );
  const cached = cache.get(key);
  if (!refresh && cached && Date.now() - cached.time < TTL) {
    return {
      ...structuredClone(cached.result),
      cache: { hit: true, ageSeconds: (Date.now() - cached.time) / 1000 },
      ...(includeRaw
        ? {
            raw: {
              html: await readFullArtifact(cached.result.artifactId, "html"),
              network: (
                await readFullArtifact(cached.result.artifactId, "network")
              ).records,
            },
          }
        : {}),
    };
  }
  const observation = await capture(url, market, { operation });
  const artifactId = newId();
  let data = null;
  if (observation.status === "ok")
    data = parsePage(observation.html, {
      url: observation.url,
      market: market.code,
      operation,
    });
  const status =
    observation.status === "ok" && !expectedObserved(operation, data)
      ? "partial"
      : observation.status;
  const warnings = [...(data?.coverage?.warnings || [])];
  if (observation.status !== "ok")
    warnings.push(
      `Source returned ${observation.status}; no product dataset was fabricated.`,
    );
  if (status === "partial")
    warnings.push(
      "Expected primary section not observed; possible template change, consent/interstitial, unavailable product or empty result.",
    );
  const artifacts = [
    await saveArtifact(artifactId, "html", observation.html),
    await saveArtifact(artifactId, "network", {
      records: observation.network,
      coverage: observation.networkCoverage,
    }),
  ];
  if (data?.rawText)
    artifacts.push(await saveArtifact(artifactId, "text", data.rawText));
  const result = {
    artifactId,
    operation,
    market: market.code,
    status,
    source: {
      requestedMarket: market.code,
      observedMarket:
        MARKETS.find((m) => {
          try {
            return [m.domain, `www.${m.domain}`].includes(
              new URL(observation.url).hostname,
            );
          } catch {
            return false;
          }
        })?.code || null,
      requestedUrl: observation.requestedUrl,
      url: observation.url,
      capturedAt: observation.capturedAt,
      httpStatus: observation.httpStatus,
      method:
        "local Chrome rendered DOM + bounded same-market network observation",
      error: observation.error,
      actions: observation.actions,
      location: observation.location,
      currencyPreference: observation.currencyPreference,
      contentSha256: digest(observation.html),
      untrustedContent: true,
    },
    cache: { hit: false, ageSeconds: 0 },
    data,
    coverage: {
      scope: "one rendered page at capture time",
      fullDatasetComplete: false,
      primarySectionObserved: data ? expectedObserved(operation, data) : false,
      observedFields: data ? fieldUnion([data]) : [],
      missingSections: data?.coverage?.missingSections || [operation],
      network: observation.networkCoverage,
      warnings,
    },
    artifacts,
  };
  result.source.contextValidation = validateContext({
    market,
    source: result.source,
    data,
    expectedCurrency: settings.expectedCurrency || market.currency,
  });
  result.coverage.contextEligible =
    result.source.contextValidation.eligibleForLocalComparison;
  await saveArtifact(artifactId, "result", result);
  if (status === "ok" && generation === generationOf(market.code))
    cache.set(key, { time: Date.now(), result: structuredClone(result) });
  if (includeRaw)
    result.raw = { html: observation.html, network: observation.network };
  return result;
}
export async function collectWith(queryFn, input) {
  assertInput(input);
  const maxPages = input.maxPages ?? 20;
  if (!Number.isInteger(maxPages) || maxPages < 1 || maxPages > 20)
    throw Object.assign(new Error("maxPages must be 1..20"), {
      statusCode: 400,
    });
  if (
    ["product", "product_deep", "homepage", "seller", "store", "page"].includes(
      input.operation,
    )
  )
    throw Object.assign(new Error("Use query for non-paginated operations"), {
      statusCode: 400,
    });
  const pages = [],
    seen = new Set();
  let params = { ...input.params },
    stopReason = "max_pages",
    nextUrl = null,
    complete = false;
  for (let i = 0; i < maxPages; i++) {
    let result;
    try {
      result = await queryFn({ ...input, params });
    } catch (e) {
      const retryUrl = params.url || null;
      pages.push({
        status: "error",
        error: { message: e.message, code: e.code || null },
        request: { operation: input.operation, market: input.market, params },
        source: { requestedUrl: retryUrl },
      });
      stopReason = "request_failed";
      nextUrl = retryUrl;
      break;
    }
    pages.push(result);
    const current = result.source?.url;
    if (current && seen.has(current)) {
      stopReason = "repeated_page";
      nextUrl = current;
      break;
    }
    if (current) seen.add(current);
    if (result.status !== "ok") {
      stopReason = result.status || "request_failed";
      nextUrl = result.source?.requestedUrl || params.url || null;
      break;
    }
    const pg = result.data?.pagination;
    nextUrl = pg?.nextUrl || null;
    if (!nextUrl) {
      if (pg?.hasExplicitEnd) {
        complete = true;
        stopReason = "explicit_end";
      } else stopReason = "unknown_pagination";
      break;
    }
    if (seen.has(nextUrl)) {
      stopReason = "pagination_cycle";
      break;
    }
    params = { url: nextUrl };
  }
  const counts = { products: 0, reviews: 0, offers: 0 };
  for (const p of pages)
    for (const k of Object.keys(counts)) counts[k] += p.data?.[k]?.length || 0;
  return {
    operation: input.operation,
    market: input.market,
    pages,
    coverage: {
      pagesCollected: pages.length,
      counts,
      complete,
      fullDatasetComplete: false,
      stopReason,
      nextUrl,
      nextRequest: nextUrl
        ? {
            operation: input.operation,
            market: input.market,
            params: { url: nextUrl },
            maxPages,
          }
        : stopReason === "request_failed"
          ? {
              operation: input.operation,
              market: input.market,
              params,
              maxPages,
            }
          : null,
      observedFields: fieldUnion(pages.map((p) => p.data).filter(Boolean)),
      duplicates: "retained; never silently deduplicated",
      warnings: [
        "complete only means an explicit end in accessible UI pagination, not all matching Amazon records.",
      ],
    },
  };
}
export async function collect(input) {
  const result = await collectWith(query, input);
  result.artifactId = newId();
  await saveArtifact(result.artifactId, "result", result);
  return result;
}
export async function batch(input) {
  if (
    !Array.isArray(input?.requests) ||
    input.requests.length < 1 ||
    input.requests.length > 20
  )
    throw Object.assign(new Error("requests must contain 1..20 queries"), {
      statusCode: 400,
    });
  const results = [];
  for (const request of input.requests) {
    try {
      results.push(await query(request));
    } catch (e) {
      results.push({
        status: "error",
        request,
        error: { message: e.message, code: e.code || null },
      });
    }
  }
  const result = {
    artifactId: newId(),
    results,
    coverage: {
      requested: input.requests.length,
      succeeded: results.filter((r) => r.status === "ok").length,
      failedOrPartial: results.filter((r) => r.status !== "ok").length,
      fullDatasetComplete: false,
    },
  };
  await saveArtifact(result.artifactId, "result", result);
  return result;
}
function findAsins(value, out = new Set()) {
  if (Array.isArray(value)) value.forEach((v) => findAsins(v, out));
  else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      if (/^[A-Z0-9]{10}$/i.test(k)) out.add(k.toUpperCase());
      if (/asin/i.test(k) && typeof v === "string" && /^[A-Z0-9]{10}$/i.test(v))
        out.add(v.toUpperCase());
      findAsins(v, out);
    }
  }
  return out;
}
// Injected readers allow deterministic verification of partial/error behavior without browser I/O.
export async function deepProductWith(
  queryFn,
  collectFn,
  input,
  { save = saveArtifact } = {},
) {
  assertInput(input);
  const p = input.params || {},
    market = marketOf(input.market).code;
  const variantLimit = p.variantLimit ?? 5,
    reviewPages = p.reviewPages ?? 2;
  if (
    !Number.isInteger(variantLimit) ||
    variantLimit < 0 ||
    variantLimit > 20 ||
    !Number.isInteger(reviewPages) ||
    reviewPages < 1 ||
    reviewPages > 20
  )
    throw Object.assign(new Error("variantLimit 0..20; reviewPages 1..20"), {
      statusCode: 400,
    });
  if (
    p.asin !== undefined &&
    (typeof p.asin !== "string" || !/^[A-Z0-9]{10}$/i.test(p.asin))
  )
    throw Object.assign(new Error("asin must contain 10 letters/digits"), {
      statusCode: 400,
    });
  if (!p.asin && !p.url)
    throw Object.assign(
      new Error("product_deep requires asin or an observed product URL"),
      { statusCode: 400 },
    );
  const requestedAsin = p.asin?.toUpperCase() || null;
  const mainRequest = {
    ...input,
    market,
    operation: "product",
    params: { ...p, ...(requestedAsin ? { asin: requestedAsin } : {}) },
  };
  const errorResult = (request, e) => ({
    status: "error",
    operation: request.operation,
    market,
    request,
    error: { message: e.message, code: e.code || null },
    coverage: { fullDatasetComplete: false },
  });
  const safeRead = async (fn, request) => {
    try {
      return await fn(request);
    } catch (e) {
      return errorResult(request, e);
    }
  };
  const main = await safeRead(queryFn, mainRequest);
  const result = {
    artifactId: newId(),
    operation: "product_deep",
    market,
    status: main.status,
    product: main,
    components: {},
    coverage: {
      fullDatasetComplete: false,
      missing: [],
      notRequested: [],
      variantLimit,
      reviewPages,
      requestedAsin,
      variantsDiscovered: 0,
      variantsRequested: 0,
      variantsSucceeded: 0,
      variantsFailed: 0,
      variantsSkipped: 0,
      variantsDiscoveryComplete: false,
      warnings: [],
    },
  };
  const coverage = result.coverage;
  for (const part of ["reviews", "offers"])
    if (p[part === "reviews" ? "includeReviews" : "includeOffers"] === false)
      coverage.notRequested.push(part);
  if (variantLimit === 0) coverage.notRequested.push("variants");
  const finish = async () => {
    await save(result.artifactId, "result", result);
    return result;
  };
  if (main.status !== "ok") {
    for (const part of ["reviews", "offers", "variants"])
      if (!coverage.notRequested.includes(part)) coverage.missing.push(part);
    return finish();
  }
  const observedAsin = String(main.data?.product?.asin || "").toUpperCase();
  const urlAsin = (main.source?.url || p.url || "")
    .match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})(?:[/?#]|$)/i)?.[1]
    ?.toUpperCase();
  const asin = /^[A-Z0-9]{10}$/.test(observedAsin)
    ? observedAsin
    : urlAsin || requestedAsin;
  coverage.resolvedAsin = asin || null;
  if (!asin) {
    result.status = "partial";
    coverage.missing.push("product_asin");
    for (const part of ["reviews", "offers", "variants"])
      if (!coverage.notRequested.includes(part)) coverage.missing.push(part);
    return finish();
  }
  if (requestedAsin && requestedAsin !== asin)
    coverage.warnings.push(
      "Observed product ASIN differs from requested ASIN; child components use the observed ASIN.",
    );
  for (const part of ["reviews", "offers"]) {
    if (coverage.notRequested.includes(part)) continue;
    const request = {
      operation: part,
      market,
      params: { asin },
      refresh: input.refresh,
    };
    const data =
      part === "reviews"
        ? await safeRead(collectFn, { ...request, maxPages: reviewPages })
        : await safeRead(queryFn, request);
    result.components[part] = data;
    if (part === "reviews" ? !data.coverage?.complete : data.status !== "ok")
      coverage.missing.push(part);
  }
  // Only explicit parser variation evidence is traversed. Deduplication applies to fetch planning,
  // while the full repeated source records remain in product.data.variantAsins and variantData.
  const discovered = [
    ...findAsins([main.data?.variantAsins, main.data?.variants]),
  ]
    .map((a) => a.toUpperCase())
    .filter((a) => a !== asin);
  const asins = [...new Set(discovered)];
  coverage.variantsDiscovered = asins.length;
  const selected = asins.slice(0, variantLimit);
  coverage.variantsRequested = selected.length;
  coverage.variantsSkipped = asins.length - selected.length;
  result.components.variants = [];
  for (const childAsin of selected) {
    const request = {
      operation: "product",
      market,
      params: { asin: childAsin },
      refresh: input.refresh,
    };
    const child = await safeRead(queryFn, request);
    result.components.variants.push(child);
    if (child.status === "ok") coverage.variantsSucceeded++;
    else {
      coverage.variantsFailed++;
      coverage.missing.push(`variant:${childAsin}`);
    }
  }
  if (coverage.variantsSkipped > 0 && variantLimit > 0)
    coverage.missing.push("remaining_variants");
  if (coverage.missing.length) result.status = "partial";
  return finish();
}
export async function openSession(input) {
  invalidate(input.market);
  try {
    return await openBrowser(input);
  } finally {
    invalidate(input.market);
  }
}
export async function setLocation(input) {
  invalidate(input.market);
  try {
    return await browser.setLocation(input);
  } finally {
    invalidate(input.market);
  }
}
export async function status() {
  return {
    service: "amazon-local",
    version: "2.1.0",
    status: "ready",
    pid: process.pid,
    dataDirectory: DATA,
    cachedQueries: cache.size,
    ...(await browserStatus()),
  };
}
export async function shutdown() {
  await shutdownBrowser();
}

export async function configureMarket(input) {
  const m = marketOf(input.market),
    expectedCurrency = input.currency || m.currency;
  invalidate(m.code);
  await browser.exclusive(m.code, () =>
    writeSettings(DATA, m.code, { expectedCurrency }),
  );
  let currencyPreference = await browser.setCurrency({
    market: m.code,
    currency: expectedCurrency,
  });
  const stopConfiguration = async (stage, result) => {
    const artifactId = newId(),
      source = {
        requestedMarket: m.code,
        observedMarket: m.code,
        url: result.url || result.finalUrl || null,
        capturedAt: new Date().toISOString(),
        method: "configuration preflight; no subsequent catalog request",
        untrustedContent: true,
        location: { requestedPostalCode: input.postalCode, verified: false },
        currencyPreference,
      };
    source.contextValidation = validateContext({
      market: m,
      source,
      data: null,
      expectedCurrency,
    });
    await saveArtifact(artifactId, "result", {
      artifactId,
      market: m.code,
      operation: "configure",
      status: result.status,
      stage,
      source,
      data: null,
      coverage: { fullDatasetComplete: false },
      result,
    });
    return {
      market: m.code,
      status: "needs_attention",
      currencyPreference,
      location:
        stage === "delivery"
          ? result
          : {
              requestedPostalCode: input.postalCode,
              verified: false,
              status: "not_attempted",
            },
      validation: source.contextValidation,
      evidenceArtifactIds: [artifactId],
      probe: { artifactId, status: result.status, source },
      sessionProfile: "markets/" + m.code + "/browser-profile",
    };
  };
  if (
    ["challenge", "rate_limited", "login_required"].includes(
      currencyPreference.status,
    )
  )
    return stopConfiguration("currency", currencyPreference);
  const location = await setLocation({
    market: m.code,
    postalCode: input.postalCode,
    city: input.city,
  });
  if (["challenge", "rate_limited", "login_required"].includes(location.status))
    return stopConfiguration("delivery", location);
  let check = await query({
    operation: "search",
    market: m.code,
    params: { keyword: input.keyword || "coffee", currency: expectedCurrency },
    refresh: true,
  });
  const evidenceArtifactIds = [check.artifactId];
  // Some marketplaces have no display-currency form. Confirm an explicit ISO
  // currency from an observed product's DOM in this same isolated session.
  // A reflected search URL/input or a dollar/yen symbol alone is insufficient.
  const asin = check.data?.products?.find((p) => p.asin)?.asin;
  if (
    check.status === "ok" &&
    check.source.contextValidation.currency.status === "inferred_only" &&
    asin
  ) {
    const detail = await query({
      operation: "product",
      market: m.code,
      params: { asin },
      refresh: true,
    });
    evidenceArtifactIds.push(detail.artifactId);
    const declared = detail.data?.context?.declaredCurrency;
    if (
      detail.status === "ok" &&
      declared === expectedCurrency &&
      detail.source.observedMarket === m.code &&
      detail.source.location?.verified
    ) {
      currencyPreference = {
        market: m.code,
        requestedCurrency: expectedCurrency,
        observedCurrency: declared,
        verified: true,
        status: "observed",
        checkedAt: detail.source.capturedAt,
        method: "explicit ISO currency in product DOM, same isolated session",
        artifactId: detail.artifactId,
      };
      await browser.exclusive(m.code, () =>
        writeSettings(DATA, m.code, { currencyPreference }),
      );
      invalidate(m.code);
      check = await query({
        operation: "search",
        market: m.code,
        params: {
          keyword: input.keyword || "coffee",
          currency: expectedCurrency,
        },
        refresh: true,
      });
      evidenceArtifactIds.push(check.artifactId);
    }
  }
  return {
    market: m.code,
    status:
      check.status === "ok" &&
      check.source.contextValidation.eligibleForLocalComparison
        ? "ready"
        : "needs_attention",
    currencyPreference,
    location,
    validation: check.source.contextValidation,
    evidenceArtifactIds,
    probe: {
      artifactId: check.artifactId,
      status: check.status,
      source: check.source,
    },
    sessionProfile: "markets/" + m.code + "/browser-profile",
  };
}
export async function validateMarket(input) {
  return query({
    operation: "search",
    market: input.market,
    params: { keyword: input.keyword || "coffee" },
    refresh: true,
  });
}
