import { useEffect, useRef, useState } from "react";
import type { Analysis, Category, Citation, Finding, Transcript } from "../shared/types";
import { memo } from "./memo";

const LABEL: Record<Category, string> = {
  direct: "Direct",
  inferential: "Inferential",
  false_positive: "Not a contradiction",
};
const GROUPS: { key: Category; title: string; blurb: string }[] = [
  { key: "direct", title: "Direct", blurb: "One answer denies the other." },
  { key: "inferential", title: "Inferential", blurb: "Both sound fine alone. They can’t both be true." },
];

export function Results({ analysis }: { analysis: Analysis }) {
  const { findings } = analysis;
  const review = findings.filter((f) => f.category !== "false_positive");
  const aside = findings.filter((f) => f.category === "false_positive");
  const [selectedId, setSelectedId] = useState(review[0]?.id ?? null);
  const [showAside, setShowAside] = useState(false);
  const [view, setView] = useState<"finding" | "record">("finding");
  const selected = findings.find((f) => f.id === selectedId) ?? null;
  const pane = useRef<HTMLDivElement>(null);

  const visible = [...GROUPS.flatMap((g) => review.filter((f) => f.category === g.key)), ...(showAside ? aside : [])];
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key !== "ArrowDown" && e.key !== "ArrowUp") || view !== "finding" || !visible.length) return;
      e.preventDefault();
      const i = visible.findIndex((f) => f.id === selectedId);
      const next = visible[(i + (e.key === "ArrowDown" ? 1 : -1) + visible.length) % visible.length];
      setSelectedId(next.id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  useEffect(() => { pane.current?.scrollTo(0, 0); }, [selectedId]);

  function download() {
    const url = URL.createObjectURL(new Blob([memo(analysis)], { type: "text/markdown" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "impeachment-memo.md" });
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="results">
      <aside className="sidebar">
        <div className="summary">
          <div className="summary-n">{review.length}</div>
          <div>
            <strong>{review.length === 1 ? "contradiction" : "contradictions"} to review</strong>
            <span>{aside.length} harmless {aside.length === 1 ? "difference" : "differences"} set aside</span>
          </div>
        </div>

        {GROUPS.map((g) => {
          const items = review.filter((f) => f.category === g.key);
          if (!items.length) return null;
          return (
            <section key={g.key} className="group">
              <h3 className={g.key}>{g.title}<span>{items.length}</span></h3>
              <p>{g.blurb}</p>
              {items.map((f) => <Row key={f.id} f={f} active={f.id === selectedId} onClick={() => { setSelectedId(f.id); setView("finding"); }} />)}
            </section>
          );
        })}

        {aside.length > 0 && (
          <section className="group aside">
            <button className="aside-toggle" aria-expanded={showAside} onClick={() => setShowAside(!showAside)}>
              <span>Considered and set aside</span>
              <span>{aside.length} {showAside ? "▴" : "▾"}</span>
            </button>
            {showAside && aside.map((f) => <Row key={f.id} f={f} active={f.id === selectedId} onClick={() => { setSelectedId(f.id); setView("finding"); }} />)}
          </section>
        )}

        {analysis.rejected.length > 0 && (
          <details className="rejected">
            <summary>{analysis.rejected.length} discarded: quote not in the record</summary>
            {analysis.rejected.map((r, i) => <p key={i}><strong>{r.topic}.</strong> {r.reason}</p>)}
          </details>
        )}

        <div className="sidebar-foot">
          {review.length > 0 && <button className="btn" onClick={download}>Download memo</button>}
          <small>
            {analysis.source.kind === "recorded"
              ? `Sample case. Saved response from ${analysis.source.model}; verification, classification and scoring ran just now.`
              : `Analysed live with ${analysis.source.model}.`}
          </small>
        </div>
      </aside>

      <div className="pane" ref={pane}>
        <nav className="tabs">
          <button className={view === "finding" ? "on" : ""} onClick={() => setView("finding")}>Finding</button>
          <button className={view === "record" ? "on" : ""} onClick={() => setView("record")}>Full transcripts</button>
        </nav>
        {view === "record" ? (
          <Record analysis={analysis} selected={selected} />
        ) : selected ? (
          <Detail key={selected.id} f={selected} analysis={analysis} />
        ) : (
          <div className="empty">
            <h2>No contradictions found</h2>
            <p>Nothing in these two depositions rose to a direct or inferential contradiction.{aside.length > 0 && " You can still read what was considered, on the left."}</p>
          </div>
        )}
      </div>
    </div>
  );
}

function Row({ f, active, onClick }: { f: Finding; active: boolean; onClick: () => void }) {
  return (
    <button className={`row ${f.category} ${active ? "active" : ""}`} onClick={onClick}>
      <span className="row-topic">{f.topic}</span>
      {f.confidence !== null && <span className="row-score">{f.confidence}</span>}
    </button>
  );
}

function Detail({ f, analysis }: { f: Finding; analysis: Analysis }) {
  const [copied, setCopied] = useState(false);
  const harmless = f.category === "false_positive";
  return (
    <article className="detail">
      <span className={`chip ${f.category}`}>{LABEL[f.category]}</span>
      <h2>{f.topic}</h2>
      <p className="explanation">{f.explanation}</p>

      <div className="quotes">
        <QuoteCard t={analysis.earlier} c={f.earlier} when="Earlier" category={f.category} />
        <QuoteCard t={analysis.later} c={f.later} when="Later" category={f.category} />
      </div>

      {harmless ? (
        <div className="block">
          <h4>Why this was set aside</h4>
          <p>{f.rule}</p>
          {f.bridge && <p className="secondary">Assumption it would need: {f.bridge}</p>}
        </div>
      ) : (
        <>
          {f.category === "inferential" && f.bridge && (
            <div className="block bridge">
              <h4>The step that connects them</h4>
              <p>{f.bridge}</p>
            </div>
          )}
          <div className="grid2">
            <div className="block">
              <h4>They’ll argue</h4>
              <p>{f.innocentReading}</p>
            </div>
            {f.followUp && (
              <div className="block">
                <h4>
                  Ask on cross
                  <button className="link" onClick={() => navigator.clipboard.writeText(f.followUp).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); })}>
                    {copied ? "Copied" : "Copy"}
                  </button>
                </h4>
                <p>{f.followUp}</p>
              </div>
            )}
          </div>
          <div className="score">
            <div className="score-head">
              <div>
                <h4>Confidence</h4>
                <p>How strong this contradiction is on the text alone. Calculated by fixed rules, not by the AI.</p>
              </div>
              <div className="score-n">{f.confidence}<small>/100</small></div>
            </div>
            <div className="meter"><i className={f.category} style={{ width: `${f.confidence}%` }} /></div>
            <ul>
              {f.breakdown.map((l, i) => (
                <li key={i}>
                  <span className={`pts ${l.points < 0 ? "neg" : ""}`}>{i === 0 ? l.points : l.points > 0 ? `+${l.points}` : `−${-l.points}`}</span>
                  <span><strong>{l.label}</strong>{l.detail}</span>
                </li>
              ))}
            </ul>
            <p className="rule"><strong>Why {LABEL[f.category].toLowerCase()}:</strong> {f.rule}</p>
          </div>
        </>
      )}
    </article>
  );
}

