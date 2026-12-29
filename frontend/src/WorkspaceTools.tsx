import {useState,useEffect} from "react";
import {Copy,Search,Star,Trash2,X,RotateCcw} from "lucide-react";
import {SqlCode,DeveloperResponse} from "./DeveloperResponse";
import {formatCell,prettyLabel} from "./format";
import {apiFetch} from "./api";
import {AgentEvidence,type AgentStep} from "./AgentTools";
import {ResponsiveContainer,BarChart,Bar,LineChart,Line,PieChart,Pie,Cell,ScatterChart,Scatter,XAxis,YAxis,Tooltip,CartesianGrid} from "recharts";
type Row=Record<string,unknown>;
type Entry={steps?:AgentStep[];translation?:string;id:string;created:number;favorite:boolean;your_question:string;generated_sql:string;results:Row[];explanation?:string;answer?:string};
function download(rows:Row[]){
 const cols=Object.keys(rows[0]??{});
 const cell=(v:unknown)=>{let s=String(v??"");if(/^[\s]*[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
 const csv=[cols.map(cell).join(","),...rows.map(r=>cols.map(k=>cell(r[k])).join(","))].join("\r\n");
 const url=URL.createObjectURL(new Blob(["\uFEFF",csv],{type:"text/csv;charset=utf-8"}));const link=document.createElement("a");link.href=url;link.download="datapilot-results.csv";link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function numeric(v:unknown){return (typeof v==="number"||typeof v==="string"&&v.trim()!=="")&&Number.isFinite(Number(v));}
export function ResultTools({rows,currency="auto"}:{rows:Row[];currency?:string}){
 const cols=Object.keys(rows[0]??{})
 const period=cols.find(k=>/(^|_)(date|month|quarter|year|day|week|period)$/i.test(k))
 const nums=cols.filter(k=>k!==period&&!/(^id$|_id$|_year$)/i.test(k)&&rows.some(r=>numeric(r[k]))&&rows.every(r=>r[k]==null||numeric(r[k])))
 const [x,setX]=useState(period??cols.find(k=>!nums.includes(k)&&!/(^id$|_id$)/i.test(k))??cols[0]??"")
 const [y,setY]=useState(nums.find(k=>k!==x)??nums[0]??"")
 const palette=["#a78bfa","#2dd4bf","#fbbf24","#60a5fa","#f472b6","#fb923c"]
 const amounts=nums.filter(k=>/revenue|sales|profit|income|expense|cost|amount/i.test(k)&&!/percent|margin|ratio|count|rate/i.test(k))
 const [group,setGroup]=useState(true)
 const pieOK=rows.length<=10&&rows.every(r=>numeric(r[y])&&Number(r[y])>=0)&&rows.some(r=>Number(r[y])>0)
 const [kind,setKind]=useState(period?(period==="annual_year"?"bar":"line"):pieOK&&(/share|contribution/i.test(y)||cols.includes("status"))?"pie":"bar")
 const metrics=group&&amounts.includes(y)&&["bar","line"].includes(kind)?[y,...amounts.filter(k=>k!==y&&k!==x)].slice(0,4):[y]
 const data=rows.slice(0,100).map(r=>({label:String(r[x]??"Unknown"),x:Number(r[x]),value:Number(r[y]),...Object.fromEntries(metrics.map((k,i)=>["v"+i,r[k]==null?null:Number(r[k])]))}))
 if(x===period)data.sort((a,b)=>a.label.localeCompare(b.label,undefined,{numeric:true}))
 const valid=nums.includes(y)&&cols.includes(x)&&x!==y
 const compact=new Intl.NumberFormat("en",{notation:"compact",maximumFractionDigits:1})
 const tooltip=<Tooltip contentStyle={{background:"#151827",border:"1px solid #424765",borderRadius:10}} itemStyle={{color:"#fff"}} formatter={(v,name)=>formatCell(String(name),v,currency)}/>
 const axes=[<CartesianGrid key="grid" vertical={false} stroke="#343952" strokeDasharray="3 4"/>,<XAxis key="x" dataKey="label" minTickGap={18} tick={{fill:"#bac3df",fontSize:11}} tickFormatter={v=>String(v).replace(/^(\d{4}-\d{2})-01.*$/,"$1").slice(0,16)}/>,<YAxis key="y" width={46} tickFormatter={v=>compact.format(v)} tick={{fill:"#bac3df",fontSize:11}}/>]
 return <div className="result-tools" style={{minWidth:0}}>
 {rows.length===1?<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(155px,100%),1fr))",gap:10}}>
 {nums.map(k=><div key={k} style={{padding:14,borderRadius:14,background:"#24243d",overflowWrap:"anywhere"}}><small>{prettyLabel(k)}</small><div style={{fontSize:20,fontWeight:700,color:Number(rows[0][k])<0?"#fb958e":"#91efdb"}}>{formatCell(k,rows[0][k],currency)}{k.endsWith("_percent")?"%":""}</div></div>)}</div>
 :nums.length>0&&<>
 {valid&&<><div style={{display:"flex",gap:12,flexWrap:"wrap",fontSize:13,margin:"14px 0"}}>
 {(kind==="pie"?data.map(d=>d.label):metrics.map(prettyLabel)).map((label,i)=><span key={i} style={{color:palette[i%6]}}>● {label}</span>)}</div>
 {(kind==="pie"&&!pieOK||kind==="scatter"&&!rows.every(r=>numeric(r[x])))?<p>Choose compatible columns for this chart.</p>:
 <ResponsiveContainer width="100%" height={250}>
 {kind==="pie"?<PieChart><Pie data={data} dataKey="value" nameKey="label" innerRadius="46%" outerRadius="80%">{data.map((_,i)=><Cell key={i} fill={palette[i%6]}/>)}</Pie>{tooltip}</PieChart>
 :kind==="scatter"?<ScatterChart><XAxis type="number" dataKey="x" name={x}/><YAxis type="number" dataKey="value" name={y}/>{tooltip}<Scatter data={data} fill={palette[0]}/></ScatterChart>
 :kind==="line"?<LineChart data={data}>{axes}{tooltip}{metrics.map((k,i)=><Line key={k} dataKey={"v"+i} name={k} stroke={palette[i]} strokeWidth={2.5} dot={data.length<14}/>)}</LineChart>
 :<BarChart data={data}>{axes}{tooltip}{metrics.map((k,i)=><Bar key={k} dataKey={"v"+i} name={k} fill={palette[i]} radius={[5,5,0,0]}/>)}</BarChart>}
 </ResponsiveContainer>}</>}
 <details open={!valid}><summary>Chart settings</summary><div className="chart-controls">
 <label>Chart <select value={kind} onChange={e=>setKind(e.target.value)}>{["bar","line","pie","scatter"].map(k=><option key={k}>{k}</option>)}</select></label>
 <label>X <select value={x} onChange={e=>setX(e.target.value)}>{cols.map(k=><option key={k}>{k}</option>)}</select></label>
 <label>Y <select value={y} onChange={e=>setY(e.target.value)}>{nums.map(k=><option key={k}>{k}</option>)}</select></label>
 {amounts.length>1&&<label><input type="checkbox" checked={group} onChange={e=>setGroup(e.target.checked)}/> Compare amounts</label>}
 </div></details></>}
 <button className="secondary-button" onClick={()=>download(rows)}>Export CSV</button></div>

}
function Records({rows,currency="auto"}:{rows:Row[];currency?:string}){const cols=Object.keys(rows[0]??{});return <div className="results-panel results-table-wrapper"><table><thead><tr>{cols.map(k=><th key={k}>{prettyLabel(k)}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={i}>{cols.map(k=><td key={k}>{formatCell(k,r[k],currency)}</td>)}</tr>)}</tbody></table>{!rows.length&&<p>No records.</p>}</div>}
export function HistoryPanel({api,onClose,onReuse,mode,currency="auto"}:{currency?:string;mode:"analytics"|"developer"|"agent";api:string;onClose:()=>void;onReuse:(q:string)=>void}){
 const [entries,setEntries]=useState<Entry[]>([]);const [filter,setFilter]=useState("");const [favorites,setFavorites]=useState(false);const [error,setError]=useState("");const [selected,setSelected]=useState("");const [revision,setRevision]=useState(0);
 useEffect(()=>{let live=true;apiFetch(api+"/history?mode="+mode).then(r=>{if(!r.ok)throw Error("History unavailable");return r.json()}).then(v=>{if(live)setEntries(v)}).catch(()=>{if(live)setError("History unavailable")});return()=>{live=false}},[api,revision,mode]);
 async function action(id:string,action:string){try{const r=await apiFetch(api+"/history/action",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id,action,mode})});if(!r.ok)throw Error();setRevision(v=>v+1)}catch{setError("History update failed")}}
 return <aside className="workspace-drawer" aria-label="Query history"><div className="drawer-heading"><h2>{mode==="agent"?"Agent History":mode==="developer"?"SQL Developer History":"Analytics History"}</h2><button aria-label="Close history" onClick={onClose}><X size={18}/></button></div><div className="history-search"><Search size={18}/><input aria-label="Search history" placeholder="Search questions or SQL" value={filter} onChange={e=>setFilter(e.target.value)}/></div><label><input type="checkbox" checked={favorites} onChange={e=>setFavorites(e.target.checked)}/> Favorites only</label><button onClick={()=>{if(confirm("Clear saved query history?"))void action("","clear")}}>Clear history</button>{error&&<p role="alert">{error}</p>}{entries.filter(e=>(!favorites||e.favorite)&&(e.your_question+" "+(e.generated_sql??e.answer??"")).toLowerCase().includes(filter.toLowerCase())).map(e=><article className="panel history-entry" key={e.id}><span className="history-success">{mode==="agent"?"Analysis":mode==="developer"?"Generated · Not executed":"Successful query"}</span><strong>{e.your_question}</strong><p>{new Date(e.created*1000).toLocaleString()}</p><div className="chart-controls"><button onClick={()=>setSelected(selected===e.id?"":e.id)}>View</button><button onClick={()=>onReuse(e.your_question)}><RotateCcw size={14}/> Reuse</button><button aria-label={e.favorite?"Remove favorite":"Add favorite"} aria-pressed={e.favorite} onClick={()=>void action(e.id,"favorite")}><Star size={16} fill={e.favorite?"#fbbf24":"none"}/></button><button aria-label="Delete query" onClick={()=>{if(confirm("Delete this saved query?"))void action(e.id,"delete")}}><Trash2 size={16}/></button></div>{selected===e.id&&(mode==="agent"?<><p>{e.translation}</p><DeveloperResponse text={e.answer??""}/><AgentEvidence steps={e.steps??[]} currency={currency}/></>:mode==="developer"?<DeveloperResponse text={e.answer??""}/>:<><div className="sql-panel"><div className="sql-heading"><strong>Saved SQL</strong><button onClick={()=>void navigator.clipboard.writeText(e.generated_sql).catch(()=>alert("Clipboard unavailable"))}><Copy size={14}/> Copy</button></div><pre><SqlCode code={e.generated_sql}/></pre></div>{e.explanation&&<p>{e.explanation}</p>}<Records rows={e.results} currency={currency}/><ResultTools rows={e.results} currency={currency}/></>)}</article>)}</aside>
}
export function PreviewPanel({api,table,onClose,currency="auto"}:{currency?:string;api:string;table:string;onClose:()=>void}){
 const [offset,setOffset]=useState(0);const [sort,setSort]=useState("");const [descending,setDescending]=useState(false);const [data,setData]=useState<{columns:string[];results:Row[];more:boolean}|null>(null);const [error,setError]=useState("");
 useEffect(()=>{let live=true;apiFetch(api+"/preview/"+encodeURIComponent(table)+"?"+new URLSearchParams({offset:String(offset),sort,descending:String(descending)})).then(r=>{if(!r.ok)throw Error();return r.json()}).then(v=>{if(live)setData(v)}).catch(()=>{if(live)setError("Preview unavailable")});return()=>{live=false}},[api,table,offset,sort,descending]);
 return <aside className="workspace-drawer" aria-label="Table preview"><div className="drawer-heading"><h2>{table}</h2><button onClick={onClose}>Close</button></div>{error&&<p role="alert">{error}</p>}{data?<><div className="chart-controls"><select aria-label="Sort column" value={sort} onChange={e=>{setSort(e.target.value);setOffset(0)}}><option value="">Default order</option>{data.columns.map(k=><option key={k}>{k}</option>)}</select><button onClick={()=>{setDescending(v=>!v);setOffset(0)}}>{descending?"Descending":"Ascending"}</button></div><Records rows={data.results} currency={currency}/><button disabled={!offset} onClick={()=>setOffset(v=>v-25)}>Previous</button> <span className="page-range">{data.results.length ? `Showing ${offset+1}–${offset+data.results.length} records` : "No records"}</span> <button disabled={!data.more} onClick={()=>setOffset(v=>v+25)}>Next</button><ResultTools key={offset+sort+descending} rows={data.results} currency={currency}/></>:<p>Loading preview…</p>}</aside>
}
export function Relationships({schema}:{schema:{tables:Record<string,{name:string;type:string}[]>;keys:{table:string;column:string;kind:string;target_table:string|null;target_column:string|null}[]}}){
 const names=Object.keys(schema.tables);const width=600;const h=Math.max(100,names.length*90);
 return <div className="panel relationship-panel"><h2>Relationship diagram</h2><svg viewBox={`0 0 ${width} ${h}`} width="100%" role="img" aria-label="Declared foreign key relationships">{schema.keys.filter(k=>k.kind==="f").map((k,i)=>{const a=names.indexOf(k.table),b=names.indexOf(k.target_table??"");return <path key={i} d={`M 260 ${a*90+40} H ${330+i*8} V ${b*90+40} H 260`} fill="none" stroke="#a78bfa" strokeWidth="2"/>})}{names.map((n,i)=><g key={n}><rect x="10" y={i*90+10} width="250" height="60" rx="8" fill="#252b40" stroke="#7865b7"/><text x="22" y={i*90+35} fill="#eee" fontSize="14">{n}</text><text x="22" y={i*90+55} fill="#aab2cc" fontSize="12">{schema.tables[n].length} columns</text></g>)}</svg></div>
}

