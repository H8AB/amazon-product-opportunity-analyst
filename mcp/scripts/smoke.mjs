import fs from "node:fs/promises";
import { requestApi } from "../src/client.mjs";
import { MARKETS } from "../src/markets.mjs";
const results = [];
const selected = process.argv.slice(2);
const markets = selected.length
  ? MARKETS.filter((m) => selected.includes(m.code))
  : MARKETS;
for (const m of markets) {
  const started = Date.now();
  try {
    const r = await requestApi("/v1/query", {
      operation: "search",
      market: m.code,
      params: { keyword: m.code === "JP" ? "コーヒーミル" : "coffee grinder" },
      refresh: true,
    });
    const row = {
      market: m.code,
      operation: "search",
      status: r.status,
      artifactId: r.artifactId,
      source: r.source,
      products: r.data?.products?.length || 0,
      title: r.data?.title,
      context: r.data?.context,
      pagination: r.data?.pagination,
      warnings: r.coverage?.warnings,
      durationMs: Date.now() - started,
    };
    results.push(row);
    console.log(JSON.stringify(row));
  } catch (e) {
    const row = {
      market: m.code,
      status: "error",
      message: e.message,
      durationMs: Date.now() - started,
    };
    results.push(row);
    console.log(JSON.stringify(row));
  }
  await fs.writeFile(
    new URL("../docs/market-smoke-validation.json", import.meta.url),
    JSON.stringify(
      {
        runAt: new Date().toISOString(),
        scope:
          "one search page per configured marketplace; not every operation in every market",
        results,
      },
      null,
      2,
    ),
  );
}
