import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { buildAnalysis } from "./engine";
import { parseTranscript, UserError } from "./engine/parse";
import { findCandidates, findCandidatesViaClaudeCode, MODEL, Output, useClaudeCode } from "./model";
import { SAMPLE_1, SAMPLE_2 } from "../shared/sample";

const root = fileURLToPath(new URL("..", import.meta.url));
if (existsSync(join(root, ".env"))) process.loadEnvFile(join(root, ".env"));

const dist = join(root, "dist");
const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml",
};

function json(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
}

async function readBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > 2_000_000) throw new UserError("Those transcripts are over 2 MB. Try a shorter excerpt.");
    chunks.push(c as Buffer);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString());
  } catch {
    throw new UserError("Malformed request.");
  }
}

async function analyze(req: IncomingMessage, res: ServerResponse) {
  // Requiring a JSON content type stops other websites from POSTing here (and spending the key).
  if (!req.headers["content-type"]?.startsWith("application/json")) return json(res, 415, { error: "Expected JSON." });
  try {
    const body = (await readBody(req)) as { earlier?: unknown; later?: unknown; apiKey?: unknown };
    if (typeof body?.earlier !== "string" || typeof body?.later !== "string")
      throw new UserError("Both transcripts are required.");
    const earlier = parseTranscript(body.earlier, "A");
    const later = parseTranscript(body.later, "B");
    // The key only ever comes from the dashboard, per request. The server stores none.
    const key = typeof body.apiKey === "string" ? body.apiKey.trim() : "";

    // The sample case never calls the API, so it works with no key, a bad key, or no credit.
    if (body.earlier.trim() === SAMPLE_1 && body.later.trim() === SAMPLE_2) {
      const saved = JSON.parse(readFileSync(join(root, "server/recorded/sample.json"), "utf8"));
      return json(res, 200, buildAnalysis(earlier, later, Output.parse(saved).candidates, { kind: "recorded", model: saved.model }));
    }
    if (useClaudeCode()) {
      const { candidates, model } = await findCandidatesViaClaudeCode(earlier, later);
      return json(res, 200, buildAnalysis(earlier, later, candidates, { kind: "live", model }));
    }
    if (key) {
      const { candidates, model } = await findCandidates(earlier, later, key);
      return json(res, 200, buildAnalysis(earlier, later, candidates, { kind: "live", model }));
    }
    throw new UserError("Analysing your own transcripts needs an Anthropic API key. Add one above, or run the sample case.");
  } catch (e) {
    if (e instanceof UserError) return json(res, 400, { error: e.message });
    console.error(e);
    return json(res, 500, { error: "Something went wrong during the analysis. Details are in the terminal." });
  }
}

const server = createServer((req, res) => {
  const path = new URL(req.url ?? "/", "http://localhost").pathname;
  if (req.method === "POST" && path === "/api/analyze") return void analyze(req, res);
  if (req.method === "GET" && path === "/api/status")
    return json(res, 200, { claudeCode: useClaudeCode(), model: MODEL });
  if (req.method !== "GET") return json(res, 405, { error: "Method not allowed." });

  let file = normalize(join(dist, path));
  if (!file.startsWith(dist) || path === "/" || !existsSync(file) || !extname(file)) file = join(dist, "index.html");
  res.writeHead(200, { "content-type": MIME[extname(file)] ?? "application/octet-stream" }).end(readFileSync(file));
});

let port = Number(process.env.PORT) || 3000;
server.on("error", (e: NodeJS.ErrnoException) => {
  if (e.code === "EADDRINUSE" && !process.env.PORT && port < 3020) return void server.listen(++port, "127.0.0.1");
  throw e;
});
server.on("listening", () => console.log(`\n  Deposition Contradiction Detector is running:  http://localhost:${port}\n`));
server.listen(port, "127.0.0.1");
