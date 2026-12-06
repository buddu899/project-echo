import { useEffect, useMemo, useRef, useState } from "react";

const api = async (url, options = {}) => {
  const response = await fetch(url, options);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.detail || body.error || `Request failed (${response.status})`);
  return body;
};
const postJson = (url, data) => api(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });

/* ───────────── confidence badge ───────────── */
const CONF_LABEL = { high: "High confidence", medium: "Medium confidence", low: "Low confidence", none: "No supporting evidence", reference: "General reference" };
export function ConfidenceBadge({ data }) {
  const [open, setOpen] = useState(false);
  if (!data) return null;
  const showScore = data.level !== "none" && data.level !== "reference";
  return <div className={`conf conf-${data.level}`}>
    <button className="conf-pill" onClick={() => setOpen(!open)} aria-expanded={open}>
      <span className="conf-dot" />{CONF_LABEL[data.level] || data.level}{showScore ? ` · ${Math.round(data.score * 100)}%` : ""}<span className="conf-caret">{open ? "▴" : "▾"}</span>
    </button>
    {open && <div className="conf-detail">
      {data.reasons?.length > 0 && <><strong>Why this rating</strong><ul>{data.reasons.map((item, i) => <li key={i}>{item}</li>)}</ul></>}
      {data.missing?.length > 0 && <><strong>Evidence missing</strong><ul className="conf-missing">{data.missing.map((item, i) => <li key={i}>{item}</li>)}</ul></>}
    </div>}
  </div>;
}

/* ───────────── clickable citation → highlighted source passage ───────────── */
const tokens = (text) => new Set((String(text).toLowerCase().match(/[a-z0-9]+/g) || []).filter((word) => word.length > 3));
function bestSentence(text, claim) {
  const parts = text.match(/[^.!?]+[.!?]*\s*/g) || [text];
  const target = tokens(claim);
  let best = -1; let top = 0;
  parts.forEach((part, index) => { const hits = [...tokens(part)].filter((word) => target.has(word)).length; if (hits > top) { top = hits; best = index; } });
  return { parts, best };
}
export function SourceViewer({ viewer, onClose }) {
  const [doc, setDoc] = useState(null);
  const [error, setError] = useState("");
  const cited = useRef(null);
  useEffect(() => { setDoc(null); setError(""); api(`/api/sources/${viewer.documentId}`).then(setDoc).catch((e) => setError(e.message)); }, [viewer.documentId]);
  useEffect(() => { if (doc) setTimeout(() => cited.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 80); }, [doc]);
  return <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
    <div className="modal source-viewer">
      <button className="modal-close" onClick={onClose}>×</button>
      <div className="modal-overline">SOURCE{doc ? ` · ${doc.source_type.toUpperCase()}` : ""}</div>
      <h2>{doc ? doc.title : error || "Loading…"}</h2>
      {doc && <div className="sv-meta">{doc.project} · {doc.occurred_at}{doc.visibility === "private" ? " · 🔒 private" : ""}</div>}
      {viewer.claim && <div className="sv-claim"><span>CLAIM YOU CLICKED{viewer.ref ? ` · ${viewer.ref}` : ""}</span>“{viewer.claim}”</div>}
      {doc && <div className="sv-body">{doc.chunks.map((chunk) => {
        const isCited = chunk.id === viewer.chunkId;
        if (!isCited) return <p key={chunk.id} className="sv-chunk">{chunk.content}</p>;
        const { parts, best } = bestSentence(chunk.content, viewer.claim || "");
        return <p key={chunk.id} ref={cited} className="sv-chunk sv-cited">{chunk.page_number ? <em className="sv-page">p.{chunk.page_number} </em> : null}{parts.map((part, i) => i === best ? <mark key={i}>{part}</mark> : <span key={i}>{part}</span>)}</p>;
      })}</div>}
      {doc && viewer.chunkId && <div className="sv-foot">The highlighted passage is the exact text Echo retrieved; the brightest sentence best matches the claim.</div>}
    </div>
  </div>;
}

