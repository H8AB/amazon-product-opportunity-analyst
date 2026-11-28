import {
  configureSchema,
  validateSchema,
  runSchema,
  runIdSchema,
} from "./pipeline-schema.mjs";
import { recordsSchema, summarySchema } from "./research-schema.mjs";
import express from "express";
import { z } from "zod";
import { pathToFileURL } from "node:url";
import { OPERATIONS, MARKETS } from "./markets.mjs";
import { PORT, SERVICE_NAME } from "./client.mjs";

const operationSchema = z.enum(Object.keys(OPERATIONS));
const marketSchema = z
  .string()
  .min(2)
  .max(5)
  .regex(/^[a-zA-Z]+$/);
export const querySchema = z
  .object({
    operation: operationSchema,
    market: marketSchema,
    params: z.record(z.string(), z.unknown()).optional(),
    refresh: z.boolean().optional(),
    includeRaw: z.boolean().optional(),
  })
  .strict();
export const collectSchema = z
  .object({
    operation: operationSchema,
    market: marketSchema,
    params: z.record(z.string(), z.unknown()).optional(),
    maxPages: z.number().int().min(1).max(20).default(20),
    refresh: z.boolean().optional(),
  })
  .strict();
export const batchSchema = z
  .object({ requests: z.array(querySchema).min(1).max(20) })
  .strict();
export const sessionSchema = z
  .object({ market: marketSchema, url: z.string().url().optional() })
  .strict();
export const locationSchema = z
  .object({
    market: marketSchema,
    postalCode: z.string().min(1).max(20),
    city: z.string().min(1).max(100).optional(),
  })
  .strict();
export const artifactSchema = z
  .object({
    id: z
      .string()
      .min(1)
      .max(160)
      .regex(/^[a-zA-Z0-9_.-]+$/),
    kind: z.enum(["result", "html", "network", "text"]).default("result"),
    offset: z.coerce.number().int().min(0).default(0),
    limit: z.coerce.number().int().min(1).max(50000).default(50000),
  })
  .strict();