export function SourceHistoryPanel({api,source,mode,currency,onClose}:{api:string;source:string;mode:string;currency:string;onClose:()=>void}){
 const [entries,setEntries]=useState<(Entry&{sql?:string})[]>([]);const [selected,setSelected]=useState(-1);const [filter,setFilter]=useState("");const [error,setError]=useState("");const [loading,setLoading]=useState(true);
 useEffect(()=>{let live=true;const [kind,id]=source.split(":");apiFetch(api+"/sources/history?"+new URLSearchParams({kind,source:id,mode})).then(r=>{if(!r.ok)throw Error();return r.json()}).then(v=>{if(live)setEntries(v.reverse())}).catch(()=>{if(live)setError("History unavailable. Close and reopen to retry.")}).finally(()=>{if(live)setLoading(false)});return()=>{live=false}},[api,source,mode]);
 return <aside className="workspace-drawer" aria-label="Source query history"><div className="drawer-heading"><h2>Source History</h2><button aria-label="Close history" onClick={onClose}><X size={18}/></button></div><div className="history-search"><Search size={18}/><input placeholder="Search previous questions" value={filter} onChange={e=>setFilter(e.target.value)}/></div>{loading&&<p>Loading history…</p>}{error&&<p role="alert">{error}</p>}{!loading&&!error&&!entries.length&&<p>No saved questions yet.</p>}{entries.map((e,i)=>e.your_question.toLowerCase().includes(filter.toLowerCase())&&<article className="panel history-entry" key={i}><strong>{e.your_question}</strong><button onClick={()=>setSelected(selected===i?-1:i)}>{selected===i?"Close answer":"View previous answer"}</button>{selected===i&&<><DeveloperResponse text={e.answer??"Query completed successfully."}/>{e.sql&&<pre><SqlCode code={e.sql}/></pre>}{e.steps&&<AgentEvidence steps={e.steps} currency={currency}/>}{!!e.results?.length&&<><Records rows={e.results} currency={currency}/><ResultTools rows={e.results} currency={currency}/></>}</>}</article>)}</aside>
}