/* ───────────── knowledge graph (force layout, animates on questions) ───────────── */
const NODE_COLORS = { project: "#c9f27c", decision: "#c8b9ff", incident: "#efb393", record: "#8fb8d9", person: "#f2d27c" };
function computeLayout(nodes, edges, w, h) {
  const n = nodes.length;
  if (!n) return [];
  const pos = nodes.map((node, i) => ({ id: node.id, x: w / 2 + Math.cos(i * 2.399) * w * 0.3, y: h / 2 + Math.sin(i * 2.399) * h * 0.3 }));
  const index = new Map(pos.map((p, i) => [p.id, i]));
  const links = edges.map((e) => [index.get(e.source), index.get(e.target)]).filter(([a, b]) => a !== undefined && b !== undefined);
  const k = Math.sqrt((w * h) / n) * 0.62;
  for (let iter = 0; iter < 280; iter += 1) {
    const temp = (1 - iter / 280) * Math.min(w, h) * 0.08 + 0.5;
    const dx = new Array(n).fill(0); const dy = new Array(n).fill(0);
    for (let i = 0; i < n; i += 1) for (let j = i + 1; j < n; j += 1) {
      let ex = pos[i].x - pos[j].x; let ey = pos[i].y - pos[j].y;
      const d = Math.hypot(ex, ey) || 0.01; const f = (k * k) / d;
      ex = (ex / d) * f; ey = (ey / d) * f;
      dx[i] += ex; dy[i] += ey; dx[j] -= ex; dy[j] -= ey;
    }
    for (const [a, b] of links) {
      let ex = pos[a].x - pos[b].x; let ey = pos[a].y - pos[b].y;
      const d = Math.hypot(ex, ey) || 0.01; const f = (d * d) / k;
      ex = (ex / d) * f; ey = (ey / d) * f;
      dx[a] -= ex; dy[a] -= ey; dx[b] += ex; dy[b] += ey;
    }
    for (let i = 0; i < n; i += 1) {
      dx[i] += (w / 2 - pos[i].x) * 0.35; dy[i] += (h / 2 - pos[i].y) * 0.35;
      const d = Math.hypot(dx[i], dy[i]) || 0.01; const m = Math.min(d, temp);
      pos[i].x = Math.max(30, Math.min(w - 30, pos[i].x + (dx[i] / d) * m));
      pos[i].y = Math.max(24, Math.min(h - 24, pos[i].y + (dy[i] / d) * m));
    }
  }
  return pos;
}
export function GraphView({ compact = false, highlightDocIds = [], version = 0, onOpenDoc }) {
  const [graph, setGraph] = useState({ nodes: [], edges: [] });
  const [hover, setHover] = useState(null);
  useEffect(() => { api("/api/graph").then(setGraph).catch(() => {}); }, [version]);
  const W = compact ? 360 : 900; const H = compact ? 250 : 520;
  const pos = useMemo(() => computeLayout(graph.nodes, graph.edges, W, H), [graph, W, H]);
  const at = useMemo(() => new Map(pos.map((p) => [p.id, p])), [pos]);
  const hlKey = highlightDocIds.join(",");
  const active = useMemo(() => {
    const hl = new Set(highlightDocIds.map((id) => `d:${id}`));
    if (!hl.size) return null;
    const nodes = new Set(hl); const edges = new Set();
    graph.edges.forEach((e, i) => { if (hl.has(e.source) || hl.has(e.target)) { nodes.add(e.source); nodes.add(e.target); edges.add(i); } });
    return { hl, nodes, edges };
  }, [graph, hlKey]);
  return <div className={`graph ${compact ? "graph-compact" : ""}`}>
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Knowledge graph of people, projects and decisions">
      <g>{graph.edges.map((e, i) => {
        const a = at.get(e.source); const b = at.get(e.target);
        if (!a || !b) return null;
        const on = active?.edges.has(i);
        return <line key={`${i}-${hlKey}`} className={`gedge gedge-${e.type} ${active ? (on ? "on" : "dim") : ""}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />;
      })}</g>
      <g>{graph.nodes.map((node) => {
        const p = at.get(node.id);
        if (!p) return null;
        const isOn = active?.nodes.has(node.id); const isHl = active?.hl.has(node.id);
        const r = node.type === "project" ? (compact ? 9 : 14) : node.type === "person" ? (compact ? 5 : 8) : (compact ? 7 : 11);
        const showLabel = !compact || isOn || hover === node.id;
        return <g key={`${node.id}-${isHl ? "h" : "n"}`} className={`gnode ${active ? (isOn ? "on" : "dim") : ""} ${isHl ? "hl" : ""}`} transform={`translate(${p.x} ${p.y})`}
          onMouseEnter={() => setHover(node.id)} onMouseLeave={() => setHover(null)} onClick={() => node.doc_id && onOpenDoc?.(node.doc_id)} style={{ cursor: node.doc_id ? "pointer" : "default" }}>
          <circle r={r} fill={NODE_COLORS[node.type]} />
          {isHl && <circle className="pulse" r={r} fill="none" stroke={NODE_COLORS[node.type]} />}
          {showLabel && <text y={r + 11} textAnchor="middle">{node.label.length > 22 ? `${node.label.slice(0, 21)}…` : node.label}</text>}
          <title>{node.label}{node.date ? ` · ${node.date}` : ""}</title>
        </g>;
      })}</g>
    </svg>
    <div className="graph-legend">{Object.entries(NODE_COLORS).map(([type, color]) => <span key={type}><i style={{ background: color }} />{type}</span>)}</div>
  </div>;
}

/* ───────────── decision timeline with replay ───────────── */
export function TimelineView({ onOpenDoc }) {
  const [data, setData] = useState(null);
  const [project, setProject] = useState("all");
  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(false);
  useEffect(() => { api("/api/timeline").then((d) => { setData(d); setCursor(d.events.length - 1); }).catch(() => setData({ events: [], chains: [], projects: [] })); }, []);
  const events = useMemo(() => (data?.events || []).filter((e) => project === "all" || e.project === project), [data, project]);
  useEffect(() => { setCursor(events.length - 1); setPlaying(false); }, [project]);
  useEffect(() => {
    if (!playing) return undefined;
    if (cursor >= events.length - 1) { setPlaying(false); return undefined; }
    const timer = setTimeout(() => setCursor((c) => c + 1), 1100);
    return () => clearTimeout(timer);
  }, [playing, cursor, events.length]);
  if (!data) return <p className="muted">Loading timeline…</p>;
  const all = new Map(data.events.map((e) => [e.id, e]));
  const position = (id) => events.findIndex((e) => e.id === id);
  const chains = data.chains.filter((c) => project === "all" || c.project === project);
  const replay = () => { setCursor(0); setPlaying(true); };
  return <div className="timeline">
    <div className="tl-controls">
      <button className="outline-button" onClick={playing ? () => setPlaying(false) : replay}>{playing ? "❚❚ Pause" : "▶ Replay history"}</button>
      <input type="range" min="0" max={Math.max(0, events.length - 1)} value={Math.max(0, cursor)} onChange={(event) => { setPlaying(false); setCursor(Number(event.target.value)); }} aria-label="Timeline position" />
      <span className="tl-date">{events[cursor]?.date || ""}</span>
    </div>
    <div className="tl-chips">{["all", ...data.projects].map((name) => <button key={name} className={`chip ${project === name ? "on" : ""}`} onClick={() => setProject(name)}>{name === "all" ? "All projects" : name}</button>)}</div>
    {chains.length > 0 && <section className="tl-chains"><h3>How decisions changed</h3>{chains.map((chain) => <div className="chain" key={chain.topic}>
      <div className="chain-topic">{chain.topic}</div>
      <div className="chain-steps">{chain.steps.map((id, i) => {
        const step = all.get(id); const at = position(id);
        const visible = at !== -1 && at <= cursor;
        const isCurrent = visible && !chain.steps.slice(i + 1).some((later) => { const p = position(later); return p !== -1 && p <= cursor; });
        return <div key={id} className={`chain-step ${visible ? "" : "future"} ${isCurrent ? "current" : visible ? "old" : ""}`}>
          <small>{step?.date}</small><button className="linkish" onClick={() => onOpenDoc(id)}>{step?.title}</button><span>{isCurrent ? "current" : visible ? "superseded" : "not yet decided"}</span>
        </div>;
      })}</div>
    </div>)}</section>}
    <ol className="tl-list">{events.map((e, i) => {
      const future = i > cursor;
      const replaced = e.superseded_by && (position(e.superseded_by) === -1 || position(e.superseded_by) <= cursor);
      return <li key={e.id} className={`tl-item tl-${e.kind} ${future ? "future" : ""} ${i === cursor ? "now" : ""}`}>
        <span className="tl-dot" />
        <div className="tl-card">
          <div className="tl-head"><span className="tl-when">{e.date}</span><span className={`kind kind-${e.kind}`}>{e.kind}</span><span className="tl-proj">{e.project}{e.visibility === "private" ? " · 🔒" : ""}</span></div>
          <button className={`linkish strong ${replaced ? "struck" : ""}`} onClick={() => onOpenDoc(e.id)}>{e.title}</button>
          <p>{e.decisions?.[0] || e.summary}</p>
          {replaced && all.get(e.superseded_by) && <div className="tl-note warn">Superseded by {all.get(e.superseded_by).title}</div>}
          {!future && e.supersedes.length > 0 && <div className="tl-note ok">Replaces {e.supersedes.map((id) => all.get(id)?.title).filter(Boolean).join(", ")}</div>}
        </div>
      </li>;
    })}</ol>
  </div>;
}

/* ───────────── forgotten-knowledge digest ───────────── */
export function DigestCard({ version, onOpen, onInvestigate }) {
  const [digest, setDigest] = useState(null);
  useEffect(() => { api("/api/digest").then(setDigest).catch(() => setDigest(null)); }, [version]);
  if (!digest) return null;
  return <section className="digest">
    <div className="digest-top"><span>✳ FORGOTTEN KNOWLEDGE · DAILY DIGEST</span><span>{digest.generated_for}</span></div>
    <h3>{digest.headline}</h3>
    {digest.items.map((entry) => <div className="digest-group" key={entry.current.id}>
      <div className="digest-now">Because you’re working on <button className="linkish" onClick={() => onOpen(entry.current.id)}>{entry.current.title}</button></div>
      {entry.related.map((item) => <div className="digest-row" key={item.id}>
        <div><button className="linkish strong" onClick={() => onOpen(item.id)}>{item.title}</button><span className={`kind kind-${item.kind}`}>{item.kind}</span><small>{item.date} · {item.project}{item.why ? ` · ${item.why}` : ""}</small></div>
        <button className="mini-action" onClick={() => onInvestigate(entry.current, item)}>Investigate ↗</button>
      </div>)}
    </div>)}
  </section>;
}

/* ───────────── Slack / email connectors ───────────── */
export function ConnectorsView({ canImport, onDone, toast }) {
  const [status, setStatus] = useState({});
  const [busy, setBusy] = useState("");
  const [channels, setChannels] = useState("");
  const [days, setDays] = useState(7);
  const [limit, setLimit] = useState(25);
  const [slackVis, setSlackVis] = useState("workspace");
  const [mailVis, setMailVis] = useState("private");
  useEffect(() => { api("/api/connectors").then(setStatus).catch(() => {}); }, []);
  const summary = (r) => (r.slack ? `Slack: ${r.slack.imported} new · Email: ${r.email.imported} new (private to you)` : `${r.imported} imported, ${r.skipped_duplicates} duplicates skipped`);
  const run = async (key, job) => { setBusy(key); try { toast(summary(await job())); await onDone(); } catch (error) { toast(error.message); } finally { setBusy(""); } };
  const upload = (url, file, extra) => { const form = new FormData(); form.append("file", file); Object.entries(extra).forEach(([k, v]) => form.append(k, v)); return api(url, { method: "POST", body: form }); };
  const off = !canImport;
  const Vis = ({ value, onChange }) => <select className="vis-select" value={value} onChange={(event) => onChange(event.target.value)}><option value="workspace">Shared workspace</option><option value="private">Private to me</option></select>;
  return <div className="connectors">
    <article className="connector sample"><div><h3>Try it with sample org data</h3><p>Loads fictional Slack threads (shared) and emails (private to you) so you can see ingestion, the graph and private spaces in action.</p></div>
      <button className="modal-action" disabled={off || busy === "sample"} onClick={() => run("sample", () => postJson("/api/ingest/sample", {}))}>{busy === "sample" ? "Loading…" : "Load sample Slack + email"}</button></article>
    <article className="connector"><h3># Slack export</h3><p>Upload a standard Slack export .zip (channel folders with daily JSON). Works offline.</p>
      <div className="conn-row"><Vis value={slackVis} onChange={setSlackVis} /><label className="outline-button">↑ Upload .zip<input type="file" accept=".zip" hidden disabled={off} onChange={(event) => { const f = event.target.files[0]; event.target.value = ""; if (f) run("slackzip", () => upload("/api/ingest/slack-export", f, { visibility: slackVis })); }} /></label></div></article>
    <article className="connector"><h3># Slack live import</h3><p>{status.slack_live_ready ? "Pulls recent history from channels your bot is in." : "Set SLACK_BOT_TOKEN on the server to enable (scopes: channels:history, channels:read, users:read)."}</p>
      <div className="conn-row"><input className="conn-input" placeholder="channels, comma separated (blank = all joined)" value={channels} onChange={(e) => setChannels(e.target.value)} /><input className="conn-num" type="number" min="1" max="60" value={days} onChange={(e) => setDays(e.target.value)} title="Days back" />
        <button className="outline-button" disabled={off || !status.slack_live_ready || busy === "slack"} onClick={() => run("slack", () => postJson("/api/ingest/slack-live", { channels, days: Number(days), visibility: slackVis }))}>{busy === "slack" ? "Importing…" : "Import"}</button></div></article>
    <article className="connector"><h3>✉ Email files</h3><p>Upload .eml or .mbox exports. Quoted replies are stripped. Private by default.</p>
      <div className="conn-row"><Vis value={mailVis} onChange={setMailVis} /><label className="outline-button">↑ Upload .eml / .mbox<input type="file" accept=".eml,.mbox" hidden disabled={off} onChange={(event) => { const f = event.target.files[0]; event.target.value = ""; if (f) run("mail", () => upload("/api/ingest/email-upload", f, { visibility: mailVis })); }} /></label></div></article>
    <article className="connector"><h3>✉ Mailbox (IMAP)</h3><p>{status.email_imap_ready ? "Reads the newest messages, read-only." : "Set EMAIL_IMAP_HOST, EMAIL_IMAP_USER and EMAIL_IMAP_PASSWORD (use an app password) to enable."}</p>
      <div className="conn-row"><Vis value={mailVis} onChange={setMailVis} /><input className="conn-num" type="number" min="1" max="100" value={limit} onChange={(e) => setLimit(e.target.value)} title="Newest messages" />
        <button className="outline-button" disabled={off || !status.email_imap_ready || busy === "imap"} onClick={() => run("imap", () => postJson("/api/ingest/email-imap", { limit: Number(limit), visibility: mailVis }))}>{busy === "imap" ? "Importing…" : "Import"}</button></div></article>
    {off && <p className="muted">Viewers have read-only access and cannot import data.</p>}
  </div>;
}

/* ───────────── demo accounts (only when DEMO_AUTH=true) ───────────── */
export function DemoLogin({ users }) {
  const go = async (email) => { await postJson("/api/auth/demo", { email }); window.location.reload(); };
  return <div className="demo-login"><div className="demo-title">DEMO ACCOUNTS · different roles, private spaces</div>
    {users.map((user) => <button key={user.email} className="demo-user" onClick={() => go(user.email)}><strong>{user.name}</strong><span>{user.role}</span></button>)}</div>;
}
