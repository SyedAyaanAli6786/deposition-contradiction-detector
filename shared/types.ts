export type Turn = { id: string; question: string; answer: string };
export type Transcript = { title: string; turns: Turn[] };

export type Category = "direct" | "inferential" | "false_positive";

/** A quote that has been located, verbatim, inside a witness answer. */
export type Citation = {
  turnId: string;
  question: string;
  quote: string;
  /** The full sentence(s) the quote sits in. Scoring reads this, not the quote. */
  context: string;
  start: number; // character offsets into the turn's answer
  end: number;
};

export type ScoreLine = { label: string; points: number; detail: string };

export type Finding = {
  id: string;
  topic: string;
  category: Category;
  /** Which rule in classify.ts produced the category, in plain English. */
  rule: string;
  /** null for false positives: there is no contradiction to be confident in. */
  confidence: number | null;
  breakdown: ScoreLine[];
  earlier: Citation;
  later: Citation;
  explanation: string;
  bridge: string;
  innocentReading: string;
  followUp: string;
};

export type Analysis = {
  earlier: Transcript;
  later: Transcript;
  findings: Finding[];
  /** Candidates thrown out because a quote could not be found in the record. */
  rejected: { topic: string; reason: string }[];
  source: { kind: "live" | "recorded"; model: string };
};
