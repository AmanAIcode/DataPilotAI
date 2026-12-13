import { useState } from "react";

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
  ArrowDownRight,
  Sparkles,
  Send,
  Paperclip,
  Mic,
  ChevronDown,
  Clock,
  Table2,
  Zap,
  Menu,
  X,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
} from "recharts";
import "./index.css";

const revenueData = [
  { month: "May", revenue: 18000 },
  { month: "Jun", revenue: 24000 },
  { month: "Jul", revenue: 21000 },
  { month: "Aug", revenue: 32000 },
  { month: "Sep", revenue: 29000 },
  { month: "Oct", revenue: 42000 },
  { month: "Nov", revenue: 38000 },
  { month: "Dec", revenue: 51000 },
];

const queryData = [
  { day: "Mon", queries: 34 },
  { day: "Tue", queries: 48 },
  { day: "Wed", queries: 39 },
  { day: "Thu", queries: 63 },
  { day: "Fri", queries: 52 },
  { day: "Sat", queries: 76 },
  { day: "Sun", queries: 68 },
];

const suggestions = [
  "Show monthly revenue trends",
  "Which department has the most employees?",
  "Find the top 5 customers by spending",
];

function App() {
  const [activeNav, setActiveNav] = useState("Overview");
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
            <section className="welcome-row">
              <div>
                <div className="eyebrow"><span className="live-dot" /> YOUR DATA, SIMPLIFIED</div>
                <h1>Good morning, <span>Data Explorer.</span></h1>
                <p className="page-subtitle">Here's what's happening with your data today.</p>
              </div>
              <button className="primary-button" onClick={() => setActiveNav("AI Workspace")}>
                <Plus size={18} /> New AI Query
              </button>
            </section>

            <section className="stats-grid">
              <div className="stat-card">
                <div className="stat-top"><span>Total Revenue</span><span className="stat-icon purple"><BarChart3 size={18} /></span></div>
                <div className="stat-value">₹8,42,650</div>
                <div className="stat-bottom"><span className="trend positive"><ArrowUpRight size={15} /> 12.8%</span><span>vs. last month</span></div>
                <div className="stat-sparkline spark-one"><span /><span /><span /><span /><span /><span /><span /></div>
              </div>
              <div className="stat-card">
                <div className="stat-top"><span>Total Queries</span><span className="stat-icon blue"><MessageSquare size={18} /></span></div>
                <div className="stat-value">2,486</div>
                <div className="stat-bottom"><span className="trend positive"><ArrowUpRight size={15} /> 18.2%</span><span>vs. last month</span></div>
                <div className="stat-sparkline spark-two"><span /><span /><span /><span /><span /><span /><span /></div>
              </div>
              <div className="stat-card">
                <div className="stat-top"><span>Active Data Sources</span><span className="stat-icon green"><Database size={18} /></span></div>
                <div className="stat-value">08</div>
                <div className="stat-bottom"><span className="trend positive"><ArrowUpRight size={15} /> 2 new</span><span>this month</span></div>
                <div className="stat-sparkline spark-three"><span /><span /><span /><span /><span /><span /><span /></div>
              </div>
              <div className="stat-card">
                <div className="stat-top"><span>Avg. Response Time</span><span className="stat-icon orange"><Zap size={18} /></span></div>
                <div className="stat-value">1.24<span className="unit">s</span></div>
                <div className="stat-bottom"><span className="trend positive"><ArrowDownRight size={15} /> 8.4%</span><span>faster this month</span></div>
                <div className="stat-sparkline spark-four"><span /><span /><span /><span /><span /><span /><span /></div>
              </div>
            </section>

            <section className="charts-grid">
              <div className="panel revenue-panel">
                <div className="panel-heading">
                  <div><h2>Revenue Overview</h2><p>Track your business performance over time</p></div>
                  <button className="select-button">Last 8 months <ChevronDown size={15} /></button>
                </div>
                <div className="chart-legend"><span className="legend-dot" /> Revenue <span className="legend-note">· Sample data</span></div>
                <div className="revenue-chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={revenueData} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
                      <defs><linearGradient id="revenueGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#8b5cf6" stopOpacity={0.28} /><stop offset="95%" stopColor="#8b5cf6" stopOpacity={0.01} /></linearGradient></defs>
                      <CartesianGrid stroke="#24263a" strokeDasharray="4 5" vertical={false} />
                      <XAxis dataKey="month" tick={{ fill: "#85879d", fontSize: 11 }} axisLine={false} tickLine={false} dy={10} />
                      <YAxis tick={{ fill: "#85879d", fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => `${v / 1000}k`} width={34} />
                      <Tooltip contentStyle={{ background: "#171827", border: "1px solid #34364c", borderRadius: 10, color: "#fff" }} />
                      <Area type="monotone" dataKey="revenue" stroke="#9b7bff" strokeWidth={2.5} fill="url(#revenueGradient)" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="panel query-panel">
                <div className="panel-heading">
                  <div><h2>Query Activity</h2><p>AI queries processed this week</p></div>
                  <span className="mini-badge">This week</span>
                </div>
                <div className="query-total">380 <span>queries</span></div>
                <div className="query-chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={queryData} margin={{ top: 10, right: 0, left: -25, bottom: 0 }}>
                      <CartesianGrid stroke="#24263a" strokeDasharray="4 5" vertical={false} />
                      <XAxis dataKey="day" tick={{ fill: "#85879d", fontSize: 11 }} axisLine={false} tickLine={false} dy={8} />
                      <YAxis tick={{ fill: "#85879d", fontSize: 10 }} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={{ background: "#171827", border: "1px solid #34364c", borderRadius: 10, color: "#fff" }} />
                      <Bar dataKey="queries" fill="#6d5ce8" radius={[5, 5, 0, 0]} maxBarSize={27} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </section>

            <section className="bottom-grid">
              <div className="panel activity-panel">
                <div className="panel-heading"><div><h2>Recent Activity</h2><p>Your latest workspace activity</p></div><button className="text-button" onClick={() => setActiveNav("AI Workspace")}>View all <ArrowUpRight size={14} /></button></div>
                <div className="activity-list">
                  <div className="activity-item"><div className="activity-icon purple"><MessageSquare size={17} /></div><div className="activity-text"><strong>Revenue analysis generated</strong><span>AI Workspace · 2 minutes ago</span></div><span className="activity-status complete">Complete</span></div>
                  <div className="activity-item"><div className="activity-icon blue"><Database size={17} /></div><div className="activity-text"><strong>Database connection checked</strong><span>PostgreSQL · 18 minutes ago</span></div><span className="activity-status connected">Connected</span></div>
                  <div className="activity-item"><div className="activity-icon green"><Table2 size={17} /></div><div className="activity-text"><strong>Customer data explored</strong><span>AI Workspace · 1 hour ago</span></div><span className="activity-status complete">Complete</span></div>
                </div>
              </div>
              <div className="panel quick-panel">
                <div className="panel-heading"><div><h2>Quick Start</h2><p>What would you like to explore?</p></div></div>
                <div className="quick-links">
                  <button onClick={() => { setQuestion("Show monthly revenue trends"); setActiveNav("AI Workspace"); }}><span className="quick-icon purple"><BarChart3 size={17} /></span><span><strong>Analyze revenue</strong><small>Discover business trends</small></span><ArrowUpRight size={16} /></button>
                  <button onClick={() => { setQuestion("Show me the database tables"); setActiveNav("AI Workspace"); }}><span className="quick-icon blue"><Database size={17} /></span><span><strong>Explore database</strong><small>Understand your data</small></span><ArrowUpRight size={16} /></button>
                  <button onClick={() => setActiveNav("AI Workspace")}><span className="quick-icon green"><Sparkles size={17} /></span><span><strong>Ask AI anything</strong><small>Use natural language</small></span><ArrowUpRight size={16} /></button>
                </div>
              </div>
            </section>
            <div className="data-notice"><span className="notice-dot" /> Dashboard charts currently use sample data. Connect your database to see real insights.</div>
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
          <div className="page-content simple-page"><div className="eyebrow"><Database size={14} /> CONNECTIONS</div><h1>Data <span>Sources</span></h1><p className="page-subtitle">Manage the databases that power your insights.</p><div className="panel source-card"><div className="source-logo"><Database size={24} /></div><div className="source-details"><h2>PostgreSQL</h2><p>Connect your PostgreSQL database through the DataPilot AI backend.</p><span className="source-status"><span /> Backend connection configured separately</span></div><button className="secondary-button" onClick={() => alert("Database settings will be connected in a later step.")}>Configure</button></div></div>
        ) : (
          <div className="page-content simple-page"><div className="eyebrow"><Settings size={14} /> PREFERENCES</div><h1>Workspace <span>Settings</span></h1><p className="page-subtitle">Your settings and preferences will be available here.</p><div className="panel settings-card"><h2>DataPilot AI</h2><p>Frontend prototype · React + TypeScript</p><p>Backend: FastAPI · Database: PostgreSQL · AI: Gemini</p></div></div>
        )}
        <footer className="footer"><span>© 2026 DataPilot AI</span><span>Built for smarter data decisions <Sparkles size={13} /></span></footer>
      </main>
    </div>
  );
}

export default App;