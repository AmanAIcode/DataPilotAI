import { useState, useEffect } from "react";

import {
  LayoutDashboard,
  MessageSquare,
  Database,
  BarChart3,
  Settings,
  Search,
  Bell,
  Plus,
  ArrowUpRight,
  Sparkles,
  Send,
  Paperclip,
  Mic,
  ChevronDown,
  Clock,
  Zap,
  Menu,
  X,
} from "lucide-react";
import {
  ResponsiveContainer,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
} from "recharts";
import "./index.css";

const API = (import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/$/, "");
type Schema = {database:string; tables:Record<string,{name:string;type:string}[]>; keys:{table:string;column:string;kind:string;target_table:string|null;target_column:string|null}[]};
type Metrics = {queries:number;successful:number;average_ms:number|null;recent:{success:boolean;ms:number;time:string}[];scope:string};
const suggestions = ["Show all employees", "Which department has the most employees?", "Find the average salary by department"];

function App() {
  const [activeNav, setActiveNav] = useState("Overview");
  const [schema, setSchema] = useState<Schema | null>(null);
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [dashboardError, setDashboardError] = useState("");
  const [tableFilter, setTableFilter] = useState("");
  const [loading, setLoading] = useState(false);
  async function refresh(force = false) {
    setLoading(true);
    setDashboardError("");
    try {
      const [s,m] = await Promise.all([fetch(API+"/schema?refresh="+force),fetch(API+"/metrics")]);
      if (!s.ok || !m.ok) throw new Error("Could not load live database metadata.");
      setSchema(await s.json()); setMetrics(await m.json());
    } catch (e) { setSchema(null); setMetrics(null); setDashboardError(e instanceof Error ? e.message : "Connection failed"); }
    finally { setLoading(false); }
  }
  useEffect(() => { void refresh(); }, []);
  const [question, setQuestion] = useState("");
  const [pending, setPending] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [messages, setMessages] = useState<
  {
    role: "user" | "ai";
    text: string;
    sql?: string;
    results?: Record<string, unknown>[];
    rowCount?: number;
    explanation?: string;
  }[]
>([]);

const sendMessage = async () => {
  const text = question.trim();
  if (!text || pending) return;
  setPending(true);

  setMessages((prev) => [
    ...prev,
    { role: "user", text },
    { role: "ai", text: "Thinking..." },
  ]);

  setQuestion("");
  setActiveNav("AI Workspace");

  try {
    const response = await fetch(
      `${(import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/$/, "")}/ask-and-execute`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ question: text }),
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        typeof data.detail === "string"
          ? data.detail
          : "Request failed"
      );
    }

    setMessages((prev) => {
      const updated = [...prev];
      updated[updated.length - 1] = {
        role: "ai",
        text: "Query completed successfully.",
        sql: data.generated_sql,
        results: data.results,
        rowCount: data.row_count,
        explanation: data.explanation,
      };
      return updated;
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Something went wrong";

    setMessages((prev) => {
      const updated = [...prev];
      updated[updated.length - 1] = {
        role: "ai",
        text: `Error: ${message}`,
      };
      return updated;
    });
  } finally {
    setPending(false);
    void refresh();
  }
};

  const navigation = [
    { label: "Overview", icon: LayoutDashboard },
    { label: "AI Workspace", icon: MessageSquare },
    { label: "Data Sources", icon: Database },
    { label: "Analytics", icon: BarChart3 },
  ];

  return (
    <div className="app-shell">
      {mobileMenu && (
        <button
          className="mobile-overlay"
          onClick={() => setMobileMenu(false)}
          aria-label="Close navigation"
        />
      )}

      <aside className={`sidebar ${mobileMenu ? "sidebar-open" : ""}`}>
        <div className="brand">
          <div className="brand-icon"><Sparkles size={21} /></div>
          <div>
            <div className="brand-name">DataPilot<span>AI</span></div>
            <div className="brand-caption">INTELLIGENCE PLATFORM</div>
          </div>
          <button className="mobile-close" onClick={() => setMobileMenu(false)}>
            <X size={18} />
          </button>
        </div>

        <div className="workspace-label">WORKSPACE</div>
        <button className="workspace-select">
          <span className="workspace-avatar">D</span>
          <span className="workspace-text">
            <strong>DataPilot Workspace</strong>
            <small>Free plan</small>
          </span>
          <ChevronDown size={16} />
        </button>

        <div className="nav-label">MENU</div>
        <nav className="navigation">
          {navigation.map(({ label, icon: Icon }) => (
            <button
              key={label}
              className={`nav-item ${activeNav === label ? "active" : ""}`}
              onClick={() => {
                setActiveNav(label);
                setMobileMenu(false);
              }}
            >
              <Icon size={19} />
              <span>{label}</span>
              {label === "AI Workspace" && <span className="nav-new">AI</span>}
            </button>
          ))}
        </nav>

        <div className="nav-label tools-label">PREFERENCES</div>
        <button className="nav-item" onClick={() => setActiveNav("Settings")}>
          <Settings size={19} />
          <span>Settings</span>
        </button>

        <div className="sidebar-bottom">
          <div className="upgrade-card">
            <div className="upgrade-icon"><Zap size={17} /></div>
            <strong>Unlock more insights</strong>
            <p>Get more from your data with advanced AI analytics.</p>
            <button onClick={() => alert("Plan upgrades will be available soon.")}>
              Explore plans <ArrowUpRight size={14} />
            </button>
          </div>
          <div className="profile">
            <div className="profile-avatar">U</div>
            <div className="profile-info">
              <strong>Your Workspace</strong>
              <small>Personal account</small>
            </div>
            <Settings size={17} className="profile-settings" />
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="topbar-left">
            <button className="mobile-menu" onClick={() => setMobileMenu(true)}>
              <Menu size={21} />
            </button>
            <div className="breadcrumb">Workspace <span>/</span> <strong>{activeNav}</strong></div>
          </div>
          <div className="topbar-actions">
            <div className="search-box">
              <Search size={16} />
              <input placeholder="Search anything..." />
              <kbd>⌘ K</kbd>
            </div>
            <button className="icon-button notification-button" aria-label="Notifications">
              <Bell size={19} />
              <span />
            </button>
            <div className="top-avatar">U</div>
          </div>
        </header>

        {activeNav === "Overview" || activeNav === "Analytics" ? (
          <div className="page-content">
            <section className="welcome-row"><div><div className="eyebrow">LIVE DATABASE INTELLIGENCE</div><h1>{activeNav === "Overview" ? "Workspace Overview" : "Query Analytics"}</h1><p className="page-subtitle">Real metadata and current server activity.</p></div><button className="primary-button" disabled={loading} onClick={() => void refresh(true)}>{loading ? "Loading..." : "Refresh"}</button></section>
            {dashboardError && <p role="alert">{dashboardError}</p>}
            <section className="stats-grid">
              {[
                ["Accessible tables",schema ? Object.keys(schema.tables).length : "—"],
                ["Accessible columns",schema ? Object.values(schema.tables).reduce((n,c)=>n+c.length,0) : "—"],
                ["Query requests",metrics?.queries ?? "—"],
                ["Average response",metrics?.average_ms == null ? "—" : (metrics.average_ms/1000).toFixed(2)+" s"]
              ].map(([label,value])=><div className="stat-card" key={label}><div className="stat-top">{label}</div><div className="stat-value">{value}</div></div>)}
            </section>
            <section className="charts-grid">
              <div className="panel"><div className="panel-heading"><div><h2>Database structure</h2><p>Columns per permitted table</p></div></div>
              <ResponsiveContainer width="100%" height={260}><BarChart data={Object.entries(schema?.tables ?? {}).map(([name,c])=>({name,columns:c.length}))}><CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="name"/><YAxis allowDecimals={false}/><Tooltip/><Bar dataKey="columns" fill="#8b5cf6"/></BarChart></ResponsiveContainer></div>
              <div className="panel"><div className="panel-heading"><div><h2>Query outcomes</h2><p>{metrics?.scope ?? "No metrics loaded"}</p></div></div>
              <ResponsiveContainer width="100%" height={260}><BarChart data={metrics ? [{name:"Success",count:metrics.successful},{name:"Failed",count:metrics.queries-metrics.successful}] : []}><XAxis dataKey="name"/><YAxis allowDecimals={false}/><Tooltip/><Bar dataKey="count" fill="#60a5fa"/></BarChart></ResponsiveContainer></div>
            </section>
            <div className="panel"><h2>Recent query activity</h2>{!metrics?.recent.length && <p>No recorded queries in this server session.</p>}{metrics?.recent.slice().reverse().map((e,i)=><div className="activity-item" key={i}><span>{new Date(e.time).toLocaleString()}</span><span>{e.success?"Success":"Failed"} · {e.ms} ms</span></div>)}</div>
            <button className="primary-button" onClick={()=>setActiveNav("AI Workspace")}><Plus size={18}/> New AI Query</button>
          </div>
        ) : activeNav === "AI Workspace" ? (
          <div className="chat-page">
            <div className="chat-heading">
              <div className="eyebrow"><Sparkles size={14} /> YOUR AI DATA ASSISTANT</div>
              <h1>Ask your data <span>anything.</span></h1>
              <p>Turn natural language into SQL queries and discover insights in seconds.</p>
            </div>
            <div className="chat-workspace">
              <div className="chat-toolbar"><div className="connection-indicator"><span /> PostgreSQL <ChevronDown size={14} /></div><button className="icon-button" title="Query history"><Clock size={17} /></button></div>
              <div className="chat-messages">
                {messages.length === 0 ? (
                  <div className="chat-empty">
                    <div className="chat-orb"><Sparkles size={28} /></div>
                    <h2>Let's explore your data</h2>
                    <p>Ask a question in plain English. I'll help you turn it into a SQL query.</p>
                    <div className="suggestion-list">{suggestions.map((s) => <button key={s} onClick={() => setQuestion(s)}><Sparkles size={15} /><span>{s}</span><ArrowUpRight size={15} /></button>)}</div>
                  </div>
                ) : (
                  <div className="message-list">
 {messages.map((m, i) => (
  <div className={`message ${m.role}`} key={i}>
    <div className="message-avatar">
      {m.role === "ai" ? <Sparkles size={16} /> : "U"}
    </div>

    <div className="message-body">
      <span className="message-author">
        {m.role === "ai" ? "DataPilot AI" : "You"}
      </span>

      <p>{m.text}</p>
      {m.explanation && (
  <div className="explanation-panel">
    <strong>AI Explanation</strong>
    <p>{m.explanation}</p>
  </div>
)}

      {m.sql && (
        <div className="sql-panel">
          <strong>Generated SQL</strong>
          <pre>
            <code>{m.sql}</code>
          </pre>
        </div>
      )}

      {m.results && m.results.length > 0 && (
        <div className="results-panel">
          <strong>Results ({m.rowCount ?? m.results.length} rows)</strong>
          {m.results.some(
  (row) =>
    typeof row.name === "string" &&
    typeof row.salary === "string" &&
    row.salary.trim() !== "" &&
    Number.isFinite(Number(row.salary))
) && (
  <div className="results-chart">
    <h4>Salary by Employee</h4>

    <ResponsiveContainer width="100%" height={280}>
      <BarChart
        data={m.results
          .filter(
            (row) =>
              typeof row.name === "string" &&
              row.salary !== null &&
              row.salary !== undefined &&
              String(row.salary).trim() !== "" &&
              Number.isFinite(Number(row.salary))
          )
          .map((row) => ({
            name: String(row.name),
            salary: Number(row.salary),
          }))}
      >
        <CartesianGrid strokeDasharray="3 3" />
        <XAxis dataKey="name" />
        <YAxis />
        <Tooltip />
        <Bar dataKey="salary" fill="#60a5fa" radius={[5, 5, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  </div>
)}

          <div className="results-table-wrapper">
            <table>
              <thead>
                <tr>
                  {Object.keys(m.results[0]).map((column) => (
                    <th key={column}>{column}</th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {m.results.map((row, rowIndex) => (
                  <tr key={rowIndex}>
                    {Object.keys(m.results![0]).map((column) => (
                      <td key={column}>
                        {String(row[column] ?? "")}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  </div>
))}                 </div>
                )}
              </div>
              <div className="composer-wrap">
                <div className="composer"><textarea value={question} onChange={(e) => setQuestion(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); } }} placeholder="Ask a question about your database..." rows={2} /><div className="composer-bottom"><div className="composer-tools"><button title="Attach file" onClick={() => alert("File upload will be added later.")}><Paperclip size={17} /></button><button title="Voice input" onClick={() => alert("Voice input will be added later.")}><Mic size={17} /></button><span>AI-powered SQL generation</span></div><button className="send-button" onClick={sendMessage} disabled={!question.trim() || pending}><Send size={16} /> <span>Ask AI</span></button></div></div>
                <p className="composer-disclaimer">AI can make mistakes. Queries run automatically with read-only restrictions.</p>
              </div>
            </div>
          </div>
        ) : activeNav === "Data Sources" ? (
          <div className="page-content simple-page"><div className="eyebrow">CONNECTIONS</div><h1>Data <span>Sources</span></h1>
            <div className="panel source-card"><div className="source-logo"><Database size={24}/></div><div className="source-details"><h2>{schema?.database ?? "PostgreSQL"}</h2><p>{schema ? "Connected · read-only · public schema" : "Connection not verified"}</p></div><button className="secondary-button" disabled={loading} onClick={()=>void refresh(true)}>Refresh schema</button></div>
            {dashboardError && <p role="alert">{dashboardError}</p>}
            <div className="search-box"><Search size={16}/><input value={tableFilter} onChange={e=>setTableFilter(e.target.value)} placeholder="Filter tables"/></div>
            {Object.entries(schema?.tables ?? {}).filter(([name])=>name.toLowerCase().includes(tableFilter.toLowerCase())).map(([name,cols])=><div className="panel" key={name}><h2>{name}</h2><div className="results-table-wrapper"><table><thead><tr><th>Column</th><th>Type</th><th>Keys</th></tr></thead><tbody>{cols.map(c=><tr key={c.name}><td>{c.name}</td><td>{c.type}</td><td>{schema?.keys.filter(k=>k.table===name&&k.column===c.name).map(k=>k.kind==="p"?"PK":"FK → "+k.target_table+"."+k.target_column).join(", ")}</td></tr>)}</tbody></table></div></div>)}
            {schema && !Object.keys(schema.tables).length && <p>No permitted tables found. Check the database role and AI_ALLOWED_TABLES.</p>}
          </div>
        ) : (
          <div className="page-content simple-page"><div className="eyebrow"><Settings size={14} /> PREFERENCES</div><h1>Workspace <span>Settings</span></h1><p className="page-subtitle">Your settings and preferences will be available here.</p><div className="panel settings-card"><h2>DataPilot AI</h2><p>Frontend prototype · React + TypeScript</p><p>Backend: FastAPI · Database: PostgreSQL · AI: Gemini</p></div></div>
        )}
        <footer className="footer"><span>© 2026 DataPilot AI</span><span>Built for smarter data decisions <Sparkles size={13} /></span></footer>
      </main>
    </div>
  );
}

export default App;