function QuoteCard({ t, c, when, category }: { t: Transcript; c: Citation; when: string; category: Category }) {
  const answer = t.turns.find((x) => x.id === c.turnId)!.answer;
  return (
    <figure className="quote">
      <figcaption><span>{when}</span>{t.title}<em>Answer {c.turnId.slice(1)}</em></figcaption>
      <p className="q"><b>Q</b>{c.question}</p>
      <p className="a"><b>A</b><span>{answer.slice(0, c.start)}<mark className={category}>{answer.slice(c.start, c.end)}</mark>{answer.slice(c.end)}</span></p>
    </figure>
  );
}

function Record({ analysis, selected }: { analysis: Analysis; selected: Finding | null }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelectorAll(".turn.hit").forEach((el) => el.scrollIntoView({ block: "nearest" }));
  }, [selected]);
  const column = (t: Transcript, c?: Citation) => (
    <div className="transcript">
      <h3>{t.title}</h3>
      {t.turns.map((turn) => {
        const hit = c?.turnId === turn.id;
        return (
          <div key={turn.id} className={`turn ${hit ? "hit" : ""}`}>
            <p className="q"><b>Q</b>{turn.question}</p>
            <p className="a"><b>A</b>{hit
              ? <span>{turn.answer.slice(0, c.start)}<mark className={selected!.category}>{turn.answer.slice(c.start, c.end)}</mark>{turn.answer.slice(c.end)}</span>
              : <span>{turn.answer}</span>}</p>
          </div>
        );
      })}
    </div>
  );
  return (
    <div className="record" ref={ref}>
      {column(analysis.earlier, selected?.earlier)}
      {column(analysis.later, selected?.later)}
    </div>
  );
}
