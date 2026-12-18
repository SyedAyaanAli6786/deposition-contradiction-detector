// Re-records the sample case's model response.
//   ANTHROPIC_API_KEY=... npx tsx scripts/record.ts          (Anthropic API)
//   npx tsx scripts/record.ts --claude-cli                   (local Claude Code CLI)
import { readFileSync, writeFileSync } from "node:fs";
import { SAMPLE_1, SAMPLE_2 } from "../shared/sample";
import { buildAnalysis } from "../server/engine";
import { parseTranscript } from "../server/engine/parse";
import { findCandidates, findCandidatesViaClaudeCode } from "../server/model";

// Optional: pass two .txt paths to run a different pair of transcripts.
const txt = process.argv.filter((x) => x.endsWith(".txt"));
const a = parseTranscript(txt[0] ? readFileSync(txt[0], "utf8") : SAMPLE_1, "A");
const b = parseTranscript(txt[1] ? readFileSync(txt[1], "utf8") : SAMPLE_2, "B");

const key = process.env.ANTHROPIC_API_KEY;
const result = process.argv.includes("--claude-cli")
  ? await findCandidatesViaClaudeCode(a, b)
  : key
    ? await findCandidates(a, b, key)
    : (() => { throw new Error("Set ANTHROPIC_API_KEY or pass --claude-cli"); })();

const dest = process.argv.find((x) => x.endsWith(".json")) ?? "server/recorded/sample.json";
writeFileSync(dest, JSON.stringify(result, null, 2) + "\n");
for (const f of buildAnalysis(a, b, result.candidates, { kind: "live", model: result.model }).findings)
  console.log(f.category.padEnd(15), String(f.confidence ?? "—").padStart(2), f.topic, `[${f.earlier.turnId} / ${f.later.turnId}]`);
