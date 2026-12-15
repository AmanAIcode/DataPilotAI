import { useState, useEffect, useRef } from "react";

import {
  LayoutDashboard,
  RefreshCw,
  Copy,
  Table2,
  KeyRound,
  Network,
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
import {UniversalSources} from "./UniversalSources";
import {SecurityDashboard} from "./SecurityDashboard";
import {AdvancedTools} from "./AdvancedTools";
import {LocalVoice} from "./LocalVoice";
import {Intelligence} from "./Intelligence";
import {formatCell} from "./format";
import {VoiceInput,AgentEvidence,type AgentStep} from "./AgentTools";
import {AuthGate,apiFetch,ProfileSettings,type User} from "./Auth";
import { DeveloperResponse, SqlCode } from "./DeveloperResponse";
import { ResultTools, HistoryPanel, PreviewPanel, Relationships } from "./WorkspaceTools";

const API = (import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/$/, "");
type Schema = {database:string; tables:Record<string,{name:string;type:string}[]>; keys:{table:string;column:string;kind:string;target_table:string|null;target_column:string|null}[]};
type Metrics = {queries:number;successful:number;average_ms:number|null;recent:{success:boolean;ms:number;time:string}[];scope:string};
const suggestions = ["Show all employees", "Which department has the most employees?", "Find the average salary by department"];

function App(){return <AuthGate api={API}>{(user,logout,update)=><Workspace key={user.id} user={user} logout={logout} update={update}/>}</AuthGate>}
function Workspace({user,logout,update}:{user:User;logout:()=>void;update:(u:User)=>void}) {
  const [activeNav, setActiveNav] = useState("Overview");
  const [source,setSource]=useState("demo");
  const [sourceOptions,setSourceOptions]=useState<{id:string;name:string}[]>([]);
  const [sourceError,setSourceError]=useState("");
  const [sourceReload,setSourceReload]=useState(0);
  useEffect(()=>{if(activeNav!=="AI Workspace")return;let live=true;setSourceError("");Promise.allSettled([["/sources/list","postgres"],["/intelligence/datasets","file"],["/sources/documents","document"]].map(async ([path,kind])=>{const r=await apiFetch(API+path);if(!r.ok)throw Error(kind+" ("+r.status+")");return (await r.json() as {id:string;name:string}[]).filter(x=>x.id!=="demo").map(x=>({id:kind+":"+x.id,name:x.name}))})).then(results=>{if(!live)return;setSourceOptions(results.flatMap(x=>x.status==="fulfilled"?x.value:[]));setSourceError(results.flatMap(x=>x.status==="rejected"?[String(x.reason)]:[]).join("; "))});return()=>{live=false}},[activeNav,sourceReload]);
  const [schema, setSchema] = useState<Schema | null>(null);
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [dashboardError, setDashboardError] = useState("");
  const [tableFilter, setTableFilter] = useState("");
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState("");
  const [outcome, setOutcome] = useState("all");
  const [expanded, setExpanded] = useState<Record<string,boolean>>({});
  const busy = useRef(false);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 3500);
    return () => window.clearTimeout(timer);
  }, [notice]);
  async function refresh(force = false) {
    if (busy.current) return;
    busy.current = true;
    setLoading(true);
    setDashboardError("");
    try {
      const [s,m] = await Promise.all([apiFetch(API+"/schema?refresh="+force),apiFetch(API+"/metrics")]);
      if (!s.ok || !m.ok) throw new Error("Could not load live database metadata.");
      setSchema(await s.json()); setMetrics(await m.json());
      if (force) setNotice("Schema and metrics refreshed successfully.");
    } catch (e) { setSchema(null); setMetrics(null); setDashboardError(e instanceof Error ? e.message : "Connection failed"); }
    finally { busy.current = false; setLoading(false); }
  }
  useEffect(() => { void refresh(); }, []);
  type Message={steps?:AgentStep[];translation?:string;role:"user"|"ai";text:string;sql?:string;results?:Record<string,unknown>[];rowCount?:number;explanation?:string;developer?:boolean};
  type Mode="analytics"|"developer"|"agent";
  const [mode,setMode]=useState<Mode>("analytics");
  const developerMode=mode==="developer";
  const [currency,setCurrency]=useState(()=>localStorage.getItem("datapilot-currency-"+user.id)||"auto");
  const [language,setLanguage]=useState<"auto"|"hi"|"en">("auto");
  const [drafts,setDrafts]=useState<Record<Mode,string>>({analytics:"",developer:"",agent:""});
  const question=drafts[mode];
  const voiceBase=useRef("");
  const [voiceSession,setVoiceSession]=useState(0);
  const [voiceEngine,setVoiceEngine]=useState(()=>localStorage.getItem("datapilot-voice-engine")||"browser");
  const [focusChat,setFocusChat]=useState(false);
  const composerRef=useRef<HTMLTextAreaElement>(null);
  useEffect(()=>{const el=composerRef.current;if(el){el.style.setProperty("--draft-height","36px");el.style.setProperty("--draft-height",Math.min(120,Math.max(36,el.scrollHeight))+"px")}},[question,activeNav]);
  const chatScroll=useRef<HTMLDivElement>(null);
  const setQuestion=(value:string)=>setDrafts(prev=>({...prev,[mode]:value}));
  const [historyOpen,setHistoryOpen]=useState(false);
  const [previewTable,setPreviewTable]=useState("");
  const [pendingModes,setPendingModes]=useState<Record<Mode,boolean>>({analytics:false,developer:false,agent:false});
  const pending=pendingModes[mode];
  const inFlight=useRef<Record<Mode,boolean>>({analytics:false,developer:false,agent:false});
  const [mobileMenu,setMobileMenu]=useState(false);
  const [chats,setChats]=useState<Record<Mode,Message[]>>({analytics:[],developer:[],agent:[]});
  const [restoring,setRestoring]=useState(true);
  const [restoreError,setRestoreError]=useState("");
  const [privateChats,setPrivateChats]=useState<Record<string,Message[]>>({});
  const sourceKey=source+":"+mode;
  const [sourceRestoring,setSourceRestoring]=useState(false);
  const [sourceHistoryError,setSourceHistoryError]=useState("");
  useEffect(()=>{if(source==="demo"){setSourceRestoring(false);setSourceHistoryError("");return}let live=true;setSourceRestoring(true);setSourceHistoryError("");const [kind,id]=source.split(":");apiFetch(API+"/sources/history?"+new URLSearchParams({kind,source:id,mode})).then(async r=>{if(!r.ok)throw Error("Source history unavailable");const entries=await r.json() as {your_question:string;answer?:string;sql?:string;results?:Record<string,unknown>[];steps?:AgentStep[];translation?:string}[];if(live)setPrivateChats(prev=>({...prev,[sourceKey]:entries.flatMap(e=>[{role:"user" as const,text:e.your_question},{role:"ai" as const,text:e.answer??"Query completed successfully.",developer:true,sql:e.sql,results:e.results,rowCount:e.results?.length,steps:e.steps,translation:e.translation}])}))}).catch(()=>{if(live)setSourceHistoryError("Could not load source history. Refresh to retry.")}).finally(()=>{if(live)setSourceRestoring(false)});return()=>{live=false}},[source,mode]);
  const messages=source==="demo"?chats[mode]:(privateChats[sourceKey]||[]);
  useEffect(()=>{const el=chatScroll.current;if(!el)return;const scroll=()=>{el.scrollTop=el.scrollHeight};scroll();const frame=requestAnimationFrame(scroll);return()=>cancelAnimationFrame(frame)},[messages,mode,activeNav,restoring]);
  const setMessages=(fn:(prev:Message[])=>Message[])=>source==="demo"?setChats(prev=>({...prev,[mode]:fn(prev[mode])})):setPrivateChats(prev=>({...prev,[sourceKey]:fn(prev[sourceKey]||[])}));
  useEffect(()=>{
    let live=true;
    type Saved={steps?:AgentStep[];translation?:string;your_question:string;answer?:string;generated_sql?:string;results?:Record<string,unknown>[];row_count?:number;explanation?:string};
    async function restore(){
      try{
        const pairs=await Promise.all((["analytics","developer","agent"] as const).map(async m=>{
          const response=await apiFetch(API+"/history?mode="+m);
          if(!response.ok)throw Error("Saved conversations unavailable");
          const entries:Saved[]=await response.json();
          const restored:Message[]=entries.slice().reverse().flatMap(e=>[{role:"user",text:e.your_question},{role:"ai",text:m!=="analytics"?e.answer??"":"Query completed successfully.",developer:m!=="analytics",steps:e.steps,translation:e.translation,sql:e.generated_sql,results:e.results,rowCount:e.row_count,explanation:e.explanation}]);
          return [m,restored] as const;
        }));
        if(live)setChats({analytics:pairs[0][1],developer:pairs[1][1],agent:pairs[2][1]});
      }catch{if(live)setRestoreError("Saved conversations could not be restored. Refresh to retry.");}
      finally{if(live)setRestoring(false);}
    }
    void restore();return()=>{live=false};
  },[]);
 
