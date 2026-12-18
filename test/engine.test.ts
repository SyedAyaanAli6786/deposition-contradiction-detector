import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildAnalysis } from "../server/engine";
import { classify } from "../server/engine/classify";
import { score } from "../server/engine/confidence";
import { parseTranscript } from "../server/engine/parse";
import { clockGap } from "../server/engine/signals";
import { locate } from "../server/engine/verify";
import { Output, type Candidate } from "../server/model";
import { SAMPLE_1, SAMPLE_2 } from "../shared/sample";
import recorded from "../server/recorded/sample.json";

const A = parseTranscript(SAMPLE_1, "A");
const B = parseTranscript(SAMPLE_2, "B");
const home = locate(A, "A1", "I was at home all evening.")!;
const out = locate(B, "B1", "went out briefly to get some groceries")!;

const candidate = (over: Partial<Candidate> = {}): Candidate => ({
  topic: "t",
  earlier: { turn_id: "A1", quote: home.quote },
  later: { turn_id: "B1", quote: out.quote },
  same_subject: true, relation: "explicit_denial", both_can_be_true: "no",
  premise: "none", difference_is_only_time: false,
  bridge: "", innocent_reading: "", explanation: "", follow_up: "", ...over,
});
const category = (over: Partial<Candidate>, a = home, b = out) => classify(candidate(over), a, b).category;
const at = (quote: string) => ({ ...home, quote, context: quote });

describe("parsing", () => {
  it("splits Q/A pairs into numbered turns", () => {
    assert.equal(A.turns.length, 6);
    assert.equal(A.turns[2].id, "A3");
    assert.equal(A.title, "Deposition of Marcus Webb — March 14, 2023");
  });
  it("explains itself when there are no answers", () => {
    assert.throws(() => parseTranscript("just some text", "A"), /No answers found/);
  });
});

describe("quote verification", () => {
  it("accepts a verbatim quote, ignoring case and curly apostrophes", () => {
    assert.ok(locate(A, "A4", "i don’t even know where that is"));
  });
  it("rejects a paraphrase", () => {
    assert.equal(locate(A, "A1", "I stayed at home the entire evening"), null);
  });
  it("rejects a real quote attributed to the wrong turn", () => {
    assert.equal(locate(A, "A2", "I was at home all evening."), null);
  });
  it("rejects words that only appear in the lawyer's question", () => {
    assert.equal(locate(B, "B2", "you ordered pizza"), null);
  });
  it("widens a cropped quote to its sentence, so a dropped hedge still counts", () => {
    assert.match(out.context, /^I think I went out briefly/);
  });
});

describe("classification", () => {
  it("explicit denial -> direct", () => assert.equal(category({}), "direct"));
  it("common-sense inference -> inferential", () =>
    assert.equal(category({ relation: "needs_inference", premise: "common_sense" }), "inferential"));
  it("inference from a fact not in the record -> false positive", () =>
    assert.equal(category({ relation: "needs_inference", premise: "needs_outside_fact" }), "false_positive"));
  it("different subjects -> false positive, whatever else the model says", () =>
    assert.equal(category({ same_subject: false }), "false_positive"));
  it("can both be true -> false positive", () =>
    assert.equal(category({ both_can_be_true: "yes" }), "false_positive"));
  it('"around 8" vs "8:05" -> false positive even if the model calls it a denial', () =>
    assert.equal(category({ difference_is_only_time: true }, at("around 8"), at("8:05")), "false_positive"));
  it('"around 10:30" vs "midnight" stays inferential', () =>
    assert.equal(category({ relation: "needs_inference", premise: "common_sense", difference_is_only_time: true }, at("Around 10, maybe 10:30."), at("Midnight maybe.")), "inferential"));
});

describe("clock times", () => {
  for (const [a, b, gap] of [
    ["around 8", "8:05", 5],
    ["7pm", "around 7:30", 30],
    ["around 10, maybe 10:30", "midnight", 90],
    ["11:50 pm", "12:10 am", 20],
    ["I had 2 beers", "8:05", null],
    ["for about 3 hours", "8:05", null],
  ] as const)
    it(`${a} / ${b} -> ${gap}`, () => assert.equal(clockGap(a, b), gap));
});

describe("confidence", () => {
  const plain = { ...home, question: "alpha", quote: "x", context: "x" };
  const other = { ...out, question: "bravo", quote: "y", context: "y" };
  it("starts direct at 80 and inferential at 60", () => {
    assert.equal(score("direct", candidate(), plain, other).confidence, 80);
    assert.equal(score("inferential", candidate(), plain, other).confidence, 60);
  });
  it("adds for categorical language and subtracts for hedging", () => {
    assert.equal(score("direct", candidate(), { ...plain, context: "Never." }, other).confidence, 86);
    assert.equal(score("direct", candidate(), plain, { ...other, context: "I think so." }).confidence, 72);
  });
  it("subtracts when only a strained reading reconciles them", () => {
    assert.equal(score("direct", candidate({ both_can_be_true: "only_if_strained" }), plain, other).confidence, 65);
  });
  it("gives false positives no score", () => {
    assert.equal(score("false_positive", candidate(), plain, other).confidence, null);
  });
  it("always shows lines that sum to the displayed number", () => {
    const hot = { ...home, context: "I never left, all evening." };
    const r = score("direct", candidate(), hot, { ...hot, context: "Never, at 7pm." });
    assert.equal(r.breakdown.reduce((n, l) => n + l.points, 0), r.confidence);
  });
  it("cannot be influenced by a score the model volunteers", () => {
    const parsed = Output.parse({ candidates: [{ ...candidate(), confidence: 99, severity: "HIGH" }] });
    assert.ok(!("confidence" in parsed.candidates[0]) && !("severity" in parsed.candidates[0]));
  });
});

describe("the sample case, end to end on the recorded response", () => {
  const r = buildAnalysis(A, B, Output.parse(recorded).candidates, { kind: "recorded", model: recorded.model });
  const pair = (c: string) => r.findings.filter((f) => f.category === c).map((f) => `${f.earlier.turnId}/${f.later.turnId}`).sort();
  it("leaving home and knowing of Cho are direct", () => assert.deepEqual(pair("direct"), ["A1/B1", "A6/B6"]));
  it("bedtime and knowing the location are inferential", () => assert.deepEqual(pair("inferential"), ["A3/B4", "A4/B5"]));
  it("pizza, the neighbour, and meeting Cho are set aside", () => {
    const fp = pair("false_positive");
    for (const p of ["A1/B2", "A2/B3", "A6/B6"]) assert.ok(fp.includes(p), p);
  });
  it("rejects nothing", () => assert.deepEqual(r.rejected, []));
});
