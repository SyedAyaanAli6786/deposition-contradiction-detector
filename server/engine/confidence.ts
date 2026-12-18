import type { Category, Citation, ScoreLine } from "../../shared/types";
import type { Candidate } from "../model";
import { absolutesIn, clockGap, hedgesIn, sharedQuestionTerms } from "./signals";

/**
 * Every number in the product comes from this table. The model never sees it
 * and is never asked for a score.
 */
export const WEIGHTS = {
  baseDirect: 80, //      conflict is on the face of the record
  baseInferential: 60, // conflict depends on a reasoning step opposing counsel can attack
  sameQuestion: 8, //     witness was asked about the same thing both times
  absolute: 6, //         per side: "never", "all evening" leave no room to retreat
  hedge: -8, //           per side: "I think", "maybe" give the witness an exit
  strained: -15, //       both could be true under a strained reading
  largeTimeGap: 10, //    stated times are an hour or more apart
  floor: 5,
  ceiling: 95, //         text alone never justifies certainty
};

export function score(
  category: Category,
  c: Candidate,
  earlier: Citation,
  later: Citation,
): { confidence: number | null; breakdown: ScoreLine[] } {
  if (category === "false_positive") return { confidence: null, breakdown: [] };

  const lines: ScoreLine[] = [
    category === "direct"
      ? { label: "Direct contradiction", points: WEIGHTS.baseDirect, detail: "Starting score. The conflict is on the face of the record." }
      : { label: "Inferential contradiction", points: WEIGHTS.baseInferential, detail: "Starting score. The conflict depends on a reasoning step." },
  ];

  const shared = sharedQuestionTerms(earlier.question, later.question);
  if (shared.length)
    lines.push({ label: "Same line of questioning", points: WEIGHTS.sameQuestion, detail: `Both questions mention: ${shared.map((w) => asWritten(w, later.question)).join(", ")}.` });

  for (const [side, cite] of [["Earlier", earlier], ["Later", later]] as const) {
    const abs = absolutesIn(cite.context);
    if (abs.length)
      lines.push({ label: `${side} answer is categorical`, points: WEIGHTS.absolute, detail: `Contains ${list(abs)}.` });
    const hedges = hedgesIn(cite.context);
    if (hedges.length)
      lines.push({ label: `${side} answer is hedged`, points: WEIGHTS.hedge, detail: `Contains ${list(hedges)}.` });
  }

  const gap = clockGap(earlier.context, later.context);
  if (gap !== null && gap >= 60)
    lines.push({ label: "Times far apart", points: WEIGHTS.largeTimeGap, detail: `The closest stated times differ by ${gap} minutes.` });

  if (c.both_can_be_true === "only_if_strained")
    lines.push({ label: "An innocent reading exists", points: WEIGHTS.strained, detail: "Both could be true under a strained reading. Expect the witness to argue it." });

  const total = lines.reduce((n, l) => n + l.points, 0);
  const confidence = Math.min(WEIGHTS.ceiling, Math.max(WEIGHTS.floor, total));
  if (confidence !== total)
    lines.push({ label: confidence < total ? "Ceiling" : "Floor", points: confidence - total, detail: `Scores are kept between ${WEIGHTS.floor} and ${WEIGHTS.ceiling}.` });

  return { confidence, breakdown: lines };
}

const list = (xs: string[]) => xs.map((x) => `“${x}”`).join(", ");

const asWritten = (word: string, source: string) =>
  source.match(/[A-Za-z0-9]+/g)?.find((w) => w.toLowerCase() === word) ?? word;
