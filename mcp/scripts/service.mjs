import { requestApi, health, ensureService, API_BASE } from "../src/client.mjs";
const action = process.argv[2] || "status";
if (action === "start") {
  await ensureService();
  console.log(
    JSON.stringify({ api: API_BASE, health: await health() }, null, 2),
  );
} else if (action === "status")
  console.log(JSON.stringify(await health(), null, 2));
else if (action === "stop") {
  const h = await health();
  if (h?.runtime?.pid) {
    process.kill(h.runtime.pid, "SIGTERM");
    console.log("Stopped Amazon local API");
  } else console.log("Amazon local API is not running");
} else throw new Error("Usage: node scripts/service.mjs start|status|stop");
