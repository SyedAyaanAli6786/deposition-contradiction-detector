import type { Transcript } from "../../shared/types";

/**
 * Splits a Q:/A: transcript into numbered exchanges. Deterministic on purpose:
 * turn ids are what the model cites and what we verify its quotes against.
 */
export function parseTranscript(raw: string, prefix: "A" | "B"): Transcript {
  const text = raw.replace(/\r\n?/g, "\n").trim();
  const marker = /^[ \t]*(Q|A)[.:][ \t]*/gm;
  const marks = [...text.matchAll(marker)];

  const title =
    text.slice(0, marks[0]?.index ?? 0).trim().split("\n")[0] ||
    (prefix === "A" ? "Earlier deposition" : "Later deposition");

  const turns: Transcript["turns"] = [];
  let question: string[] = [];
  marks.forEach((m, i) => {
    const body = text
      .slice(m.index! + m[0].length, marks[i + 1]?.index ?? text.length)
      .replace(/\s+/g, " ")
      .trim();
    if (m[1] === "Q") {
      question.push(body);
    } else if (body) {
      turns.push({ id: `${prefix}${turns.length + 1}`, question: question.join(" "), answer: body });
      question = [];
    }
  });

  if (turns.length === 0) {
    throw new UserError(
      `No answers found in the ${prefix === "A" ? "earlier" : "later"} transcript. ` +
        `Each question should start with "Q:" and each answer with "A:".`,
    );
  }
  return { title, turns };
}

export class UserError extends Error {}
