import { spawn } from "node:child_process";
import { mkdir, open } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

export const ROOT = fileURLToPath(new URL("../", import.meta.url));
export const DATA_DIR = process.env.AMAZON_DATA_DIR || path.join(ROOT, "var");
export const SERVICE_NAME = "amazon-local-mcp-api";
export const PORT = Number(process.env.AMAZON_PORT || 9365);
export const API_BASE = `http://127.0.0.1:${PORT}`;
let starting;

export async function health(base = API_BASE) {
  try {
    const response = await fetch(`${base}/health`, {
      signal: AbortSignal.timeout(1500),
    });
    const value = await response.json();
    if (!response.ok || value.service !== SERVICE_NAME) return null;
    return value;
  } catch {
    return null;
  }
}

export async function ensureService() {
  const current = await health();
  if (current) {
    if (current.version !== "2.1.0")
      throw new Error(
        "Existing Amazon service version differs; stop it with its service script, then start version 2.1.0.",
      );
    return;
  }
  if (!starting)
    starting = (async () => {
      if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535)
        throw new Error("AMAZON_PORT must be a valid TCP port");
      await mkdir(DATA_DIR, { recursive: true, mode: 0o700 });
      const log = await open(path.join(DATA_DIR, "service.log"), "a", 0o600);
      let launchError;
      try {
        const child = spawn(
          process.execPath,
          [path.join(ROOT, "src/server.mjs")],
          {
            cwd: ROOT,
            detached: true,
            stdio: ["ignore", log.fd, log.fd],
            env: {
              ...process.env,
              AMAZON_DATA_DIR: DATA_DIR,
              AMAZON_PORT: String(PORT),
            },
          },
        );
        child.on("error", (error) => {
          launchError = error;
        });
        child.unref();
      } finally {
        await log.close();
      }
      const deadline = Date.now() + 15000;
      while (Date.now() < deadline) {
        if (launchError) throw launchError;
        if (await health()) return;
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      throw new Error(
        `Amazon local API did not start on ${API_BASE}. Inspect ${path.join(DATA_DIR, "service.log")}.`,
      );
    })().finally(() => {
      starting = undefined;
    });
  return starting;
}

export async function requestApi(route, body) {
  await ensureService();
  const response = await fetch(`${API_BASE}${route}`, {
    method: body === undefined ? "GET" : "POST",
    headers:
      body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(20 * 60 * 1000),
  });
  const value = await response.json();
  if (!response.ok)
    throw Object.assign(
      new Error(value.error?.message || `API returned HTTP ${response.status}`),
      {
        code: value.error?.code || "api_error",
        statusCode: response.status,
        details: value.error?.details,
      },
    );
  return value;
}
