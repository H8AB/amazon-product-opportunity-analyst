import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { DATA, ROOT, closeMarket, DEFAULT_LOCATIONS } from "./browser.mjs";
import { marketOf } from "./markets.mjs";
import { configureMarket, query, collect } from "./core.mjs";
import { analyzeRun, selectDetailAsins } from "./analysis.mjs";
import { exportReports } from "./report.mjs";
import { runSchema, runIdSchema } from "./pipeline-schema.mjs";
export const RUNS = path.join(DATA, "research-runs");
export const REPORTS = path.resolve(
  process.env.AMAZON_REPORT_DIR ||
    path.join(ROOT, "..", "amazon-research-reports"),
);
const stopStates = new Set(["challenge", "rate_limited", "login_required"]);
const acquisitionFailures = new Set([
  ...stopStates,
  "http_error",
  "redirect_out_of_scope",
  "empty",
  "error",
]);
export function summarizeRun(run) {
  return {
    id: run.runId,
    topic: run.topic,
    status: run.status,
    stage: run.stage,
    startedAt: run.startedAt,
    finishedAt: run.finishedAt,
    error: run.error,
    reports: run.reports,
    markets: run.marketRuns.map((x) => ({
      market: x.market,
      status: x.status,
      stage: x.stage,
      keyword: x.keyword,
      stopReason: x.stopReason,
      error: x.error,
      configuration: x.configuration?.status,
      context: x.configuration?.validation,
      searchArtifactId: x.searchArtifactId,
      keywordSamples: x.searches || [],
      reviews: x.reviewReads || [],
      searchCoverage: x.searchCoverage
        ? {
            stopReason: x.searchCoverage.stopReason,
            pagesFetched: x.searchCoverage.pagesFetched,
            counts: x.searchCoverage.counts,
            fullDatasetComplete: x.searchCoverage.fullDatasetComplete,
          }
        : null,
      detailsRequested: new Set((x.details||[]).map(d=>d.asin)).size,
      detailsSucceeded: new Set((x.details||[]).filter(d=>d.status==='ok').map(d=>d.asin)).size,
      detailTarget: x.strictTargetAsins?.length || x.detailTargets?.length || null,
      detailCompletion: x.strictDetailStatus || null,
      detailStopReason: x.strictDetailReason || null,
      checks: x.checks,
      artifactsRetained: x.artifactIds?.length || 0,
    })),
  };
}
// Dependencies are replaceable for deterministic restart/failure tests, without
// starting a browser or producing fabricated live evidence.
export function createPipeline(options = {}) {
  const runs = options.runs || RUNS,
    reports = options.reports || REPORTS;
  const deps = {
    configureMarket,
    query,
    collect,
    closeMarket,
    analyzeRun,
    exportReports,
    ...options.deps,
  };
  const active = new Map();
  const validId = (id) => runIdSchema.parse({ id }).id;
  const conflict = () => {
    if (active.size)
      throw Object.assign(
        new Error(
          "A research run or report export is active; inspect status first",
        ),
        { statusCode: 409 },
      );
  };
  async function persist(run) {
    const dir = path.join(runs, run.runId);
    await fs.mkdir(dir, { recursive: true, mode: 0o700 });
    const tmp = path.join(dir, randomUUID() + ".tmp");
    await fs.writeFile(tmp, JSON.stringify(run, null, 2), { mode: 0o600 });
    await fs.rename(tmp, path.join(dir, "run.json"));
  }
  async function getRun({ id }) {
    let run;
    try {
      run = JSON.parse(
        await fs.readFile(path.join(runs, validId(id), "run.json"), "utf8"),
      );
    } catch (e) {
      if (e.code === "ENOENT")
        throw Object.assign(new Error("Research run not found"), {
          statusCode: 404,
        });
      throw e;
    }
    if (run.status === "running" && !active.has(id)) run.status = "interrupted";
    return run;
  }
  async function listRuns() {
    await fs.mkdir(runs, { recursive: true, mode: 0o700 });
    const list = [];
    for (const id of await fs.readdir(runs)) {
      try {
        list.push(summarizeRun(await getRun({ id })));
      } catch {}
    }
    return {
      runs: list
        .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
        .slice(0, 100),
      scope: "latest 100 local runs",
    };
  }
  async function execute(run) {
    let saveTail = Promise.resolve();
    const save = () => (saveTail = saveTail.then(() => persist(run)));
    try {
      run.status = "running";
      run.error = null;
      run.finishedAt = null;
      await save();
      const tasks = run.config.markets.filter(
        (m) =>
          !run.marketRuns.some(
            (x) => x.market === m.market && x.status === "completed",
          ),
      );
      async function runMarket(config) {
        const m = marketOf(config.market);
        let x = run.marketRuns.find((y) => y.market === m.code);
        if (!x) {
          x = {
            market: m.code,
            keyword: config.keyword,
            artifactIds: [],
            details: [],
            checks: [],
          };
          run.marketRuns.push(x);
        }
        x.status = "running";
        x.stage = "configure";
        x.error = null;
        x.stopReason = null;
        await save();
        try {
          x.configuration = await deps.configureMarket({
            market: m.code,
            postalCode:
              config.postalCode || DEFAULT_LOCATIONS[m.code].postalCode,
            city: config.city || DEFAULT_LOCATIONS[m.code].city,
            currency: config.currency || m.currency,
            keyword: config.keyword,
          });
          x.artifactIds.push(
            ...(x.configuration.evidenceArtifactIds || [
              x.configuration.probe.artifactId,
            ]),
          );
          await save();
          if (x.configuration.probe.status !== "ok") {
            x.status = "needs_attention";
            x.stopReason = x.configuration.probe.status;
            return;
          }
          x.stage = "search";
          await save();
          const search = await deps.collect({
            operation: "search",
            market: m.code,
            params: {
              keyword: config.keyword,
              ...(config.node ? { node: config.node } : {}),
            },
            maxPages: run.config.maxPages,
            refresh: false,
          });
          x.searchArtifactId = search.artifactId;
          x.artifactIds.push(search.artifactId);
          x.searchCoverage = search.coverage;
          await save();
          const blocked = search.pages.find((p) => stopStates.has(p.status));
          if (blocked || stopStates.has(search.coverage.stopReason)) {
            x.status = "needs_attention";
            x.stopReason = blocked?.status || search.coverage.stopReason;
            return;
          }
          const cards = search.pages.flatMap((p) => p.data?.products || []);
          let searchFailed =
            search.pages.some((p) => p.status !== "ok") ||
            acquisitionFailures.has(search.coverage.stopReason) ||
            !cards.length;
          x.searches = [{keyword:config.keyword, artifactId:search.artifactId, coverage:search.coverage}];
          for (const keyword of [...new Set(config.keywords || [])].filter(k=>k!==config.keyword)) {
            const extra = await deps.collect({operation:"search",market:m.code,params:{keyword,...(config.node?{node:config.node}:{})},maxPages:run.config.maxPages,refresh:false});
            x.searches.push({keyword,artifactId:extra.artifactId,coverage:extra.coverage});
            x.artifactIds.push(extra.artifactId);
            cards.push(...extra.pages.flatMap(p=>p.data?.products||[]));
            searchFailed ||= extra.pages.some(p=>p.status!=="ok") || acquisitionFailures.has(extra.coverage.stopReason);
            await save();
            const blockedPage=extra.pages.find(p=>stopStates.has(p.status));
            if (blockedPage || stopStates.has(extra.coverage.stopReason)) {x.status="needs_attention";x.stopReason=blockedPage?.status||extra.coverage.stopReason;return;}
          }
          const asins = selectDetailAsins(cards, run.config.detailMode==='all'?new Set(cards.map(c=>c.asin).filter(Boolean)).size:run.config.detailLimit);
          x.detailTargets=asins;
          x.stage = "details";
          await save();
          for (const asin of asins) {
            if (x.details.some((d) => d.asin === asin && d.status === "ok"))
              continue;
            const r = await deps.query({
              operation: "product",
              market: m.code,
              params: { asin },
              refresh: true,
            });
            x.artifactIds.push(r.artifactId);
            x.details = x.details.filter((d) => d.asin !== asin);
            x.details.push({
              asin,
              status: r.status,
              artifactId: r.artifactId,
            });
            await save();
            if (stopStates.has(r.status)) {
              x.status = "needs_attention";
              x.stopReason = r.status;
              return;
            }
          }
          let categoryFailed = false;
          let reviewFailed = false;
          x.reviewReads ||= [];
          for (const asin of asins.slice(0, run.config.reviewLimit || 0)) {
            if (x.reviewReads.some(r=>r.asin===asin && r.status==="ok")) continue;
            const r=await deps.query({operation:"reviews",market:m.code,params:{asin,filterByStar:"critical",sortBy:"recent"},refresh:true});
            x.artifactIds.push(r.artifactId);
            x.reviewReads.push({asin,status:r.status,artifactId:r.artifactId});
            reviewFailed ||= r.status!=="ok";
            await save();
            if (r.status==="login_required") {x.stopReason="reviews_login_required";break;}
            if (stopStates.has(r.status)) {x.status="needs_attention";x.stopReason=r.status;return;}
          }
          if (config.node) {
            for (const operation of ["category", "bestsellers"]) {
              const r = await deps.query({
                operation,
                market: m.code,
                params: { node: config.node },
                refresh: true,
              });
              x.artifactIds.push(r.artifactId);
              x.checks = x.checks.filter((c) => c.operation !== operation);
              x.checks.push({
                operation,
                status: r.status,
                artifactId: r.artifactId,
              });
              await save();
              categoryFailed ||= r.status !== "ok";
              if (stopStates.has(r.status)) {
                x.stopReason = r.status;
                break;
              }
            }
          }
          const detailFailed = asins.some(
            (asin) =>
              !x.details.some((d) => d.asin === asin && d.status === "ok"),
          );
          x.status =
            x.configuration.status === "ready" &&
            !searchFailed &&
            !detailFailed &&
            !reviewFailed &&
            !categoryFailed
              ? "completed"
              : "needs_attention";
          x.stopReason ||= searchFailed
            ? search.coverage.stopReason || "no_products"
            : null;
          x.stage = "captured";
        } catch (e) {
          x.status = "failed";
          x.error = e.message;
        } finally {
          x.finishedAt = new Date().toISOString();
          await deps.closeMarket(m.code);
          await save();
        }
      }
      let index = 0;
      await Promise.all(
        Array.from({ length: 2 }, async () => {
          while (index < tasks.length) await runMarket(tasks[index++]);
        }),
      );
      run.stage = "analysis";
      run.finishedAt = new Date().toISOString();
      await save();
      const analysis = await deps.analyzeRun(run);
      run.stage = "reports";
      await save();
      run.reports = await deps.exportReports(
        analysis,
        path.join(reports, run.runId),
      );
      run.status = run.marketRuns.every((x) => x.status === "completed")
        ? "completed"
        : "partial";
      run.stage = "finished";
      await save();
    } catch (e) {
      run.status = "failed";
      run.error = e.message;
      await persist(run).catch(() => {});
    } finally {
      active.delete(run.runId);
    }
  }
  async function startRun(input) {
    const config = runSchema.parse(input);
    conflict();
    const codes = config.markets.map((x) => x.market);
    if (new Set(codes).size !== codes.length)
      throw Object.assign(
        new Error("Duplicate market entries are not allowed"),
        { statusCode: 400 },
      );
    const run = {
      runId: randomUUID(),
      topic: config.topic,
      reportOptions: {excludeProfit: config.excludeProfit},
      strictSkill: config.reportProfile,
      startedAt: new Date().toISOString(),
      status: "running",
      stage: "queued",
      config,
      marketRuns: [],
    };
    active.set(run.runId, true);
    try {
      await persist(run);
    } catch (e) {
      active.delete(run.runId);
      throw e;
    }
    void execute(run);
    return {
      id: run.runId,
      status: "running",
      next: "amazon_research_status",
      outputDirectory: path.join(reports, run.runId),
    };
  }
  async function resumeRun({ id }) {
    validId(id);
    conflict();
    active.set(id, true);
    try {
      const r = await getRun({ id });
      if (r.status === "completed") {
        active.delete(id);
        return { id, status: r.status, reports: r.reports };
      }
      r.status = "running";
      r.stage = "queued";
      await persist(r);
      void execute(r);
      return {
        id,
        status: "running",
        preserved:
          "completed markets and successful detail pages; original artifact IDs retained",
      };
    } catch (e) {
      active.delete(id);
      throw e;
    }
  }
  async function buildRunReport({ id }) {
    validId(id);
    conflict();
    active.set(id, true);
    try {
      const run = await getRun({ id });
      const analysis = await deps.analyzeRun(run);
      run.reports = await deps.exportReports(analysis, path.join(reports, id));
      run.frameworkVersion=analysis.frameworkVersion;
      run.reportGeneratedAt=analysis.createdAt;
      if(run.stage==='strict_analysis_pending')run.stage='finished';
      await persist(run);
      return { id, reports: run.reports };
    } finally {
      active.delete(id);
    }
  }
  return {
    startRun,
    getRun,
    getRunStatus: async (input) => summarizeRun(await getRun(input)),
    listRuns,
    resumeRun,
    buildRunReport,
  };
}
const pipeline = createPipeline();
export const {
  startRun,
  getRun,
  getRunStatus,
  listRuns,
  resumeRun,
  buildRunReport,
} = pipeline;
