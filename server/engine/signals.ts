// Text signals computed from the record itself. No model involvement.

const HEDGES = [
  "i think", "i don't think", "i believe", "i guess", "maybe", "might", "probably",
  "possibly", "perhaps", "or something", "i don't remember", "i don't recall",
  "i'm not sure", "not sure", "as far as i know", "if i remember",
];

const ABSOLUTES = [
  "never", "all evening", "all night", "all day", "the whole time", "at no point",
  "definitely", "absolutely", "certainly", "i'm sure", "i'm certain", "not once",
  "don't even", "nobody", "no one", "always",
];

const find = (text: string, phrases: string[]) => {
  const t = ` ${text.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[^a-z']+/g, " ")} `;
  return phrases.filter((p) => t.includes(` ${p} `));
};

export const hedgesIn = (text: string) => find(text, HEDGES);
export const absolutesIn = (text: string) => find(text, ABSOLUTES);

const STOP = new Set(
  ("a an the and or of on in at to for from with about that this it is was were be been " +
    "did do does you your he she they him her them his their i me my we have had has " +
    "what where when who how why time ever any again before last can could would me through walk")
    .split(" "),
);

const contentWords = (s: string) =>
  new Set((s.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter((w) => w.length > 2 && !STOP.has(w)));

/** Content words the two examining questions have in common. */
export function sharedQuestionTerms(a: string, b: string): string[] {
  const wb = contentWords(b);
  const shared = [...contentWords(a)].filter((w) => wb.has(w));
  if (shared.length === 0 && norm(a) === norm(b)) return [norm(a)];
  return shared;
}
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/**
 * Clock times mentioned in testimony, as minutes after noon-ish (an evening axis
 * where 7pm = 1140 and 1am = 1500), so "10:30" and "midnight" are comparable.
 * Bare hours only count after a time word ("around 10"), so "2 beers" is ignored.
 */
export function clockTimes(text: string): number[] {
  const out: number[] = [];
  const t = text.toLowerCase();
  if (/\bmidnight\b/.test(t)) out.push(24 * 60);
  if (/\bnoon\b/.test(t)) out.push(12 * 60);
  const re =
    /(?:\b(around|about|at|by|until|till|maybe|before|after)\s+)?\b(\d{1,2})(?::([0-5]\d))?\s*(a\.?m\b\.?|p\.?m\b\.?|o'clock)?/g;
  for (const m of t.matchAll(re)) {
    const [, lead, hh, mm, suffix] = m;
    if (!mm && !suffix && !lead) continue;
    if (!mm && !suffix && /^\s*(minutes?|hours?|days?|weeks?|months?|years?|times|people|of)\b/.test(t.slice(m.index! + m[0].length))) continue;
    let h = Number(hh);
    if (h > 23) continue;
    if (suffix?.startsWith("a")) h = h === 12 ? 24 : h < 6 ? h + 24 : h;
    else if (suffix?.startsWith("p")) h = h === 12 ? 12 : h + 12;
    else if (h === 12) h = 24;
    else if (h < 6) h += 24;
    else if (h < 12) h += 12; // unmarked 6-11: assume evening; only gaps are used
    out.push(h * 60 + Number(mm ?? 0));
  }
  return out;
}

/** Smallest distance in minutes between any time in `a` and any time in `b`. */
export function clockGap(a: string, b: string): number | null {
  const ta = clockTimes(a), tb = clockTimes(b);
  if (!ta.length || !tb.length) return null;
  let best = Infinity;
  for (const x of ta)
    for (const y of tb) {
      const d = Math.abs(x - y) % 720; // am/pm is often unstated
      best = Math.min(best, d, 720 - d);
    }
  return best;
}
