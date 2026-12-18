import type { Citation, Transcript } from "../../shared/types";

// Same-length substitutions, so offsets in the folded string are valid in the original.
const fold = (s: string) =>
  s.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"');

/**
 * Locates a model-supplied quote inside the cited *answer*. Returns null if it
 * isn't there word for word. A lawyer may read this quote aloud in court, so
 * there is deliberately no fuzzy matching.
 */
export function locate(t: Transcript, turnId: string, rawQuote: string): Citation | null {
  const turn = t.turns.find((x) => x.id === turnId);
  const needle = rawQuote.replace(/\s+/g, " ").trim().replace(/^["“]|["”]$/g, "");
  if (!turn || needle.length < 2) return null;

  const at = fold(turn.answer).indexOf(fold(needle));
  if (at < 0) return null;
  const end = at + needle.length;

  return {
    turnId,
    question: turn.question,
    quote: turn.answer.slice(at, end),
    context: sentencesAround(turn.answer, at, end),
    start: at,
    end,
  };
}

/**
 * Widens a span to whole sentences. Without this the model could quote
 * "went out briefly" and silently drop the "I think" in front of it,
 * which would inflate the confidence score.
 */
function sentencesAround(text: string, start: number, end: number): string {
  let from = 0;
  let to = text.length;
  for (const m of text.matchAll(/[.?!]+(?=\s|$)/g)) {
    const boundary = m.index! + m[0].length;
    if (boundary <= start) from = boundary;
    else if (boundary >= end) {
      to = boundary;
      break;
    }
  }
  return text.slice(from, to).trim();
}
