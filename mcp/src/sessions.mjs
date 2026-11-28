import fs from "node:fs/promises";
import path from "node:path";
import { marketOf } from "./markets.mjs";
export function createScheduler(limit = 2) {
  const tails = new Map();
  let active = 0;
  const waiting = [];
  async function acquire() {
    if (active >= limit) await new Promise((r) => waiting.push(r));
    else active++;
  }
  function release() {
    const next = waiting.shift();
    if (next) next();
    else active--;
  }
  return {
    async run(code, fn) {
      const previous = tails.get(code) || Promise.resolve();
      const task = previous
        .catch(() => {})
        .then(async () => {
          await acquire();
          try {
            return await fn();
          } finally {
            release();
          }
        });
      tails.set(code, task);
      try {
        return await task;
      } finally {
        if (tails.get(code) === task) tails.delete(code);
      }
    },
    status: () => ({
      active,
      waiting: waiting.length,
      markets: [...tails.keys()],
      concurrency: limit,
    }),
  };
}
export const scheduler = createScheduler(2);
export const sessionDir = (data, code) =>
  path.join(data, "markets", marketOf(code).code);
export async function readSettings(data, code) {
  try {
    return JSON.parse(
      await fs.readFile(
        path.join(sessionDir(data, code), "settings.json"),
        "utf8",
      ),
    );
  } catch {
    return { market: marketOf(code).code, verified: false };
  }
}
export async function writeSettings(data, code, patch) {
  const dir = sessionDir(data, code);
  await fs.mkdir(dir, { recursive: true, mode: 0o700 });
  const current = await readSettings(data, code);
  const value = { ...current, ...patch, market: marketOf(code).code };
  const tmp = path.join(dir, "settings.json.tmp");
  await fs.writeFile(tmp, JSON.stringify(value, null, 2), { mode: 0o600 });
  await fs.rename(tmp, path.join(dir, "settings.json"));
  return value;
}