const operation = { type: "string", enum: Object.keys(OPERATIONS) };
const market = {
  type: "string",
  minLength: 2,
  maxLength: 5,
  pattern: "^[a-zA-Z]+$",
  description: `Marketplace code; supported: ${MARKETS.map((m) => m.code).join(", ")}. GB aliases UK; KR has no independent marketplace.`,
};
const params = {
  type: "object",
  additionalProperties: true,
  description:
    "Operation arguments; consult /v1/capabilities. URL inputs must be public pages on the selected Amazon marketplace.",
};
const Query = {
  type: "object",
  additionalProperties: false,
  required: ["operation", "market"],
  properties: {
    operation,
    market,
    params,
    refresh: { type: "boolean" },
    includeRaw: { type: "boolean" },
  },
};
const Collect = {
  type: "object",
  additionalProperties: false,
  required: ["operation", "market"],
  properties: {
    operation,
    market,
    params,
    maxPages: { type: "integer", minimum: 1, maximum: 20, default: 20 },
    refresh: { type: "boolean" },
  },
};
const Batch = {
  type: "object",
  additionalProperties: false,
  required: ["requests"],
  properties: {
    requests: {
      type: "array",
      minItems: 1,
      maxItems: 20,
      items: { $ref: "#/components/schemas/Query" },
    },
  },
};
const Session = {
  type: "object",
  additionalProperties: false,
  required: ["market"],
  properties: { market, url: { type: "string", format: "uri" } },
};
const Location = {
  type: "object",
  additionalProperties: false,
  required: ["market", "postalCode"],
  properties: {
    market,
    postalCode: {
      type: "string",
      minLength: 1,
      maxLength: 20,
      description:
        "Local-market delivery postal code. Updates browser delivery context only; does not add an account address or make a purchase.",
    },
    city: {
      type: "string",
      minLength: 1,
      maxLength: 100,
      description:
        "Optional city/suburb selection when the marketplace postal-code UI requires it. If the result reports city_required, choose from its returned choices and retry.",
    },
  },
};
const response = (description) => ({
  description,
  content: {
    "application/json": {
      schema: { type: "object", additionalProperties: true },
    },
  },
});
function post(summary, schema) {
  return {
    summary,
    requestBody: {
      required: true,
      content: {
        "application/json": {
          schema: { $ref: `#/components/schemas/${schema}` },
        },
      },
    },
    responses: {
      200: response(
        "Result with explicit coverage, source timestamps, and artifact references",
      ),
      400: response("Invalid request or unsupported operation"),
      500: response("Acquisition or service error"),
    },
  };
}
export function openApiDocument(port = PORT) {
  return {
    openapi: "3.1.0",
    info: {
      title: "Amazon Local MCP & API",
      version: "2.1.0",
      description:
        "Local browser-backed public catalog acquisition. Configured routes do not establish live marketplace availability or complete dataset coverage.",
    },
    servers: [{ url: `http://127.0.0.1:${port}` }],
    paths: {
      "/v1/market/configure": {
        post: post(
          "Configure isolated market session and verify delivery/currency",
          "Configure",
        ),
      },
      "/v1/market/validate": {
        post: post("Fresh context verification", "Validate"),
      },
      "/v1/research/start": {
        post: post("Start persisted research and reports", "ResearchRun"),
      },
      "/v1/research/status": {
        post: post("Research progress and report paths", "RunId"),
      },
      "/v1/research/resume": {
        post: post("Resume incomplete markets", "RunId"),
      },
      "/v1/research/report": {
        post: post("Rebuild reports from retained sources", "RunId"),
      },
      "/v1/research/runs": {
        get: {
          summary: "List local research runs",
          responses: { 200: response("Latest runs") },
        },
      },
      "/health": {
        get: {
          summary: "Service identity and runtime status",
          responses: { 200: response("Health status") },
        },
      },
      "/v1/capabilities": {
        get: {
          summary: "Operations, marketplaces, parameters, and limits",
          responses: { 200: response("Capability inventory") },
        },
      },
      "/v1/fields": {
        get: {
          summary: "Field catalog",
          responses: { 200: response("Fields and limitations") },
        },
      },
      "/v1/records": { post: post("Read structured saved records", "Records") },
      "/v1/summary": {
        post: post(
          "Summarize saved sample by currency and delivery context",
          "Summary",
        ),
      },
      "/v1/query": {
        post: post(
          "Read one public page or bounded product detail expansion",
          "Query",
        ),
      },
      "/v1/collect": {
        post: post(
          "Follow observed next-page links, preserving every page and continuation",
          "Collect",
        ),
      },
      "/v1/batch": {
        post: post("Run up to 20 independently reported requests", "Batch"),
      },
      "/v1/session": {
        post: post(
          "Open a dedicated browser session for manual login or delivery settings",
          "Session",
        ),
      },
      "/v1/location": {
        post: post(
          "Set browser delivery context to a local-market postal code; no saved-address or purchase changes",
          "Location",
        ),
      },
      "/v1/artifacts/{id}": {
        get: {
          summary: "Read a saved artifact in character ranges",
          parameters: [
            {
              in: "path",
              name: "id",
              required: true,
              schema: {
                type: "string",
                pattern: "^[a-zA-Z0-9_.-]+$",
                minLength: 1,
                maxLength: 160,
              },
            },
            {
              in: "query",
              name: "kind",
              schema: {
                type: "string",
                enum: ["result", "html", "network", "text"],
                default: "result",
              },
            },
            {
              in: "query",
              name: "offset",
              schema: { type: "integer", minimum: 0, default: 0 },
            },
            {
              in: "query",
              name: "limit",
              schema: {
                type: "integer",
                minimum: 1,
                maximum: 50000,
                default: 50000,
              },
            },
          ],
          responses: {
            200: response("Artifact content chunk and continuation"),
            400: response("Invalid arguments"),
            404: response("Artifact not found"),
          },
        },
      },
      "/openapi.json": {
        get: {
          summary: "This OpenAPI document",
          responses: { 200: response("OpenAPI 3.1 document") },
        },
      },
    },
    components: {
      schemas: {
        Configure: z.toJSONSchema(configureSchema),
        Validate: z.toJSONSchema(validateSchema),
        ResearchRun: z.toJSONSchema(runSchema),
        RunId: z.toJSONSchema(runIdSchema),
        Query,
        Collect,
        Batch,
        Session,
        Location,
        Records: z.toJSONSchema(recordsSchema),
        Summary: z.toJSONSchema(summarySchema),
      },
    },
  };
}

