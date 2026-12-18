import type { Analysis } from "../shared/types";

/** Markdown memo of the findings worth raising. False positives are left out. */
export function memo(a: Analysis): string {
  const out = [`# Potential impeachment points`, ``, `Comparing: ${a.earlier.title}`, `Against: ${a.later.title}`, ``];
  a.findings
    .filter((f) => f.category !== "false_positive")
    .forEach((f, i) => {
      out.push(
        `## ${i + 1}. ${f.topic}`,
        ``,
        `**${f.category === "direct" ? "Direct" : "Inferential"} contradiction. Confidence ${f.confidence}/100.**`,
        ``,
        f.explanation,
        ``,
        `- Earlier (answer ${f.earlier.turnId.slice(1)}): “${f.earlier.quote}”`,
        `- Later (answer ${f.later.turnId.slice(1)}): “${f.later.quote}”`,
        ...(f.category === "inferential" && f.bridge ? [`- Connecting step: ${f.bridge}`] : []),
        `- Likely response: ${f.innocentReading}`,
        ...(f.followUp ? [`- Ask on cross: ${f.followUp}`] : []),
        ``,
      );
    });
  out.push(`---`, `Machine-assisted draft. Verify every quote against the certified transcript before use.`);
  return out.join("\n");
}
