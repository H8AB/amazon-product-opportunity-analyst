import fs from "node:fs/promises";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { DATA } from "./browser.mjs";
export const digest = (x) => createHash("sha256").update(x).digest("hex");
export const newId = () => randomUUID();
export async function saveArtifact(id, kind, value) {
  if (
    !/^[a-f0-9-]{36}$/.test(id) ||
    !["result", "html", "network", "text"].includes(kind)
  )
    throw new Error("Invalid artifact");
  const dir = path.join(DATA, "artifacts", id);
  await fs.mkdir(dir, { recursive: true, mode: 0o700 });
  const body =
    typeof value === "string" ? value : JSON.stringify(value, null, 2);
  await fs.writeFile(
    path.join(
      dir,
      kind === "result"
        ? "result.json"
        : kind === "network"
          ? "network.json"
          : kind === "html"
            ? "page.html"
            : "text.txt",
    ),
    body,
    { mode: 0o600 },
  );
  return {
    artifactId: id,
    kind,
    bytes: Buffer.byteLength(body),
    sha256: digest(body),
  };
}
export async function getArtifact({
  id,
  kind = "result",
  offset = 0,
  limit = 50000,
}) {
  if (
    !/^[a-f0-9-]{36}$/.test(id) ||
    !["result", "html", "network", "text"].includes(kind)
  )
    throw Object.assign(new Error("Invalid artifact id/kind"), {
      statusCode: 400,
    });
  offset = Number(offset);
  limit = Number(limit);
  if (
    !Number.isSafeInteger(offset) ||
    offset < 0 ||
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > 200000
  )
    throw Object.assign(new Error("Invalid offset/limit"), { statusCode: 400 });
  const filename =
    kind === "result"
      ? "result.json"
      : kind === "network"
        ? "network.json"
        : kind === "html"
          ? "page.html"
          : "text.txt";
  let text;
  try {
    text = await fs.readFile(
      path.join(DATA, "artifacts", id, filename),
      "utf8",
    );
  } catch (e) {
    throw Object.assign(new Error("Artifact not found"), { statusCode: 404 });
  }
  return {
    artifactId: id,
    kind,
    offset,
    limit,
    totalCharacters: text.length,
    nextOffset: offset + limit < text.length ? offset + limit : null,
    complete: offset + limit >= text.length,
    text: text.slice(offset, offset + limit),
    sha256: digest(text),
  };
}

export async function readFullArtifact(id, kind) {
  if (
    !/^[a-f0-9-]{36}$/.test(id) ||
    !["html", "network", "result"].includes(kind)
  )
    throw new Error("Invalid artifact");
  const content = await fs.readFile(
    path.join(
      DATA,
      "artifacts",
      id,
      kind === "html"
        ? "page.html"
        : kind === "result"
          ? "result.json"
          : "network.json",
    ),
    "utf8",
  );
  return kind === "html" ? content : JSON.parse(content);
}
