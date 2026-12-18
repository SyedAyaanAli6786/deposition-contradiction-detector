import { useEffect, useRef, useState } from "react";
import type { Analysis } from "../shared/types";
import { SAMPLE_1, SAMPLE_2 } from "../shared/sample";
import { Results } from "./Results";

type Status = { hasKey: boolean; claudeCode: boolean; model: string };

export function App() {
  const [status, setStatus] = useState<Status | null>(null);
  const [earlier, setEarlier] = useState("");
  const [later, setLater] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [result, setResult] = useState<Analysis | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const request = useRef<AbortController | null>(null);

  useEffect(() => {
    fetch("/api/status").then((r) => r.json()).then(setStatus).catch(() => {});
  }, []);

  async function run(a: string, b: string) {
    const ctl = new AbortController();
    request.current = ctl;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ earlier: a, later: b, apiKey: apiKey || undefined }),
        signal: ctl.signal,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setResult(data);
    } catch (e) {
      if ((e as Error).name !== "AbortError")
        setError(e instanceof TypeError ? "Can't reach the app's server. Is it still running in your terminal?" : (e as Error).message);
    } finally {
      if (request.current === ctl) setLoading(false);
    }
  }

  function cancel() {
    request.current?.abort();
    request.current = null;
    setLoading(false);
  }

  const canLive = status?.hasKey || status?.claudeCode || apiKey.trim().length > 0;

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="mark">§</span>
          <span>Deposition Contradiction Detector</span>
        </div>
        {result && (
          <button className="btn ghost" onClick={() => setResult(null)}>New comparison</button>
        )}
      </header>

      {loading ? (
        <Loading onCancel={cancel} />
      ) : result ? (
        <Results analysis={result} />
      ) : (
        <main className="intake">
          <h1>Find where the story changed.</h1>
          <p className="lede">
            Add two depositions from the same witness. You’ll get the statements worth raising on cross,
            each tied to the exact testimony, with harmless differences set aside.
          </p>

          {error && <div className="error" role="alert">{error}</div>}

          <div className="inputs">
            <TranscriptInput label="Earlier deposition" value={earlier} onChange={setEarlier} />
            <TranscriptInput label="Later deposition" value={later} onChange={setLater} />
          </div>

          {status && !status.claudeCode && (
            <label className="key">
              <span>Anthropic API key <em>({status.hasKey ? "the server already has one; paste a different key here to use that instead" : "needed for your own transcripts, not for the sample"})</em></span>
              <input type="password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder="sk-ant-…" autoComplete="off" />
              <small>Sent only to Anthropic, through the server on your machine. Not saved.</small>
            </label>
          )}

          <div className="actions">
            <button className="btn primary" disabled={!earlier.trim() || !later.trim() || !canLive} onClick={() => run(earlier, later)}>
              Compare depositions
            </button>
            <button className="btn" onClick={() => run(SAMPLE_1, SAMPLE_2)}>
              Open the sample case <span className="muted">· Marcus Webb</span>
            </button>
          </div>
        </main>
      )}
    </div>
  );
}

function TranscriptInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [over, setOver] = useState(false);
  const load = (file?: File) => file?.text().then(onChange);
  return (
    <div
      className={`input ${over ? "over" : ""}`}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); load(e.dataTransfer.files[0]); }}
    >
      <div className="input-head">
        <span>{label}</span>
        <label className="link">
          Upload .txt
          <input type="file" accept=".txt,text/plain" hidden onChange={(e) => { load(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
      </div>
      <textarea
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={"Paste the transcript, or drop a .txt file here.\n\nQ: Where were you that evening?\nA: I was at home."}
      />
    </div>
  );
}

function Loading({ onCancel }: { onCancel: () => void }) {
  const [s, setS] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setS((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <main className="loading" role="status">
      <div className="spinner" />
      <h2>Reading both depositions</h2>
      <p>Comparing the testimony and checking every quote against the record. This usually takes under a minute.</p>
      <div className="elapsed">{s}s</div>
      <button className="btn ghost" onClick={onCancel}>Cancel</button>
    </main>
  );
}
