import {useEffect,useRef,useState} from "react"
import {BarChart,Bar,LineChart,Line,PieChart,Pie,Tooltip,XAxis,YAxis,ResponsiveContainer} from "recharts"
import {API,apiFetch} from "./api"
import "./hub.css"

type Chart={title:string;page:number;style:string;values:[string,number][]}
type Board={name:string;theme:string;charts:Chart[]}
type Saved={id:string;mine:boolean;shared:boolean;archived:boolean;data:Board;updated:string}
type Stats={boards:Saved[];files:number;size:number;used:number;limit:number;globalUsage:number[]|null;protected:boolean;sessions:number}
type Sheet={name:string;columns:string[];rows:string[][]}
const colors:Record<string,string[]>={
 Ocean:["#50daca","#849aff","#7dd3fc","#c4b5fd"],
 Forest:["#97e587","#59d9b7","#fcd077","#a3c3a2"],
 Sunset:["#ff9374","#ee77b5","#fbd38d","#af91ff"]}
const fmt=(n:number)=>n.toLocaleString(undefined,{maximumFractionDigits:3})
const fresh:Board={name:"My dashboard",theme:"Ocean",charts:[]}
const hub="/sources/hub"
async function call(path:string,body?:unknown){
 const r=await apiFetch(API+path,body instanceof FormData?{method:"POST",body}:body?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})
 if(!r.ok){
  const message=(await r.json().catch(()=>({}))).detail
  throw Error(typeof message==="string"?message:"Check your entries or sign in again.")
 }
 return r
}
function plot(sheet:Sheet,group:string,metric:string,filter:string,match:string,op:string){
 const g=sheet.columns.indexOf(group),m=sheet.columns.indexOf(metric),f=sheet.columns.indexOf(filter)
 if(g<0||(m<0&&op!=="Count")||(filter&&f<0))return []
 const map=new Map<string,{sum:number;n:number}>()
 for(const r of sheet.rows){
  if(f>=0&&match&&r[f]!==match)continue
  const v=op==="Count"?1:Number(r[m])
  if(!Number.isFinite(v)||(op!=="Count"&&!r[m].trim()))continue
  const key=r[g]||"(blank)",entry=map.get(key)??{sum:0,n:0}
  entry.sum+=v;entry.n++;map.set(key,entry)
 }
 return Array.from(map,([k,v]):[string,number]=>[k,op==="Average"?v.sum/v.n:v.sum]).filter(x=>Number.isFinite(x[1]))
}
function Graphic({chart,theme}:{chart:Chart;theme:string}){
 const palette=colors[theme]
 const data=chart.values.map(([label,value],i)=>({label,value,fill:palette[i%4]}))
 const axes=<><XAxis dataKey="label" tick={{fill:"#bbcadf",fontSize:11}} tickFormatter={s=>String(s).slice(0,14)}/><YAxis width={60} tick={{fill:"#bbcadf",fontSize:11}} tickFormatter={v=>Intl.NumberFormat("en",{notation:"compact"}).format(v)}/></>
 const tip=<Tooltip contentStyle={{background:"#141926",border:0,color:"white"}} itemStyle={{color:"white"}}/>
 return <><h3>{chart.title}</h3><ResponsiveContainer width="100%" height={225}>
 {chart.style==="Pie"?<PieChart><Pie data={data} dataKey="value" nameKey="label" outerRadius={90} innerRadius={48}/>{tip}</PieChart>:
 chart.style==="Line"?<LineChart data={data}>{axes}<Line dataKey="value" strokeWidth={3} stroke={palette[0]}/>{tip}</LineChart>:
 <BarChart data={data}>{axes}<Bar dataKey="value" radius={[5,5,0,0]}/>{tip}</BarChart>}
 </ResponsiveContainer><details><summary>Values · {data.length}</summary>{data.map((d,i)=><p key={i}><span style={{color:d.fill}}>● </span>{d.label} · {fmt(d.value)}</p>)}</details></>
}
export default function Hub(){
 const [stats,setStats]=useState<Stats>()
 const [files,setFiles]=useState<{id:string;name:string}[]>([])
 const [report,setReport]=useState<{board:Board;text:string}>()
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState("")
 const [sheet,setSheet]=useState<Sheet>(),[compare,setCompare]=useState<Sheet>()
 const [fileId,setFileId]=useState(""),[comparisonId,setComparisonId]=useState("")
 const [group,setGroup]=useState(""),[metric,setMetric]=useState(""),[filter,setFilter]=useState(""),[match,setMatch]=useState("")
 const [style,setStyle]=useState("Bar"),[op,setOp]=useState("Count"),[rate,setRate]=useState(0)
 const [page,setPage]=useState(1),[board,setBoard]=useState<Board>(fresh)
 const [factor,setFactor]=useState<{key:string;recovery:string}>()
 const [trash,setTrash]=useState(false)
 const canvas=useRef<HTMLDivElement>(null)
 const drag=useRef<number>(-1)
 async function refresh(){
  const [info,items]=await Promise.all([call(hub).then(r=>r.json()),call("/intelligence/datasets").then(r=>r.json())])
  setStats(info);setFiles(items.filter((x:{id:string})=>x.id!=="demo"))
 }
 useEffect(()=>{void refresh().catch(()=>setNotice("Could not load dashboard library. Please retry."))},[])
 async function run(fn:()=>Promise<void>){
  setBusy(true);setNotice("")
  try{await fn()}catch(e){setNotice(e instanceof Error?e.message:"Please retry.")}finally{setBusy(false)}
 }
 function action(id:string,action:string,email=""){
  void run(async()=>{await call(hub+"/boards/"+id,{action,email});await refresh();setNotice("Library updated.")})
 }
 function load(id:string,second=false){
  if(!id){if(second){setCompare(undefined);setComparisonId("")}else{setSheet(undefined);setFileId("")}return}
  void run(async()=>{
   const s:Sheet=await (await call("/sources/studio/open/"+encodeURIComponent(id))).json()
   if(second){setCompare(s);setComparisonId(id);return}
   setFileId(id)
   setSheet(s);setGroup(s.columns[0]);setMetric(s.columns[1]??s.columns[0]);setFilter("");setMatch("");setRate(0);setOp("Count")
  })
 }
 const cols=sheet?.columns??[]
 const options=cols.map(k=><option key={k}>{k}</option>)
 const sources=files.map(f=><option key={f.id} value={f.id}>{f.name}</option>)
 const values=sheet?plot(sheet,group,metric,filter,match,op):[]
 const baseline=compare?plot(compare,group,metric,filter,match,op):[]
 const title=op+(op==="Count"?"":" of "+metric)+" by "+group+(match?" · "+filter+" = "+match:"")
 const top=[...values].sort((a,b)=>b[1]-a[1])[0]
 const valid=values.length>0&&values.length<=20&&values.every(([k,v])=>k.length<=120&&(style!=="Pie"||v>=0))&&(style!=="Pie"||top[1]>0)
 const projected=values.map(([k,v]):[string,number]=>[k,v*(1+rate/100)])
 const preview={page,style,values:projected,title:title+(rate?" · scenario "+rate+"%":"")}
 const charts=board.charts
 function reorder(i:number,j:number){
  if(i<0||j<0||j>=charts.length)return
  const copy=charts.slice();copy.splice(j,0,...copy.splice(i,1));setBoard({...board,charts:copy})
 }
 function open(data:Board){setBoard(data);setPage(data.charts[0]?.page??1);canvas.current?.scrollIntoView()}
 async function excel(){
  const r=await call("/sources/studio/excel",{name:board.name,columns:["Page","Chart","Group","Value"],rows:charts.flatMap(c=>c.values.map(([k,v])=>[String(c.page),c.title,k,String(v)]))})
  const link=document.createElement("a");link.href=URL.createObjectURL(await r.blob());link.download="Dashboard.xlsx";link.click();setTimeout(()=>URL.revokeObjectURL(link.href),20000)
 }
 return <div className="page-content hub">
  <div className="eyebrow">PERSONAL WORKSPACE</div><h1>Dashboards</h1>
  <p>Build a chart from a saved table, add it to a page and save a snapshot. Edits here leave your source unchanged.</p>
  {stats&&<div className="hb-row"><b>{stats.files} / 10 tables · {fmt(stats.size/1024)} KB</b><b>{stats.used} / {stats.limit} AI calls today · UTC</b>{stats.globalUsage&&<b>All users · {stats.globalUsage.join(" / ")}</b>}</div>}
  <div role="status">{busy?"Working…":notice}</div>
  <fieldset disabled={busy}>
  <details className="hb-card"><summary>Library · {stats?.boards.length??0} snapshots</summary>
   <button onClick={()=>setTrash(!trash)}>{trash?"Back to library":"Open trash"}</button>
   {stats?.boards.filter(b=>b.archived===trash).map(b=><div key={b.id} className="hb-row">
    <strong>{b.data.name} · {new Date(b.updated).toLocaleDateString()}</strong>
    {trash?<><button onClick={()=>action(b.id,"restore")}>Restore</button><button onClick={()=>confirm("Permanently delete this snapshot?")&&action(b.id,"delete")}>Delete permanently</button></>:<>
    <button onClick={()=>open(b.data)}>Open copy</button>
    {b.mine?<>{b.shared?<button onClick={()=>action(b.id,"revoke")}>Revoke access</button>:<button onClick={()=>{
     const email=prompt("Share every chart title, label and value with one existing DataPilot account. They can save a copy. Enter their email.")
     if(email)action(b.id,"share",email)
    }}>Share</button>}<button onClick={()=>action(b.id,"trash")}>Move to trash</button></>:<button onClick={()=>action(b.id,"dismiss")}>Dismiss shared snapshot</button>}</>}
   </div>)}
  </details>
  <section className="hb-card"><h2>Chart studio</h2>
  <div className="hb-row"><label>Saved table<select value={fileId} onChange={e=>load(e.target.value)}><option value="">Choose table</option>{sources}</select></label>
  <label>Compare with<select value={comparisonId} onChange={e=>load(e.target.value,true)}><option value="">None</option>{sources}</select></label></div>
  {!files.length&&<p>Save a spreadsheet in Data Editor or import a table below to get started.</p>}
  {sheet&&<>
   <div className="hb-row">
    <label>Group by<select value={group} onChange={e=>setGroup(e.target.value)}>{options}</select></label>
    <label>Calculate<select value={op} onChange={e=>setOp(e.target.value)}>{["Count","Sum","Average"].map(k=><option key={k}>{k}</option>)}</select></label>
    {op!=="Count"&&<label>Measure<select value={metric} onChange={e=>setMetric(e.target.value)}>{options}</select></label>}
    <label>Filter<select value={filter} onChange={e=>{setFilter(e.target.value);setMatch("")}}><option value="">None</option>{options}</select></label>
    {filter&&<label>Equals<select value={match} onChange={e=>setMatch(e.target.value)}><option value="">All</option>{Array.from(new Set(sheet.rows.map(r=>r[cols.indexOf(filter)]))).filter(Boolean).map(k=><option key={k}>{k}</option>)}</select></label>}
    <label>Chart<select value={style} onChange={e=>setStyle(e.target.value)}><option>Bar</option><option>Line</option><option>Pie</option></select></label>
   </div>
   <label>What if each value changes by {rate}%? <input type="range" min="-100" max="100" value={rate} onChange={e=>setRate(+e.target.value)}/></label>
   {top&&<p>Highest observed group · {top[0]} at {fmt(top[1])}. Scenario · {fmt(top[1]*(1+rate/100))}. {op!=="Count"&&"Blank and nonnumeric cells excluded."}</p>}
   {compare&&<p>{compare.name} · {baseline.length?baseline.slice(0,20).map(([k,v])=>k+" "+fmt(v)).join(" / "):"No matching columns or rows."}</p>}
   {valid?<><Graphic chart={preview} theme={board.theme}/><button className="hb-primary" disabled={charts.length>=15||preview.title.length>240} onClick={()=>setBoard({...board,charts:[...charts,preview]})}>Add to page {page}</button></>:<p>Choose 1–20 groups with short labels. Pie charts need nonnegative values and a positive total.</p>}
  </>}
  </section>
  <div ref={canvas} className="hb-card hb-canvas">
   <div className="hb-row"><input aria-label="Dashboard name" maxLength={80} value={board.name} onChange={e=>setBoard({...board,name:e.target.value})}/>
    <select aria-label="Theme" value={board.theme} onChange={e=>setBoard({...board,theme:e.target.value})}>{Object.keys(colors).map(t=><option key={t}>{t}</option>)}</select>
    <button onClick={()=>open(fresh)}>New</button>
    <button onClick={()=>void (document.fullscreenElement?document.exitFullscreen():canvas.current?.requestFullscreen?.())?.catch(()=>setNotice("Fullscreen unavailable."))}>Fullscreen</button>
   </div>
   <div className="hb-row">{[1,2,3,4,5].map(n=><button key={n} aria-pressed={page===n} onClick={()=>setPage(n)}>Page {n}</button>)}</div>
   <h2>{board.name} · {page}</h2>
   {!charts.some(c=>c.page===page)&&<p>Add a chart above. Drag cards or use arrows to arrange them.</p>}
   <div className="hb-grid">{charts.map((c,i)=>c.page===page&&<article key={i} draggable onDragStart={()=>drag.current=i} onDragEnd={()=>drag.current=-1} onDragOver={e=>e.preventDefault()} onDrop={()=>reorder(drag.current,i)}>
    <Graphic chart={c} theme={board.theme}/><div className="hb-row"><button aria-label="Move earlier" onClick={()=>reorder(i,charts.findLastIndex((a,j)=>j<i&&a.page===page))}>←</button>
    <button aria-label="Move later" onClick={()=>reorder(i,charts.findIndex((a,j)=>j>i&&a.page===page))}>→</button>
    <button onClick={()=>setBoard({...board,charts:charts.filter((_,n)=>n!==i)})}>Remove</button></div>
   </article>)}</div>
   <div className="hb-row"><button className="hb-primary" disabled={!charts.length||!board.name.trim()} onClick={()=>void run(async()=>{await call(hub+"/boards",board);await refresh();setNotice("Saved in Library.")})}>Save snapshot</button>
   <button disabled={!charts.length} onClick={()=>{if(confirm("Send chart titles, group labels and totals on all pages to the AI provider for analysis?"))void run(async()=>{
    const result=await (await call(hub+"/explain",board)).json()
    setReport({board,text:result.answer})
   })}}>Ask AI for insights</button>
   <button disabled={!charts.length} onClick={()=>void run(excel)}>Excel</button><button onClick={()=>window.print()}>Print page / PDF</button></div>
  {report?.board===board&&<p style={{whiteSpace:"pre-wrap"}}>{report.text}</p>}
  </div>
  <Connections done={refresh} run={run} notify={setNotice}/>
  <details className="hb-card"><summary>Account security · {stats?.sessions} active sessions</summary>
  <button onClick={()=>void run(async()=>{await call(hub+"/signout-others",{});await refresh()})}>Sign out other devices</button>
  {stats&&(stats.protected?<button onClick={()=>{const code=prompt("Enter recovery key to disable two-step verification");if(code)void run(async()=>{await call("/auth/factor/disable",{code});await refresh()})}}>Disable two-step verification</button>:
  <button onClick={()=>void run(async()=>setFactor(await (await call("/auth/factor/start",{})).json()))}>Set up authenticator</button>)}
  {factor&&<><p>Add this time-based key to your authenticator app within 10 minutes.</p><code>{factor.key}</code><p>Save the recovery key privately before enabling. It disables verification if you lose your phone. Other devices will sign out.</p><code>{factor.recovery}</code>
  <button onClick={()=>{const code=prompt("Enter a fresh six-digit code from your authenticator");if(code)void run(async()=>{await call("/auth/factor/enable",{code});setFactor(undefined);await refresh()})}}>Verify and enable</button><button onClick={()=>setFactor(undefined)}>Cancel</button></>}
  </details></fieldset>
 </div>
}