const sendMessage = async () => {
  const text = question.trim();
  if (!text || restoring || sourceRestoring || sourceHistoryError || inFlight.current[mode]) return;
  inFlight.current[mode]=true;
  setPendingModes(prev=>({...prev,[mode]:true}));

  setMessages((prev) => [
    ...prev,
    { role: "user", text },
    { role: "ai", text: "Thinking..." },
  ]);

  setQuestion("");
  setActiveNav("AI Workspace");

  try {
    const response = await apiFetch(
      API + (source!=="demo"?"/sources/ask":mode==="agent"?"/agent":developerMode ? "/developer" : "/ask-and-execute"),
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ question: text, language, currency, mode, kind:source.split(":")[0],source:source.split(":")[1] }),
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
        text: data.answer ?? "Query completed successfully.",
        developer: source!=="demo" || mode!=="analytics",steps:data.steps,translation:data.translation,
        sql: data.generated_sql ?? data.sql,
        results: data.results,
        rowCount: data.row_count ?? data.results?.length,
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
    inFlight.current[mode]=false;
    setPendingModes(prev=>({...prev,[mode]:false}));
    void refresh();
  }
};

  const navigation = [
    { label: "Overview", icon: LayoutDashboard },
    { label: "AI Workspace", icon: MessageSquare },
    { label: "Data Sources", icon: Database },
    { label: "Analytics", icon: BarChart3 },
    { label: "Intelligence", icon: Sparkles },
    { label: "SQL & Voice Lab", icon: Zap },
    { label: "Security & Audit", icon: Settings },
  ];

  return (
    <div className={"app-shell"+(activeNav==="AI Workspace"?" chat-active"+(focusChat?" focus-chat":""):"")} onClickCapture={event => {
      const button = (event.target as HTMLElement).closest("button");
      if (!button || button.disabled || button.classList.contains("mobile-overlay") || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const rect = button.getBoundingClientRect();
      const ripple = document.createElement("span");
      ripple.className = "click-ripple";
      const size = Math.max(rect.width, rect.height) * 2;
      ripple.style.width = ripple.style.height = size + "px";
      ripple.style.left = (event.detail ? event.clientX - rect.left : rect.width/2) - size/2 + "px";
      ripple.style.top = (event.detail ? event.clientY - rect.top : rect.height/2) - size/2 + "px";
      button.appendChild(ripple);
      window.setTimeout(() => ripple.remove(), 650);
    }}>
      {notice && <div className="toast" role="status">{notice}</div>}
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
            <strong>{user.workspace}</strong>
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
              <strong>{user.name}</strong>
              <small>{user.email}</small>
            </div>
            <button className="secondary-button" onClick={logout}>Logout</button>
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
          <div className="page-content premium-page" key={activeNav}>
            <section className="welcome-row"><div><div className="eyebrow">LIVE DATABASE INTELLIGENCE</div><h1>{activeNav === "Overview" ? "Workspace Overview" : "Query Analytics"}</h1><p className="page-subtitle">Real metadata and current server activity.</p></div><button className="primary-button" disabled={loading} onClick={() => void refresh(true)}><RefreshCw size={16} className={loading ? "spinning" : ""}/>{loading ? "Refreshing..." : "Refresh"}</button></section>
            {dashboardError && <p role="alert">{dashboardError}</p>}
            <section className="stats-grid">
              {[
                ["Accessible tables",schema ? Object.keys(schema.tables).length : "—"],
                ["Accessible columns",schema ? Object.values(schema.tables).reduce((n,c)=>n+c.length,0) : "—"],
                ["Query requests",metrics?.queries ?? "—"],
                ["Average response",metrics?.average_ms == null ? "—" : (metrics.average_ms/1000).toFixed(2)+" s"]
              ].map(([label,value],i)=>{const Icon=[Database,Table2,MessageSquare,Zap][i];return <div className="stat-card premium-stat" key={label}><div className="stat-top">{label}<span className={"stat-icon "+["purple","blue","green","orange"][i]}><Icon size={19}/></span></div><div className="stat-value" key={String(value)}>{value}</div><div className="stat-bottom">{i<2?"Live schema":"Current server session"}</div></div>})}
            </section>
            <section className="charts-grid">
              <div className="panel"><div className="panel-heading"><div><h2>Database structure</h2><p>Columns per permitted table</p></div></div>
              <ResponsiveContainer width="100%" height={260}><BarChart data={Object.entries(schema?.tables ?? {}).map(([name,c])=>({name,columns:c.length}))}><CartesianGrid strokeDasharray="3 3" stroke="#30364b"/><XAxis dataKey="name" tick={{fill:"#aab2cc",fontSize:12}}/><YAxis allowDecimals={false} tick={{fill:"#aab2cc",fontSize:12}}/><Tooltip contentStyle={{background:"#171d30",border:"1px solid #39415c",borderRadius:10,color:"#fff"}}/><Bar dataKey="columns" fill="#8b5cf6" radius={[6,6,0,0]}/></BarChart></ResponsiveContainer></div>
              <div className="panel"><div className="panel-heading"><div><h2>Query outcomes</h2><p>{metrics?.scope ?? "No metrics loaded"}</p></div></div>
              <ResponsiveContainer width="100%" height={260}><BarChart data={metrics ? [{name:"Success",count:metrics.successful},{name:"Failed",count:metrics.queries-metrics.successful}] : []}><XAxis dataKey="name" tick={{fill:"#aab2cc",fontSize:12}}/><YAxis allowDecimals={false} tick={{fill:"#aab2cc",fontSize:12}}/><Tooltip contentStyle={{background:"#171d30",border:"1px solid #39415c",borderRadius:10,color:"#fff"}}/><Bar dataKey="count" fill="#60a5fa" radius={[6,6,0,0]}/></BarChart></ResponsiveContainer></div>
            </section>
            <div className="panel activity-premium"><div className="panel-heading"><h2>Recent query activity</h2><select aria-label="Filter query outcomes" value={outcome} onChange={e=>setOutcome(e.target.value)}><option value="all">All outcomes</option><option value="success">Successful</option><option value="failed">Failed</option></select></div>{!metrics?.recent.length && <p>No recorded queries in this server session.</p>}{metrics?.recent.filter(e=>outcome==="all" || e.success===(outcome==="success")).slice().reverse().map((e,i)=><div className="activity-item" key={i}><span>{new Date(e.time).toLocaleString()}</span><span className={e.success?"outcome-success":"outcome-failed"}>{e.success?"Success":"Failed"} · {e.ms} ms</span></div>)}</div>
            <button className="primary-button" onClick={()=>setActiveNav("AI Workspace")}><Plus size={18}/> New AI Query</button>
          </div>
        ) : activeNav === "AI Workspace" ? (
          <div className="chat-page premium-page">
            <div className={"chat-heading"+(messages.length?" compact-heading":"")}>
              <div className="eyebrow"><Sparkles size={14} /> YOUR AI DATA ASSISTANT</div>
              <h1>Ask your data <span>anything.</span></h1>
              <p>Turn natural language into SQL queries and discover insights in seconds.</p>
            </div>
            <div className="mode-switch"><button className={mode==="analytics"?"selected":""} disabled={Object.values(pendingModes).some(Boolean)} onClick={()=>{setMode("analytics");setHistoryOpen(false)}}>Analytics Mode</button><button className={developerMode?"selected":""} disabled={Object.values(pendingModes).some(Boolean)} onClick={()=>{setMode("developer");setHistoryOpen(false)}}>SQL Developer Mode</button><button className={mode==="agent"?"selected":""} disabled={Object.values(pendingModes).some(Boolean)} onClick={()=>{setMode("agent");setHistoryOpen(false)}}>Agent Mode</button></div>{mode==="agent"&&<p className="page-subtitle">Plan up to four read-only queries and analyze evidence. AI synthesis requires result-sharing opt-in.</p>}{developerMode && <p className="page-subtitle">Generate and review SQL only. Statements are never executed in this mode.</p>}<div className="chat-workspace">
              <div className="chat-toolbar"><select aria-label="Active data source" className="workspace-source-select" value={source} disabled={Object.values(pendingModes).some(Boolean)} onChange={e=>{setSource(e.target.value);setHistoryOpen(false)}}><option value="demo">Demo PostgreSQL</option>{sourceOptions.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}{source!=="demo"&&!sourceOptions.some(s=>s.id===source)&&<option value={source}>{source}</option>}</select>{sourceError&&<span role="alert">Source loading failed: {sourceError} <button className="secondary-button" onClick={()=>setSourceReload(n=>n+1)}>Retry</button></span>}<button className="secondary-button focus-toggle" onClick={()=>setFocusChat(v=>!v)}>{focusChat?"Exit focus":"Expand chat"}</button><button className="icon-button" title="Query history" aria-label="Query history" disabled={source!=="demo"} onClick={()=>setHistoryOpen(true)}><Clock size={17} /></button></div>
              <div className="chat-messages" key={mode} ref={chatScroll}>
                {restoreError&&<p role="alert">{restoreError}</p>}{sourceHistoryError&&<p role="alert">{sourceHistoryError}</p>}{sourceRestoring&&<p>Loading source conversation…</p>}
                {restoring&&<p role="status">Restoring saved conversations…</p>}
                {messages.length === 0 ? (
                  <div className="chat-empty">
                    <div className="chat-orb"><Sparkles size={28} /></div>
                    <h2>Let's explore your data</h2>
                    <p>Ask a question in plain English. I'll help you turn it into a SQL query.</p>
                    <div className="suggestion-list">{(source!=="demo"?["Summarize this data source","What information is available?"]:schema && Object.keys(schema.tables).length ? Object.keys(schema.tables).slice(0,5).map(t=>"Show the first 10 records from "+t) : suggestions).map((s) => <button key={s} onClick={() => setQuestion(s)}><Sparkles size={15} /><span>{s}</span><ArrowUpRight size={15} /></button>)}</div>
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

      {m.developer ? <DeveloperResponse text={m.text}/> : <p>{m.text}{m.text==="Thinking..." && <span className="thinking-dots" aria-hidden="true"> • • •</span>}</p>}
      {m.translation&&<p>English intent: {m.translation}</p>}{m.steps&&<AgentEvidence steps={m.steps} currency={currency}/>}
      {m.explanation && (
  <div className="explanation-panel">
    <strong>AI Explanation</strong>
    <p>{m.explanation}</p>
  </div>
)}

      {m.sql && (
        <div className="sql-panel">
          <div className="sql-heading"><strong>Generated SQL</strong><button className="secondary-button" onClick={async()=>{try{await navigator.clipboard.writeText(m.sql ?? "");setNotice("SQL copied to clipboard.");}catch{setNotice("Clipboard unavailable. Select and copy the SQL manually.");}}}><Copy size={14}/> Copy SQL</button></div>
          <pre>
            <SqlCode code={m.sql}/>
          </pre>
        </div>
      )}

      {m.results && m.results.length > 0 && (
        <div className="results-panel">
          <strong>Results ({m.rowCount ?? m.results.length} rows)</strong>
          <ResultTools rows={m.results} currency={currency}/>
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
                        {formatCell(column,row[column],currency)}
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
                <div className="composer"><textarea ref={composerRef} aria-label="Ask AI question" value={question} onChange={(e) => {setVoiceSession(s=>s+1);setQuestion(e.target.value)}} maxLength={1000} placeholder={source.startsWith("document:")?"Ask about your document...":source.startsWith("file:")?"Ask about your spreadsheet...":"Ask a question about your database..."} rows={2} /><div className="composer-bottom"><div className="composer-tools"><button title="Attach file" onClick={() => alert("File upload will be added later.")}><Paperclip size={17} /></button><select aria-label="Voice engine" value={voiceEngine} onChange={e=>{setVoiceEngine(e.target.value);localStorage.setItem("datapilot-voice-engine",e.target.value);setVoiceSession(s=>s+1)}}><option value="browser">Live voice</option><option value="local">Local Whisper</option></select>{voiceEngine==="browser"?<VoiceInput key={mode+":"+voiceSession} onBegin={()=>{voiceBase.current=question}} onPreview={t=>setDrafts(prev=>({...prev,[mode]:(voiceBase.current+" "+t).trimStart().slice(0,1000)}))}/>:<LocalVoice key={"local:"+mode+":"+voiceSession} api={API} onText={t=>setDrafts(prev=>({...prev,[mode]:(prev[mode]+" "+t).trim().slice(0,1000)}))}/>}<select aria-label="Response language" value={language} onChange={e=>setLanguage(e.target.value as typeof language)}><option value="auto">Reply: Auto</option><option value="hi">Reply: Hindi</option><option value="en">Reply: English</option></select><span>{mode==="agent"?"Try: Forecast revenue for next 6 months (demo)":"AI-powered SQL generation"}</span></div><button className="send-button" onClick={()=>{setVoiceSession(s=>s+1);void sendMessage()}} disabled={!question.trim() || pending || restoring || sourceRestoring || !!sourceHistoryError}><Send size={16} /> <span>{pending ? "Processing..." : developerMode ? "Generate SQL" : "Ask AI"}</span></button></div></div>
                <p className="composer-disclaimer">{developerMode ? "AI-generated SQL is not validated or executed. Review before running manually." : "AI can make mistakes. Queries run automatically with read-only restrictions."}</p>
              </div>
            </div>
          </div>
        ) : activeNav === "Security & Audit" ? <SecurityDashboard api={API} user={user}/> : activeNav === "SQL & Voice Lab" ? <AdvancedTools api={API} onUse={value=>{setQuestion(value);setActiveNav("AI Workspace")}}/> : activeNav === "Intelligence" ? <Intelligence api={API}/> : activeNav === "Data Sources" ? (
          <div className="page-content simple-page premium-page">
            <UniversalSources api={API} onOpen={s=>{if(Object.values(pendingModes).some(Boolean)){setNotice("Wait for the current query to finish.");return}setSource(s);setHistoryOpen(false);setActiveNav("AI Workspace")}}/>
            <section className="welcome-row"><div><div className="eyebrow">DATABASE INTELLIGENCE</div><h1>Data <span>Sources</span></h1><p className="page-subtitle">Explore your live PostgreSQL schema and relationships.</p></div><button className="primary-button" disabled={loading} onClick={()=>void refresh(true)}><RefreshCw size={16} className={loading?"spinning":""}/>{loading?"Refreshing...":"Refresh schema"}</button></section>
            {dashboardError && <p role="alert" className="error-banner">{dashboardError}</p>}
            <div className="panel source-hero"><div className="source-card"><div className="source-logo"><Database size={26}/></div><div className="source-details"><h2>{schema?.database ?? "PostgreSQL"}</h2><p>PostgreSQL · public schema · read-only</p></div><span className={schema?"connection-pill":"connection-pill offline"}>{schema?"● Connected":"Not verified"}</span></div>
            <div className="source-summary">{[["Tables",schema?Object.keys(schema.tables).length:"—"],["Columns",schema?Object.values(schema.tables).reduce((n,c)=>n+c.length,0):"—"],["Foreign key columns",schema?schema.keys.filter(k=>k.kind==="f").length:"—"]].map(([label,value])=><div key={label}><small>{label}</small><strong>{value}</strong></div>)}</div></div>
            <div className="explorer-heading"><div><h2>Schema explorer</h2><p>Expand a table to inspect its columns and keys.</p></div><div className="search-box schema-search"><Search size={16}/><input aria-label="Filter tables" value={tableFilter} onChange={e=>setTableFilter(e.target.value)} placeholder="Filter tables"/></div></div>
            {loading && !schema && <div className="schema-skeleton" role="status">Loading database schema...</div>}
            <div className="schema-grid">{Object.entries(schema?.tables ?? {}).filter(([name])=>name.toLowerCase().includes(tableFilter.toLowerCase())).map(([name,cols])=><div className="panel schema-table" key={name}><div className="preview-action"><button className="secondary-button" onClick={()=>setPreviewTable(name)}>Preview records</button></div><button className="schema-toggle" aria-expanded={expanded[name]!==false} onClick={()=>setExpanded(old=>({...old,[name]:old[name]===false}))}><span className="stat-icon purple"><Table2 size={18}/></span><strong>{name}</strong><small>{cols.length} columns</small><ChevronDown size={17} className={expanded[name]===false?"collapsed":""}/></button>{expanded[name]!==false && <div className="results-table-wrapper schema-body"><table><thead><tr><th>Column name</th><th>Data type</th><th>Key</th></tr></thead><tbody>{cols.map(c=><tr key={c.name}><td>{c.name}</td><td><span className="type-chip">{c.type}</span></td><td>{schema?.keys.filter(k=>k.table===name&&k.column===c.name).map((k,i)=><span className="key-chip" key={i}><KeyRound size={12}/>{k.kind==="p"?"PK":"FK → "+k.target_table+"."+k.target_column}</span>)}</td></tr>)}</tbody></table></div>}</div>)}</div>
            {schema && !Object.keys(schema.tables).length && <p>No permitted tables found.</p>}
            {schema && <Relationships schema={schema}/>}{schema && <div className="panel relationship-panel"><div className="panel-heading"><h2><Network size={18}/> Declared relationships</h2></div>{schema.keys.filter(k=>k.kind==="f").length ? schema.keys.filter(k=>k.kind==="f").map((k,i)=><div className="relation-row" key={i}><code>{k.table}.{k.column}</code><span>→</span><code>{k.target_table}.{k.target_column}</code></div>):<p>No foreign keys discovered among permitted tables.</p>}</div>}
          </div>
        ) : (
          <div className="page-content simple-page"><div className="eyebrow"><Settings size={14} /> PREFERENCES</div><h1>Workspace <span>Settings</span></h1><p className="page-subtitle">Manage your personal account.</p><ProfileSettings api={API} user={user} update={update}/><div className="panel settings-card"><h2>Source currency</h2><p>Declare the currency of monetary values in your database. No exchange-rate conversion is performed.</p><select aria-label="Source currency" value={currency} onChange={e=>{setCurrency(e.target.value);localStorage.setItem("datapilot-currency-"+user.id,e.target.value)}}><option value="auto">Unknown / use explicit column currency</option><option value="INR">INR (₹)</option><option value="USD">USD ($)</option></select></div><div className="panel settings-card"><h2>DataPilot AI</h2><p>Frontend prototype · React + TypeScript</p><p>Backend: FastAPI · Database: PostgreSQL · AI: Gemini</p></div></div>
        )}
        <footer className="footer"><span>© 2026 DataPilot AI</span><span>Built for smarter data decisions <Sparkles size={13} /></span></footer>
      </main>
      {historyOpen && <HistoryPanel currency={currency} key={mode} mode={mode} api={API} onClose={()=>setHistoryOpen(false)} onReuse={q=>{setQuestion(q);setHistoryOpen(false);setActiveNav("AI Workspace");}}/>}
      {previewTable && <PreviewPanel currency={currency} api={API} table={previewTable} onClose={()=>setPreviewTable("")}/>}
    </div>
  );
}

export default App;