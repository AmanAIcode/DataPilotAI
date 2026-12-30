import {useEffect,useState} from "react"
import {API,apiFetch} from "./api"
import {ResultTools} from "./WorkspaceTools"
import {DeveloperResponse} from "./DeveloperResponse"
import "./release.css"
type Report={rows:number;columns:number;missing:number;duplicates:number;score:number;gaps:Record<string,number>;metrics:{name:string;aggregate:string;value:number;low:number;high:number;unusual:number;examples:number[]}[];charts:{title:string;rows:Record<string,unknown>[]}[];questions:string[]}
const fmt=(n:number)=>n.toLocaleString(undefined,{maximumFractionDigits:3})
export function QuickReport({dataset,currency,choose,empty}:{dataset:string;currency:string;choose:(q:string)=>void;empty:boolean}){
 const [data,setData]=useState<Report>()
 const [status,setStatus]=useState("Checking your dataset…")
 const [ai,setAI]=useState("")
 const [busy,setBusy]=useState(false)
 useEffect(()=>{
   const controller=new AbortController()
   apiFetch(API+"/intelligence/summary?dataset="+encodeURIComponent(dataset),{signal:controller.signal}).then(async r=>{
     if(!r.ok)throw Error()
     setData(await r.json())
   }).catch(()=>{if(!controller.signal.aborted)setStatus("Summary unavailable. You can still ask questions.")})
   return ()=>controller.abort()
 },[dataset])
 async function explain(){
   setBusy(true)
   try{
     const r=await apiFetch(API+"/intelligence/summary/explain",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({dataset})})
     const v=await r.json()
     setAI(r.ok?v.answer:v.detail||"Try again later.")
   }catch{setAI("Could not connect. Try again later.")}
   finally{setBusy(false)}
 }
 if(!data)return <p role="status">{status}</p>
 const flags=data.metrics.filter(m=>m.unusual)
 return <details className="quick-report" open={empty}>
  <summary>Dataset overview · {fmt(data.rows)} rows · {data.columns} columns</summary>
  <div className="qr-kpis">
   <div>Quality score<strong>{data.score}/100</strong></div><div>Empty cells<strong>{fmt(data.missing)}</strong></div><div>Duplicate rows<strong>{fmt(data.duplicates)}</strong></div>
   {data.metrics.slice(0,3).map(m=><div key={m.name}>{m.aggregate} · {m.name}<strong>{fmt(m.value)}</strong></div>)}
  </div>
  <p>Score = filled cell percentage × fraction of distinct rows. Repeated transactions can be legitimate.</p>
  {!!data.missing&&<p>Missing values · {Object.entries(data.gaps).slice(0,8).map(([k,v])=>k+" ("+v+")").join(", ")}</p>}
  {flags.length>0&&<details><summary>Unusual values in {flags.length} columns</summary>
    <p>Values beyond 1.5 times the interquartile range from the quartiles. Check these before making corrections.</p>
    {flags.map(m=><p key={m.name}>{m.name} · {m.unusual} flagged · Example data rows {m.examples.join(", ")}</p>)}</details>}
  {(!!data.duplicates||!!data.missing)&&<p>To review changes, go to Data Editor → Saved datasets → Open copy → Clean and transform.</p>}
  {data.charts.map(c=><section key={c.title}><h3>{c.title}</h3><ResultTools rows={c.rows} currency={currency}/></section>)}
  <h3>Explore next</h3>
  {data.questions.map(q=><button className="secondary-button" key={q} onClick={()=>choose(q)}>{q}</button>)}
  <p>Optional AI explanation shares column names and summary statistics with the configured provider. Uses one AI request.</p>
  <button className="primary-button" disabled={busy} onClick={()=>void explain()}>{busy?"Explaining…":"Explain with AI"}</button>
  {ai&&<DeveloperResponse text={ai}/>}
 </details>
}
