import { useCallback, useEffect, useMemo, useState } from "react";
import { ConfidenceBadge, ConnectorsView, DemoLogin, DigestCard, GraphView, SourceViewer, TimelineView } from "./components.jsx";
import { useVoice } from "./voice.js";

const json = async (url, options = {}) => {
  const response = await fetch(url, options);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.detail || body.error || `Request failed (${response.status})`);
  return body;
};
const post = (url, data) => json(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
const initialPrompts = [
  { title: "Trace a past issue", detail: "Find the reason behind a project decision", glyph: "↗", color: "icon-lime", query: "Why did the Atlas rollout have timeouts, and what fixed the issue?" },
  { title: "Find forgotten knowledge", detail: "Connect today's challenge to an old lesson", glyph: "✳", color: "icon-lavender", mode: "discover", query: "Our billing worker fails its first request after sitting idle overnight. Have we encountered anything similar before?" },
  { title: "Compare decisions", detail: "See what changed and which record is current", glyph: "≋", color: "icon-peach", query: "What is the current retry policy? Include any older decision that was replaced." },
];

function Mark() { return <div className="brand-mark" aria-hidden="true"><span></span><span></span><span></span></div>; }
function CitationText({ text, onCitation }) {
  const pieces = String(text || "").split(/(\[E\d+\])/g);
  let claim = "";
  return <>{pieces.map((piece, index) => {
    if (/^\[E\d+\]$/.test(piece)) {
      const ref = piece.slice(1, -1); const spoken = claim.trim(); claim = "";
      return <button key={index} className="citation-chip" title="Open the source and highlight the supporting passage" onClick={() => onCitation(ref, spoken)}>{ref}</button>;
    }
    const clean = piece.replace(/\*\*(.*?)\*\*/g, "$1"); claim += clean; return clean;
  })}</>;
}
function NoteModal({ onClose, onSave }) {
  const [busy, setBusy] = useState(false);
  return <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}><form className="modal note-form" onSubmit={async (event) => { event.preventDefault(); setBusy(true); const form = Object.fromEntries(new FormData(event.currentTarget)); await onSave(form).finally(() => setBusy(false)); }}>
    <button type="button" className="modal-close" onClick={onClose}>×</button><div className="modal-overline">ADD TO ORGANIZATIONAL MEMORY</div><h2>Capture a useful record.</h2>
    <label className="form-label">Source title<input name="title" required maxLength="220" placeholder="e.g. Reliability review notes" /></label>
    <div className="form-row"><label className="form-label">Project<input name="project" placeholder="General" /></label><label className="form-label">Record date<input name="occurred_at" type="date" /></label></div>
    <label className="form-label">Who can see this?<select name="visibility" defaultValue="workspace"><option value="workspace">Shared workspace</option><option value="private">Private — only me</option></select></label>
    <label className="form-label">What should the team remember?<textarea name="text" required minLength="30" rows="7" placeholder="Paste a decision, meeting note, incident summary, or project update..." /></label>
    <div className="form-foot"><span>Use fictional or approved demo content.</span><button className="modal-action" disabled={busy}>{busy ? "Saving…" : "Save to memory →"}</button></div>
  </form></div>;
}