function isLocalHost(host) {
  try {
    return ["127.0.0.1", "localhost", "[::1]"].includes(
      new URL(`http://${host}`).hostname,
    );
  } catch {
    return false;
  }
}
export function createApp(core, { port = PORT } = {}) {
  const app = express();
  app.disable("x-powered-by");
  app.use((req, res, next) => {
    const remote = req.socket.remoteAddress;
    if (
      !["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(remote) ||
      !isLocalHost(req.headers.host || "") ||
      req.headers.origin
    ) {
      return res.status(403).json({
        error: {
          code: "local_only",
          message:
            "Only local API clients without a browser Origin header are accepted",
        },
      });
    }
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    next();
  });
  app.use(express.json({ limit: "1mb", strict: true }));
  app.get("/health", async (req, res) =>
    res.json({
      service: SERVICE_NAME,
      version: "2.1.0",
      status: "ok",
      runtime: await core.status(),
    }),
  );
  app.get("/v1/research/runs", async (req, res) =>
    res.json(await core.listRuns()),
  );
  app.get("/v1/fields", (req, res) => res.json(core.fieldCatalog()));
  app.get("/v1/capabilities", (req, res) => res.json(core.capabilities()));
  app.get("/openapi.json", (req, res) => res.json(openApiDocument(port)));
  for (const [route, schema, method] of [
    ["records", recordsSchema, "readRecords"],
    ["summary", summarySchema, "summarizeSample"],
    ["market/configure", configureSchema, "configureMarket"],
    ["market/validate", validateSchema, "validateMarket"],
    ["research/start", runSchema, "startRun"],
    ["research/status", runIdSchema, "getRunStatus"],
    ["research/resume", runIdSchema, "resumeRun"],
    ["research/report", runIdSchema, "buildRunReport"],
    ["query", querySchema, "query"],
    ["collect", collectSchema, "collect"],
    ["batch", batchSchema, "batch"],
    ["session", sessionSchema, "openSession"],
    ["location", locationSchema, "setLocation"],
  ]) {
    app.post(`/v1/${route}`, async (req, res) =>
      res.json(await core[method](schema.parse(req.body))),
    );
  }
  app.get("/v1/artifacts/:id", async (req, res) =>
    res.json(
      await core.getArtifact(
        artifactSchema.parse({ ...req.query, id: req.params.id }),
      ),
    ),
  );
  app.use((req, res) =>
    res
      .status(404)
      .json({ error: { code: "not_found", message: "Unknown endpoint" } }),
  );
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    const status =
      error instanceof z.ZodError
        ? 400
        : [400, 401, 403, 404, 409, 413, 422, 429, 502, 503, 504].includes(
              error.statusCode || error.status,
            )
          ? error.statusCode || error.status
          : 500;
    res.status(status).json({
      error: {
        code:
          error instanceof z.ZodError
            ? "validation_error"
            : error.code || error.type || "request_failed",
        message:
          error instanceof z.ZodError
            ? "Invalid request parameters"
            : error.message || "Request failed",
        ...(error instanceof z.ZodError
          ? {
              details: error.issues.map(({ path, message }) => ({
                path,
                message,
              })),
            }
          : {}),
      },
    });
  });
  return app;
}

export async function startServer({ core, port = PORT } = {}) {
  core ||= await import("./core.mjs");
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error("AMAZON_PORT must be a valid TCP port");
  const app = createApp(core, { port });
  const server = await new Promise((resolve, reject) => {
    const server = app.listen(port, "127.0.0.1", () => resolve(server));
    server.once("error", reject);
  });
  const close = async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    await core.shutdown();
  };
  return { app, server, close };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    const running = await startServer();
    console.error(`Amazon local API listening at http://127.0.0.1:${PORT}`);
    let closing = false;
    for (const signal of ["SIGINT", "SIGTERM"])
      process.on(signal, async () => {
        if (closing) return;
        closing = true;
        await running.close();
        process.exit(0);
      });
  } catch (error) {
    // Concurrent lazy starters race safely: the winner owns the port.
    if (error.code === "EADDRINUSE") process.exit(0);
    console.error(error.message);
    process.exit(1);
  }
}
