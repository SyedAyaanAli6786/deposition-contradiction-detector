import type { Analysis, Finding, Transcript } from "../../shared/types";
import type { Candidate } from "../model";
import { classify } from "./classify";
import { score } from "./confidence";
import { locate } from "./verify";

/** Pure: (transcripts, model candidates) -> findings. No network. */
export function buildAnalysis(
  earlier: Transcript,
  later: Transcript,
  candidates: Candidate[],
  source: Analysis["source"],
): Analysis {
  const findings: Finding[] = [];
  const rejected: Analysis["rejected"] = [];
  const seen = new Set<string>();

  for (const c of candidates) {
    const a = locate(earlier, c.earlier.turn_id, c.earlier.quote);
    const b = locate(later, c.later.turn_id, c.later.quote);
    if (!a || !b) {
      const which = [!a && "earlier", !b && "later"].filter(Boolean).join(" and ");
      rejected.push({ topic: c.topic, reason: `The ${which} quote does not appear word for word in the cited answer.` });
      continue;
    }
    const key = [a.turnId, a.start, a.end, b.turnId, b.start, b.end].join(":");
    if (seen.has(key)) continue;
    seen.add(key);

    const { category, rule } = classify(c, a, b);
    findings.push({
      id: `f${findings.length + 1}`,
      topic: c.topic,
      category,
      rule,
      ...score(category, c, a, b),
      earlier: a,
      later: b,
      explanation: c.explanation,
      bridge: c.bridge,
      innocentReading: c.innocent_reading,
      followUp: c.follow_up,
    });
  }

  findings.sort((x, y) => (y.confidence ?? -1) - (x.confidence ?? -1));
  return { earlier, later, findings, rejected, source };
}