function SignInScreen({ auth, error }) {
  const callbackUrl = `${window.location.origin}/api/auth/google/callback`;
  const errorText = {
    setup: "Google sign-in is not configured yet. Add the OAuth credentials and allowed email to the server settings.",
    google: "Google sign-in did not complete. Check the OAuth client ID, secret, and redirect URI.",
    unverified: "Google did not return a verified email for this account.",
    not_allowed: "This Google account is not on the workspace allowlist.",
  }[error];
  const canSignIn = auth.configured;
  return <main className="auth-page"><section className="auth-card">
    <div className="auth-brand"><Mark /><div><div className="brand-name">echo<span className="brand-period">.</span></div><div className="brand-caption">ORGANIZATIONAL MEMORY</div></div></div>
    <div className="auth-overline">PRIVATE WORKSPACE</div>
    <h1>Sign in to Echo</h1>
    <p className="auth-copy">Use your Google account to access this shared workspace. Your sign-in is verified by Google.</p>
    {errorText && <div className="auth-error" role="alert">{errorText}</div>}
    {auth.demo_auth && <DemoLogin users={auth.demo_users} />}
    {auth.demo_auth && !canSignIn ? null : canSignIn ? <a className="google-signin" href="/api/auth/google"><svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.9a11.02 11.02 0 0 1-4.78 7.24l7.73 6C44.36 38.04 47 31.84 47 24.55Z"/><path fill="#FBBC05" d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.76-4.59l-7.98-6.2A23.9 23.9 0 0 0 0 24c0 3.88.93 7.55 2.56 10.78l7.97-6.19Z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.9-5.79l-7.73-6c-2.14 1.44-4.88 2.29-8.17 2.29-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.2C6.51 42.62 14.62 48 24 48Z"/></svg>Continue with Google</a> : <div className="auth-setup"><strong>{auth.google_configured ? "Workspace access is not ready" : "Google OAuth setup required"}</strong><span>{auth.google_configured ? "Add at least one allowed Google email in the server settings." : "Add the Google OAuth client ID and client secret to the server settings."}</span><code>{callbackUrl}</code></div>}
    <div className="auth-footnote">Only authorized, verified Google accounts can access Echo’s API and workspace.</div>
  </section></main>;
}

export default function App() {
  const [auth, setAuth] = useState({ loading: true, configured: false, google_configured: false, user: null });
  const [authError] = useState(() => new URLSearchParams(window.location.search).get("auth_error"));
  const [workspace, setWorkspace] = useState({ documents: [], conversations: [], activity: [] });
  const [health, setHealth] = useState({});
  const [view, setView] = useState("chat");
  const [mode, setMode] = useState("ask");
  const [conversationId, setConversationId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [query, setQuery] = useState("");
  const [evidence, setEvidence] = useState([]);
  const [externalSource, setExternalSource] = useState(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");
  const [noteOpen, setNoteOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [analytics, setAnalytics] = useState(null);
  const [relationships, setRelationships] = useState([]);
  const [viewer, setViewer] = useState(null);
  const [speakReplies, setSpeakReplies] = useState(false);
  const [uploadVisibility, setUploadVisibility] = useState("workspace");

  const refresh = useCallback(async () => {
    const [data, status] = await Promise.all([json("/api/workspace"), json("/api/status")]);
    setWorkspace(data); setHealth(status);
  }, []);
  useEffect(() => { json("/api/auth/me").then((data) => setAuth({ ...data, loading: false })).catch(() => setAuth({ loading: false, configured: false, google_configured: false, user: null })); }, []);
  useEffect(() => { if (!auth.user) return; refresh().catch((error) => showToast(error.message)); const timer = setInterval(() => refresh().catch(() => {}), 14000); return () => clearInterval(timer); }, [refresh, auth.user]);
  const showToast = (message) => { setToast(message); window.clearTimeout(showToast.timer); showToast.timer = window.setTimeout(() => setToast(""), 2600); };
  const connected = Boolean(health.llm_ready);
  const title = view === "chat" ? (conversationId ? "Conversation" : "Ask Echo") : ({ knowledge: "Knowledge base", activity: "Activity log", relationships: "Knowledge graph", analytics: "Knowledge analytics", timeline: "Decision timeline", connectors: "Connectors" }[view] || "Ask Echo");
  const currentSources = useMemo(() => evidence, [evidence]);

  const openNewConversation = () => { setConversationId(null); setMessages([]); setEvidence([]); setExternalSource(null); setMode("ask"); setView("chat"); };
  const goView = async (next) => {
    setView(next); setConversationId(null);
    if (next === "relationships") setRelationships(await json("/api/relationships").catch(() => []));
    if (next === "analytics") setAnalytics(await json("/api/analytics").catch(() => null));
  };
  const submit = async (value = query, overrideMode = mode, speakAnswer = false) => {
    const prompt = String(value).trim(); if (!prompt || busy) return;
    voice.stopSpeaking();
    setQuery(""); setView("chat"); setBusy(true); setMessages((old) => [...old, { role: "user", content: prompt }, { role: "working", content: "Checking workspace memory…" }]); setEvidence([]); setExternalSource(null);
    try {
      const result = await post("/api/ask", { query: prompt, mode: overrideMode, conversation_id: conversationId });
      setConversationId(result.conversation_id); setEvidence(result.evidence || []); setExternalSource(result.external_source || null);
      setMessages((old) => [...old.filter((message) => message.role !== "working"), { role: "assistant", content: result.answer, provider: result.ai_provider, retrieval: result.retrieval_mode, answerKind: result.answer_kind, confidence: result.confidence, evidence: result.evidence || [] }]);
      if (result.abstained) showToast("No supporting evidence found in this workspace.");
      if (speakAnswer || speakReplies) voice.speak(result.answer);
      await refresh();
    } catch (error) {
      setMessages((old) => [...old.filter((message) => message.role !== "working"), { role: "assistant", content: `I couldn't complete that request: ${error.message}` }]); showToast(error.message);
    } finally { setBusy(false); }
  };
  const loadConversation = async (id) => {
    try {
      const item = await json(`/api/conversations/${id}`); setConversationId(id); setView("chat"); setMessages((item.messages || []).map((message) => ({ ...message, confidence: message.meta?.confidence, evidence: (message.citations || []).filter((source) => source.chunk_id), answerKind: message.citations?.some((source) => source.kind === "external") ? "general_reference" : "workspace" })));
      const prior = [...(item.messages || [])].reverse().find((message) => message.role === "assistant");
      setEvidence((prior?.citations || []).filter((source) => source.chunk_id));
      setExternalSource((prior?.citations || []).find((source) => source.kind === "external") || null);
    } catch (error) { showToast(error.message); }
  };
  const saveNote = async (values) => {
    try {
      await post("/api/sources", { ...values, source_type: "Text note", project: values.project || "General", occurred_at: values.occurred_at || new Date().toISOString().slice(0, 10) });
      setNoteOpen(false); await refresh(); setView("knowledge"); showToast("Record added to organizational memory.");
    } catch (error) { showToast(error.message); }
  };
  const upload = async (file) => {
    if (!file) return;
    const data = new FormData(); data.append("file", file); data.append("project", "General"); data.append("visibility", uploadVisibility);
    try { await json("/api/upload", { method: "POST", body: data }); await refresh(); setView("knowledge"); showToast(`Added ${file.name} to memory.`); }
    catch (error) { showToast(error.message); }
  };
  const removeSource = async (id) => {
    if (!window.confirm("Remove this source and its searchable chunks?")) return;
    try { await json(`/api/sources/${id}`, { method: "DELETE" }); await refresh(); showToast("Source removed."); }
    catch (error) { showToast(error.message); }
  };
  const resetDemo = async () => {
    if (!window.confirm("Restore the fictional sample set and remove added sources and conversations?")) return;
    try { await json("/api/demo/reset", { method: "POST" }); openNewConversation(); await refresh(); showToast("Demo memory restored."); }
    catch (error) { showToast(error.message); }
  };
  const copy = async (text) => { try { await navigator.clipboard.writeText(text); showToast("Copied."); } catch { showToast("Copy is unavailable in this browser context."); } };
  const scrollToCitation = (ref) => document.getElementById(`source-${ref}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  const openCitation = (ref, claim, list) => {
    const item = (list && list.length ? list : evidence).find((source) => source.ref === ref);
    scrollToCitation(ref);
    if (item) setViewer({ documentId: item.document_id, chunkId: item.chunk_id, claim, ref });
  };
  const signOut = async () => { try { await json("/api/auth/logout", { method: "POST" }); setAuth((current) => ({ ...current, user: null })); setWorkspace({ documents: [], conversations: [], activity: [] }); setMessages([]); setEvidence([]); } catch (error) { showToast(error.message); } };

  const voice = useVoice({ onInterim: (text) => setQuery(text), onFinal: (text) => { setQuery(""); submit(text, mode, true); } });
  const canWrite = auth.user?.role !== "viewer";

  if (auth.loading) return <main className="auth-page"><section className="auth-card auth-loading"><Mark /><span>Checking your Google sign-in…</span></section></main>;
  if (!auth.user) return <SignInScreen auth={auth} error={authError} />;

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand-row"><Mark /><div><div className="brand-name">echo<span className="brand-period">.</span></div><div className="brand-caption">ORGANIZATIONAL MEMORY</div></div><button className="icon-button sidebar-collapse" aria-label="Collapse sidebar">⌑</button></div>
      <button className="new-chat" onClick={openNewConversation}><span className="plus">＋</span><span>New conversation</span><kbd>⌘ K</kbd></button>
      <div className="workspace-switch"><div className="workspace-icon">N</div><div className="workspace-copy"><strong>Northstar Workspace</strong><span>{auth.user.role === "admin" ? "Admin" : auth.user.role === "viewer" ? "Viewer · read-only" : "Member"} · private space</span></div><span className="chevrons">⌃⌄</span></div>
      <div className="nav-section"><div className="section-label">WORKSPACE</div>
        {[["chat", "◉", "Ask Echo"], ["knowledge", "▤", "Knowledge base"], ["relationships", "⌘", "Knowledge graph"], ["timeline", "◷", "Timeline"], ["connectors", "⇄", "Connectors"], ["analytics", "▥", "Analytics"], ["activity", "⌁", "Activity log"]].map(([key, glyph, label]) => <button key={key} className={`nav-item ${view === key ? "active" : ""}`} onClick={() => goView(key)}><span className="nav-glyph">{glyph}</span>{label}{key === "knowledge" && <span className="nav-count">{workspace.documents.length}</span>}</button>)}
      </div>
      <div className="history-section"><div className="section-label">RECENT</div><div className="conversation-list">{workspace.conversations.slice(0, 10).map((item) => <button key={item.id} className="history-row" onClick={() => loadConversation(item.id)}><span className="history-dot">·</span>{item.title}</button>)}</div></div>
      <div className="sidebar-bottom"><div className="privacy-card"><div className="privacy-icon">✳</div><div><strong>Your memory, connected.</strong><span>Answers grounded in your sources.</span></div></div><div className="profile-row"><div className="avatar">{(auth.user.name || auth.user.email || "G").slice(0, 1).toUpperCase()}</div><div className="profile-copy"><strong>{auth.user.name || "Google account"}</strong><span>{auth.user.email}</span></div><button className="dots signout-button" onClick={signOut} title="Sign out">Sign out</button></div></div>
    </aside>

    <main className="main-area"><header className="topbar"><div className="breadcrumbs"><span>Workspace</span><span className="crumb-slash">/</span><strong>{title}</strong></div><div className="topbar-actions"><div className={`agent-status ${connected ? "connected" : ""}`}><span className="status-dot"></span><span>{connected ? `AI · ${health.llm_provider}` : "Grounded preview"}</span></div><button className="help-button" onClick={() => setAboutOpen(true)}>?</button><button className="share-button" onClick={() => copy(location.href)}>Share demo <span>↗</span></button></div></header>
      <section className="content-grid"><div className="conversation-pane">
        {view === "chat" && <>
          {!conversationId && !messages.length && <div className="welcome-view"><div className="eyebrow"><span className="eyebrow-line"></span> YOUR TEAM'S MEMORY, AT WORK</div><h1>What should we<br /><em>remember?</em></h1><p className="welcome-copy">Search decisions, conversations, and project history.<br />Echo connects what your team knows to what it needs now.</p><DigestCard version={workspace.documents.length} onOpen={(id) => setViewer({ documentId: id })} onInvestigate={(cur, rel) => { setMode("discover"); submit(`I'm working on "${cur.title}". Have we seen anything like "${rel.title}" before, and what should I know?`, "discover"); }} /><div className="starter-cards">{initialPrompts.map((item) => <button key={item.title} className="starter-card" onClick={() => { if (item.mode) setMode(item.mode); submit(item.query, item.mode || "ask"); }}><span className={`starter-icon ${item.color}`}>{item.glyph}</span><span className="starter-text"><strong>{item.title}</strong><span>{item.detail}</span></span><span className="starter-arrow">↗</span></button>)}</div><div className="welcome-foot"><span className="sparkle">✳</span> Answers cite the original records they came from.</div></div>}
          {(conversationId || messages.length > 0) && <div className="thread" key={conversationId || "new"}>{messages.map((message, index) => message.role === "user" ? <div className="thread-message user-message" key={message.id || index}><div className="user-bubble">{message.content}</div></div> : message.role === "working" ? <div className="thread-message assistant-message" key={index}><div className="assistant-avatar">✳</div><div className="assistant-body"><div className="assistant-label">ECHO MEMORY AGENT</div><div className="thinking"><span className="thinking-dots"><i></i><i></i><i></i></span><span>{mode === "discover" ? "Comparing today’s issue with older records…" : message.content}</span></div></div></div> : <div className="thread-message assistant-message" key={message.id || index}><div className="assistant-avatar">✳</div><div className="assistant-body"><div className="assistant-label">ECHO MEMORY AGENT</div><div className="assistant-content">{message.content.split(/\n{2,}/).map((paragraph, part) => <p key={part}><CitationText text={paragraph} onCitation={(ref, claim) => openCitation(ref, claim, message.evidence)} /></p>)}</div><ConfidenceBadge data={message.confidence} /><div className="assistant-footer"><span>◈ {message.answerKind === "general_reference" ? "General reference · Wikipedia" : message.provider === "demo" ? "Evidence-grounded preview" : "Source-grounded response"}</span><button onClick={() => copy(message.content)}>Copy</button>{voice.canSpeak && <button onClick={() => voice.speak(message.content)}>🔊 Listen</button>}<button onClick={(event) => { event.currentTarget.textContent = "Thanks"; showToast("Feedback noted."); }}>Useful</button></div></div></div>)}</div>}
          <div className="composer-wrap"><div className="composer"><textarea rows="1" value={query} onChange={(event) => { setQuery(event.target.value); event.target.style.height = "auto"; event.target.style.height = `${Math.min(event.target.scrollHeight, 130)}px`; }} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); submit(); } }} placeholder={mode === "discover" ? "Describe what's happening now. Echo will look back…" : "Ask about your team's projects, decisions, or past..."} /><div className="composer-bottom"><div className="composer-tools"><button className="tool-chip" onClick={() => setMode(mode === "ask" ? "discover" : "ask")}><span className="tool-chip-glyph">{mode === "ask" ? "◉" : "✳"}</span><span>{mode === "ask" ? "Ask memory" : "Find forgotten knowledge"}</span><span className="tiny-chevron">⌄</span></button>{voice.supported && <button className={`tool-icon mic ${voice.listening ? "live" : ""}`} title={voice.listening ? "Stop listening" : "Ask by voice"} onClick={voice.listening ? voice.stop : voice.start}>{voice.listening ? "■" : "🎙"}</button>}{voice.canSpeak && <button className={`tool-chip ${speakReplies ? "on" : ""}`} title="Read answers aloud" onClick={() => { if (speakReplies) voice.stopSpeaking(); setSpeakReplies(!speakReplies); }}><span>{speakReplies ? "🔊 Voice replies on" : "🔈 Voice replies"}</span></button>}<label className="tool-icon" title="Add a knowledge source">＋<input type="file" accept=".pdf,.txt,.md,.markdown,.csv" hidden onChange={(event) => upload(event.target.files[0])} /></label><span className="composer-hint">Check the supporting records.</span></div><button className="send-button" disabled={busy} onClick={() => submit()} aria-label="Send">{busy ? "…" : "↑"}</button></div></div><div className="composer-foot"><span>Echo searches workspace memory before answering</span><span><kbd>Enter</kbd> to send · <kbd>Shift + Enter</kbd> for new line</span></div></div>
        </>}

        {view === "knowledge" && <div className="workspace-view"><div className="view-header"><div><div className="view-overline">THE RECORD OF WHAT YOU KNOW</div><h1>Knowledge base</h1><p>Source records, searchable passages, and extracted decisions or issues.</p></div>{canWrite ? <div style={{ display: "flex", gap: 7 }}><select className="vis-select" value={uploadVisibility} onChange={(event) => setUploadVisibility(event.target.value)} title="Who can see uploaded sources"><option value="workspace">Shared</option><option value="private">Private</option></select><button className="outline-button" onClick={() => setNoteOpen(true)}>＋ Add a note</button><label className="outline-button">↑ Upload source<input type="file" accept=".pdf,.txt,.md,.markdown,.csv" hidden onChange={(event) => upload(event.target.files[0])} /></label></div> : <span className="readonly-pill">Read-only access</span>}</div><div className="table-wrap"><table className="memory-table"><thead><tr><th>SOURCE / EXTRACTED SUMMARY</th><th>TYPE</th><th>PROJECT</th><th>DATE</th><th>CHUNKS</th><th></th></tr></thead><tbody>{workspace.documents.map((doc) => <tr key={doc.id}><td className="doc-title">{doc.visibility === "private" && <span className="lock-badge" title="Private: only you can see this">🔒 Private</span>}{doc.title}<div className="doc-summary">{doc.extracted?.summary || "No summary extracted yet."}</div><div className="extract-counts">{doc.extracted?.decisions?.length ? <span>{doc.extracted.decisions.length} decision(s)</span> : null}{doc.extracted?.issues?.length ? <span>{doc.extracted.issues.length} issue(s)</span> : null}<span>{doc.extracted?.extraction_method === "heuristic_preview" ? "Preview extraction" : "Structured extraction"}</span></div></td><td className="doc-type">{doc.source_type}</td><td className="doc-project">{doc.project}</td><td>{doc.occurred_at}</td><td>{doc.chunk_count}</td><td>{canWrite && (auth.user.role === "admin" || doc.owner_email === auth.user.email) && <button className="delete-doc" title="Remove source" onClick={() => removeSource(doc.id)}>×</button>}</td></tr>)}</tbody></table></div></div>}

        {view === "activity" && <div className="workspace-view"><div className="view-header"><div><div className="view-overline">A TRACE OF WHAT ECHO DID</div><h1>Activity log</h1><p>Visible record of ingestion, retrieval, discovery, and answers.</p></div></div><div className="activity-list">{workspace.activity.map((item) => <div className="activity-row" key={item.id}><span className="activity-time">{new Date(item.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span><span className="activity-icon">✳</span><span className="activity-detail">{item.detail} <span style={{ color: "#717b70" }}>· {item.event_type.replaceAll("_", " ")}</span></span></div>)}</div></div>}

        {view === "relationships" && <div className="workspace-view"><div className="view-header"><div><div className="view-overline">CONNECTED HISTORY</div><h1>Knowledge graph</h1><p>Relationships come from cited records and remain reviewable.</p></div></div><GraphView version={workspace.documents.length} highlightDocIds={evidence.map((item) => item.document_id)} onOpenDoc={(id) => setViewer({ documentId: id })} /><div className="relationship-list">{relationships.map((item) => { const source = workspace.documents.find((doc) => doc.id === item.source_document_id); const target = workspace.documents.find((doc) => doc.id === item.target_document_id); return <article className="relationship-card" key={item.id}><div className="relationship-nodes"><div className="relationship-node"><span>RECORD</span><strong>{source?.title || "Source record"}</strong><small>{source?.project} · {source?.occurred_at}</small></div><div className="relationship-edge"><span>{item.relationship_type.replaceAll("_", " ")}</span><i>→</i></div><div className="relationship-node"><span>RECORD</span><strong>{target?.title || "Related record"}</strong><small>{target?.project} · {target?.occurred_at}</small></div></div><p>{item.explanation}</p><div className="confidence-track"><span style={{ width: `${Math.round(item.confidence * 100)}%` }}></span></div><small>{Math.round(item.confidence * 100)}% relationship confidence · review before relying on it</small></article>; })}{!relationships.length && <p>No relationships have been identified yet.</p>}</div></div>}

        {view === "timeline" && <div className="workspace-view"><div className="view-header"><div><div className="view-overline">HOW DECISIONS CHANGED</div><h1>Decision timeline</h1><p>Replay how decisions and records evolved, and which ones were superseded.</p></div></div><TimelineView onOpenDoc={(id) => setViewer({ documentId: id })} /></div>}

        {view === "connectors" && <div className="workspace-view"><div className="view-header"><div><div className="view-overline">BRING IN REAL DATA</div><h1>Connectors</h1><p>Ingest Slack and email so Echo works on real organizational knowledge. Private imports stay in your private space.</p></div></div><ConnectorsView canImport={canWrite} onDone={refresh} toast={showToast} /></div>}

        {view === "analytics" && <div className="workspace-view"><div className="view-header"><div><div className="view-overline">MEMORY HEALTH</div><h1>Knowledge analytics</h1><p>Prototype-level view of the knowledge captured and system activity.</p></div></div><div className="analytics-cards"><div className="analytics-card"><span>DOCUMENTS</span><strong>{analytics?.documents ?? workspace.documents.length}</strong><small>Saved sources</small></div><div className="analytics-card"><span>PROJECTS</span><strong>{Object.keys(analytics?.projects || {}).length}</strong><small>With retained knowledge</small></div><div className="analytics-card"><span>RECENT EVENTS</span><strong>{workspace.activity.length}</strong><small>Visible audit entries</small></div></div><div className="analytics-grid"><section><h3>Sources by project</h3>{Object.entries(analytics?.projects || {}).map(([name, count]) => <div className="bar-row" key={name}><span>{name}</span><div><i style={{ width: `${Math.max(8, count / Math.max(1, analytics.documents) * 100)}%` }} /></div><strong>{count}</strong></div>)}</section><section><h3>Source types</h3>{Object.entries(analytics?.source_types || {}).map(([name, count]) => <div className="bar-row" key={name}><span>{name}</span><div><i style={{ width: `${Math.max(8, count / Math.max(1, analytics.documents) * 100)}%` }} /></div><strong>{count}</strong></div>)}</section></div></div>}
      </div>

      <aside className="context-panel"><div className="context-header"><div><div className="context-kicker">LIVE CONTEXT</div><h2>Memory in view</h2></div><button className="icon-button" onClick={() => refresh().catch((error) => showToast(error.message))}>↻</button></div><div className="context-subtitle"><span className="live-pulse"></span><span>{evidence.length ? `${evidence.length} passages retrieved` : externalSource ? "General reference loaded" : `${workspace.documents.length} records ready to search`}</span></div><div className="context-divider"></div><div className="context-block"><div className="context-heading"><span>RETRIEVED SOURCES</span><span className="small-lock">⌑</span></div><div className="source-list">{currentSources.length ? currentSources.map((source) => <article className="source-card" id={`source-${source.ref}`} key={source.chunk_id}><div className="source-card-top"><span className="source-ref">{source.ref}</span><div className="source-main"><div className="source-title">{source.title}</div><div className="source-meta">{source.project} · {source.occurred_at}{source.page_number ? ` · p.${source.page_number}` : ""}</div></div></div><span className="source-tag">{source.source_type}</span><div className="source-passage">{source.passage}</div></article>) : externalSource ? <article className="source-card"><div className="source-title">{externalSource.title}</div><div className="source-meta">General reference · {externalSource.provider}</div><div className="source-passage">{externalSource.extract}</div><a className="source-tag" href={externalSource.url} target="_blank" rel="noreferrer">Open source ↗</a></article> : <div className="empty-context"><div className="empty-orbit">✳</div><span>Sources will appear here<br />as Echo finds relevant memory.</span></div>}</div></div><div className="context-block insight-block"><div className="context-heading"><span>KNOWLEDGE GRAPH</span><span className="signal-label">{evidence.length ? "LIT BY THIS ANSWER" : mode === "discover" ? "LOOKING BACK" : "READY"}</span></div><GraphView compact version={workspace.documents.length} highlightDocIds={evidence.map((item) => item.document_id)} onOpenDoc={(id) => setViewer({ documentId: id })} /></div><div className="context-bottom"><div className="context-heading"><span>WORKSPACE STATUS</span><button className="text-button" onClick={resetDemo}>Reset demo</button></div><div className="status-row"><span><i className="tiny-status green"></i> Memory index</span><strong>{health.chunks || 0} chunks</strong></div><div className="status-row"><span><i className={`tiny-status ${connected ? "green" : ""}`}></i> AI answers</span><strong>{connected ? health.llm_provider : "Preview mode"}</strong></div><div className="status-row"><span><i className={`tiny-status ${health.embedding_ready ? "green" : ""}`}></i> Hybrid embeddings</span><strong>{health.embedding_ready ? "Online" : "Needs provider"}</strong></div></div></aside>
      </section>
    </main>
    {viewer && <SourceViewer viewer={viewer} onClose={() => setViewer(null)} />}
    {toast && <div className="toast show" role="status">{toast}</div>}
    {noteOpen && <NoteModal onClose={() => setNoteOpen(false)} onSave={saveNote} />}
    {aboutOpen && <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setAboutOpen(false)}><div className="modal"><button className="modal-close" onClick={() => setAboutOpen(false)}>×</button><div className="modal-overline">ECHO · A LIVING MEMORY</div><h2>Built for what teams forget.</h2><p>Echo preserves decisions, conversations, and lessons, then finds them when new work can benefit from the context. Answers include inspectable source passages.</p><div className="modal-status"><span className="status-dot"></span><span>{connected ? `AI answer provider: ${health.llm_provider}` : "Evidence preview active · model provider not configured"}</span></div><div className="modal-status"><span className="status-dot"></span><span>{health.embedding_ready ? "Vector + full-text retrieval" : "Full-text retrieval · embeddings not configured"}</span></div><button className="modal-action" onClick={() => setAboutOpen(false)}>Back to workspace →</button></div></div>}
  </div>;
}