function Connections({run,done,notify}:{run:(f:()=>Promise<void>)=>Promise<void>;done:()=>Promise<void>;notify:(v:string)=>void}){
 const [link,setLink]=useState(""),[kind,setKind]=useState("Google Sheets")
 const [file,setFile]=useState<File>()
 async function fetchData(){
  setFile(undefined)
  const url=new URL(link)
  if(url.protocol!=="https:"||url.username||url.password)throw Error("Use a public HTTPS link.")
  if(kind==="Google Sheets"){
   if(url.hostname!=="docs.google.com"||!url.pathname.startsWith("/spreadsheets/d/"))throw Error("Enter a public Google Sheets link.")
   const id=url.pathname.match(/^\/spreadsheets\/d\/([\w-]+)\//)?.[1]
   if(id&&id!=="e"){
    const gid=url.searchParams.get("gid")??new URLSearchParams(url.hash.slice(1)).get("gid")??"0"
    url.pathname="/spreadsheets/d/"+id+"/export";url.search="?format=csv&gid="+encodeURIComponent(gid)
   }else url.searchParams.set("output","csv")
  }
  const response=await fetch(url,{credentials:"omit",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(20000)})
  if(!response.ok||!response.body||response.headers.get("content-type")?.includes("text/html"))throw Error("Check public access and cross-origin permissions.")
  const reader=response.body.getReader(),chunks:BlobPart[]=[]
  let size=0
  for(;;){
   const {value,done}=await reader.read()
   if(done)break
   size+=value.byteLength
   if(size>5*1024*1024){await reader.cancel();throw Error("Use up to 5 MB.")}
   chunks.push(value)
  }
  const data=new File(chunks,"Import-"+Date.now()+(kind==="REST JSON"?".json":".csv"))
  if(kind==="REST JSON"&&!Array.isArray(JSON.parse(await data.text())))throw Error("Expected an array of records.")
  setFile(data)
 }
 return <details className="hb-card"><summary>Import from a public link</summary>
 <p>Use a public spreadsheet, CSV or JSON array that allows browser access. Never paste credentials or private links. Refresh to fetch a new copy.</p>
 <div className="hb-row"><select aria-label="Import type" value={kind} onChange={e=>{setKind(e.target.value);setFile(undefined)}}><option>Google Sheets</option><option>REST JSON</option><option>CSV</option></select>
 <input type="url" aria-label="Public URL" value={link} placeholder="https://…" onChange={e=>{setLink(e.target.value);setFile(undefined)}}/>
 <button disabled={!link} onClick={()=>void run(fetchData)}>Fetch / refresh</button>
 {file&&<button onClick={()=>void run(async()=>{
  const form=new FormData();form.append("file",file);await call("/intelligence/upload",form);setFile(undefined);await done();notify("New table saved.")
 })}>Save copy · {fmt(file.size/1024)} KB</button>}</div>
 <p>For private files, use Data Sources and choose a file from your device or connected storage.</p></details>
}
