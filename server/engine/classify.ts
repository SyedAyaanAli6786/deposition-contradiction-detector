import type { Category, Citation } from "../../shared/types";
import type { Candidate } from "../model";
import { clockGap } from "./signals";

/** Two times this close are the same memory described twice. */
export const TIME_TOLERANCE_MIN = 30;

/**
 * Decides the category. The model answers narrow factual questions; the policy
 * for turning those answers into a label lives here. First matching rule wins,
 * and the ways *out* of the lawyer's list are checked before the ways in.
 */
export function classify(c: Candidate, earlier: Citation, later: Citation): { category: Category; rule: string } {
  if (!c.same_subject)
    return { category: "false_positive", rule: "The two answers are about different things (place, person, event or scope)." };

  if (c.both_can_be_true === "yes" || c.relation === "no_conflict")
    return { category: "false_positive", rule: "Both statements can be true at the same time." };

  if (c.relation === "needs_inference" && c.premise === "needs_outside_fact")
    return { category: "false_positive", rule: "These only conflict if you assume a fact that neither deposition establishes." };

  const gap = clockGap(earlier.quote, later.quote);
  if (c.difference_is_only_time && gap !== null && gap <= TIME_TOLERANCE_MIN)
    return { category: "false_positive", rule: `The only difference is a clock time, and the times are ${gap} min apart (tolerance: ${TIME_TOLERANCE_MIN} min).` };

  if (c.relation === "explicit_denial")
    return { category: "direct", rule: "One answer affirms what the other denies. No extra assumption is needed." };

  return { category: "inferential", rule: "Each answer is plausible alone. They conflict only once you add a reasoning step." };
}
